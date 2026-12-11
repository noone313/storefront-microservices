import { randomUUID } from "node:crypto";
import { config } from "../config";
import { prisma } from "../db";
import { AppError } from "../errors";
import { logger } from "../logger";
import { Prisma } from "../generated/prisma/client";
import type {
  OrderCancelledEvent,
  OrderCreatedEvent,
  OrderPaidEvent,
} from "../events/publisher";
import {
  checkoutCompensationsTotal,
  ordersCancelledTotal,
  ordersCreatedTotal,
  ordersExpiredTotal,
  ordersPaidTotal,
  paymentsDeclinedTotal,
  reconciliationBacklogOrders,
  reconciliationFailuresTotal,
  reconciliationFinalizedTotal,
  reconciliationRunsTotal,
} from "../metrics";

type ItemInput = { productId: string; quantity: number };

// مهلة إتمام الدفع قبل إلغاء الطلب تلقائيًا وإعادة المخزون
export const PENDING_PAYMENT_TTL_MS = 15 * 60 * 1000;
export const EXPIRY_INTERVAL_MS = 60 * 1000;

// المطابقة: نتجاهل الطلبات الحديثة (قد تكون قيد الدفع) ونفحص آخر 24 ساعة فقط
export const RECONCILE_GRACE_MS = 2 * 60 * 1000;
export const RECONCILE_HORIZON_MS = 24 * 60 * 60 * 1000;
export const RECONCILE_INTERVAL_MS = 60 * 1000;
export const RECONCILE_BATCH = 20;

export async function fetchProduct(productId: string) {
  const res = await fetch(`${config.PRODUCT_SERVICE_URL}/products/${productId}`);
  if (res.status === 404) throw new AppError(400, "Invalid product in order");
  if (!res.ok) throw new AppError(502, "Product service unavailable");
  const body = (await res.json()) as {
    product: { id: string; priceCents: number; stock: number };
  };
  return body.product;
}

export async function createOrder(
  userId: string,
  items: ItemInput[],
  options: { paymentRef?: string } = {},
) {
  const aggregated = new Map<string, number>();
  for (const item of items) {
    aggregated.set(item.productId, (aggregated.get(item.productId) ?? 0) + item.quantity);
  }
  if ([...aggregated.values()].some((quantity) => quantity > 100)) {
    throw new AppError(400, "Quantity too large");
  }

  const lines = await Promise.all(
    [...aggregated.entries()].map(async ([productId, quantity]) => {
      const product = await fetchProduct(productId);
      // تحقق وقائي؛ الضمان النهائي يبقى في الخصم الذري عند وصول حدث الطلب
      if (product.stock < quantity) throw new AppError(409, "Insufficient stock");
      return { productId, quantity, unitPriceCents: product.priceCents };
    }),
  );

  const totalCents = lines.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0);

  // الطلب والحدث في معاملة واحدة: لا طلب بلا حدث في الـ outbox ولا العكس
  const order = await prisma.$transaction(async (tx) => {
    const order = await tx.order.create({
      data: {
        userId,
        totalCents,
        ...(options.paymentRef
          ? { status: "PAID" as const, paymentRef: options.paymentRef }
          : {}),
        items: { create: lines },
      },
      include: { items: true },
    });

    const eventId = randomUUID();
    const payload: OrderCreatedEvent = {
      eventId,
      event: "order.created",
      orderId: order.id,
      userId: order.userId,
      status: order.status,
      totalCents: order.totalCents,
      items: order.items.map((i) => ({
        productId: i.productId,
        quantity: i.quantity,
        unitPriceCents: i.unitPriceCents,
      })),
      occurredAt: new Date().toISOString(),
    };
    await tx.outboxEvent.create({
      data: { id: eventId, type: "order.created", payload: payload as unknown as Prisma.InputJsonValue },
    });

    return order;
  });

  ordersCreatedTotal.inc();
  if (options.paymentRef) ordersPaidTotal.inc();
  return order;
}

export async function listOrders(
  user: { id: string; role: string },
  filters: { status?: "PENDING" | "PAID" | "CANCELLED"; limit: number; offset: number },
) {
  const where = {
    ...(user.role === "ADMIN" ? {} : { userId: user.id }),
    ...(filters.status ? { status: filters.status } : {}),
  };

  const [orders, total] = await prisma.$transaction([
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: filters.limit,
      skip: filters.offset,
      include: { items: true },
    }),
    prisma.order.count({ where }),
  ]);

  return { orders, total };
}

export async function getOrder(id: string, user: { id: string; role: string }) {
  const order = await prisma.order.findUnique({ where: { id }, include: { items: true } });
  if (!order) throw new AppError(404, "Order not found");
  if (order.userId !== user.id && user.role !== "ADMIN") {
    throw new AppError(403, "Forbidden");
  }
  return order;
}

export interface SimulatedCardInput {
  cardNumber?: string;
  cardName?: string;
  expiry?: string;
  cvv?: string;
}

interface PaymentDecision {
  status: "APPROVED" | "DECLINED";
  reference: string;
}

// كل قرار دفع يُطلب من خدمة الدفع المستقلة، مع تمرير توكن المستخدم
export async function requestPayment(
  amountCents: number,
  orderId: string | undefined,
  card: SimulatedCardInput | undefined,
  authorization: string,
): Promise<PaymentDecision> {
  const res = await fetch(`${config.PAYMENT_SERVICE_URL}/payments`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization },
    body: JSON.stringify({ amountCents, orderId, ...card }),
  });
  if (!res.ok) throw new AppError(502, "Payment service unavailable");

  const body = (await res.json()) as { payment: PaymentDecision };
  return body.payment;
}

// تعويض الساغا: عكس دفعة معتمدة عبر خدمة الدفع
export async function requestRefund(reference: string, authorization: string) {
  const res = await fetch(`${config.PAYMENT_SERVICE_URL}/payments/refund`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization },
    body: JSON.stringify({ reference }),
  });
  if (!res.ok) throw new AppError(502, "Payment service unavailable");
}

interface OrderWithItems {
  id: string;
  userId: string;
  items: { productId: string; quantity: number }[];
}

// الحالة والحدث في معاملة واحدة؛ تُستخدم عند الدفع والمطابقة معًا
async function finalizePaidOrder(orderId: string, paymentRef: string) {
  return prisma.$transaction(async (tx) => {
    const result = await tx.order.updateMany({
      where: { id: orderId, status: "PENDING" },
      data: { status: "PAID", paymentRef },
    });
    if (result.count === 0) return null;

    const order = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { items: true },
    });
    const eventId = randomUUID();
    const payload: OrderPaidEvent = {
      eventId,
      event: "order.paid",
      orderId,
      userId: order.userId,
      items: order.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      occurredAt: new Date().toISOString(),
    };
    await tx.outboxEvent.create({
      data: { id: eventId, type: "order.paid", payload: payload as unknown as Prisma.InputJsonValue },
    });
    return order;
  });
}

// إلغاء طلب معلّق مع حدثه (للانتهاء والمطابقة)، اختياريًا بشرط عمر أدنى
async function cancelPendingOrderRecord(order: OrderWithItems, cutoff?: Date): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const result = await tx.order.updateMany({
      where: {
        id: order.id,
        status: "PENDING",
        ...(cutoff ? { createdAt: { lt: cutoff } } : {}),
      },
      data: { status: "CANCELLED" },
    });
    if (result.count === 0) return false;

    const eventId = randomUUID();
    const payload: OrderCancelledEvent = {
      eventId,
      event: "order.cancelled",
      orderId: order.id,
      userId: order.userId,
      items: order.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      occurredAt: new Date().toISOString(),
    };
    await tx.outboxEvent.create({
      data: { id: eventId, type: "order.cancelled", payload: payload as unknown as Prisma.InputJsonValue },
    });
    return true;
  });
}

export async function payOrder(
  id: string,
  user: { id: string; role: string },
  card: SimulatedCardInput | undefined,
  authorization: string,
) {
  const order = await prisma.order.findUnique({ where: { id }, include: { items: true } });
  if (!order) throw new AppError(404, "Order not found");
  if (order.userId !== user.id && user.role !== "ADMIN") {
    throw new AppError(403, "Forbidden");
  }
  // إعادة المحاولة بعد نجاح سابق آمنة: نعيد الطلب نفسه دون سحب جديد
  if (order.status === "PAID") {
    return order;
  }
  if (order.status !== "PENDING") throw new AppError(409, "Order cannot be paid");

  const payment = await requestPayment(order.totalCents, order.id, card, authorization);
  if (payment.status !== "APPROVED") {
    paymentsDeclinedTotal.inc();
    throw new AppError(402, "Payment declined by simulated gateway");
  }

  // الحالة والحدث في معاملة واحدة؛ وشرط الحالة يمنع تأكيد الدفع مرتين
  const paidOrder = await finalizePaidOrder(id, payment.reference);

  if (!paidOrder) {
    const current = await prisma.order.findUniqueOrThrow({ where: { id }, include: { items: true } });
    if (current.status === "PAID") return current;
    if (current.status === "CANCELLED") {
      // سباق نادر: سُحب المبلغ ثم أُلغي الطلب؛ نعكس الدفعة كتعويض
      let refunded = false;
      try {
        await requestRefund(payment.reference, authorization);
        checkoutCompensationsTotal.inc();
        refunded = true;
      } catch (err) {
        logger.error(
          { err, orderId: id, paymentRef: payment.reference },
          "payment refund failed after cancelled order",
        );
      }
      throw new AppError(
        409,
        refunded ? "Order was cancelled; payment refunded" : "Order was cancelled; refund pending",
      );
    }
    throw new AppError(409, "Order cannot be paid");
  }

  ordersPaidTotal.inc();
  return paidOrder;
}

export async function cancelOrder(id: string, user: { id: string; role: string }) {
  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) throw new AppError(404, "Order not found");
  if (order.userId !== user.id && user.role !== "ADMIN") {
    throw new AppError(403, "Forbidden");
  }

  return prisma.$transaction(async (tx) => {
    const result = await tx.order.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "CANCELLED" },
    });
    if (result.count === 0) throw new AppError(409, "Order cannot be cancelled");

    const order = await tx.order.findUniqueOrThrow({ where: { id }, include: { items: true } });

    const eventId = randomUUID();
    const payload: OrderCancelledEvent = {
      eventId,
      event: "order.cancelled",
      orderId: order.id,
      userId: order.userId,
      items: order.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      occurredAt: new Date().toISOString(),
    };
    await tx.outboxEvent.create({
      data: { id: eventId, type: "order.cancelled", payload: payload as unknown as Prisma.InputJsonValue },
    });

    return order;
  }).then((order) => {
    ordersCancelledTotal.inc();
    return order;
  });
}

// مهمة الانتهاء: إلغاء الطلبات غير المدفوعة بعد المهلة، فيتحرر الحجز عبر order.cancelled
export async function cancelExpiredOrders(now: Date = new Date()): Promise<string[]> {
  const cutoff = new Date(now.getTime() - PENDING_PAYMENT_TTL_MS);
  const stale = await prisma.order.findMany({
    where: { status: "PENDING", createdAt: { lt: cutoff } },
    include: { items: true },
    orderBy: { createdAt: "asc" },
    take: 50,
  });

  const cancelled: string[] = [];
  for (const order of stale) {
    if (await cancelPendingOrderRecord(order, cutoff)) {
      cancelled.push(order.id);
      ordersCancelledTotal.inc();
      ordersExpiredTotal.inc();
    }
  }
  return cancelled;
}

// ============================================================
// المطابقة الدورية (Reconciliation): تعتمد على واجهات داخلية فقط،
// لا تقرأ قاعدة الدفع ولا قاعدة المنتجات مباشرة
// ============================================================

export interface RemotePayment {
  status: "APPROVED" | "DECLINED" | "REFUNDED";
  reference: string;
}

function internalHeaders(extra: Record<string, string> = {}) {
  return { "x-internal-token": config.INTERNAL_API_TOKEN, ...extra };
}

export async function requestPaymentStatus(orderId: string): Promise<RemotePayment | null> {
  const res = await fetch(
    `${config.PAYMENT_SERVICE_URL}/internal/payments/by-order/${orderId}`,
    { headers: internalHeaders() },
  );
  if (!res.ok) throw new AppError(502, "Payment service unavailable");
  const body = (await res.json()) as { payment: RemotePayment | null };
  return body.payment;
}

export async function requestRefundInternal(reference: string) {
  const res = await fetch(`${config.PAYMENT_SERVICE_URL}/internal/payments/refund`, {
    method: "POST",
    headers: internalHeaders({ "content-type": "application/json" }),
    body: JSON.stringify({ reference }),
  });
  if (!res.ok) throw new AppError(502, "Payment service unavailable");
}

export async function checkReservations(
  orderId: string,
  items: { productId: string; quantity: number }[],
): Promise<boolean> {
  const res = await fetch(`${config.PRODUCT_SERVICE_URL}/internal/reservations/check`, {
    method: "POST",
    headers: internalHeaders({ "content-type": "application/json" }),
    body: JSON.stringify({ orderId, items }),
  });
  if (!res.ok) throw new AppError(502, "Product service unavailable");
  const body = (await res.json()) as { valid: boolean };
  return body.valid;
}

async function markReconciled(orderId: string) {
  await prisma.order.update({
    where: { id: orderId },
    data: { reconciledAt: new Date() },
  });
}

// ما تجاوز النطاق لا يُنسى: يُعدّ ويظهر كمقياس وتنبيه في اللوحات
export async function countReconciliationBacklog(now: Date = new Date()) {
  const cutoff = new Date(now.getTime() - RECONCILE_HORIZON_MS);
  const [pending, cancelled] = await prisma.$transaction([
    prisma.order.count({ where: { status: "PENDING", createdAt: { lt: cutoff } } }),
    prisma.order.count({
      where: { status: "CANCELLED", reconciledAt: null, createdAt: { lt: cutoff } },
    }),
  ]);
  return { pending, cancelled };
}

export interface ReconciliationSummary {
  checked: number;
  finalized: number;
  cancelled: number;
  refunded: number;
  failed: number;
}

// تُشغّل دوريًا: تُنهي طلبًا معلّقًا له دفعة معتمدة وحجز صالح، أو تعوّض وتلغي.
// الطلبات الملغاة تُفحص مرة واحدة وتُختم، وفشل الدفع يُعاد في الدورة التالية.
export async function reconcileOrders(
  options: { now?: Date; graceMs?: number; horizonMs?: number; limit?: number } = {},
): Promise<ReconciliationSummary> {
  const now = options.now ?? new Date();
  const graceMs = options.graceMs ?? RECONCILE_GRACE_MS;
  const horizonMs = options.horizonMs ?? RECONCILE_HORIZON_MS;

  const candidates = await prisma.order.findMany({
    where: {
      createdAt: {
        gte: new Date(now.getTime() - horizonMs),
        lte: new Date(now.getTime() - graceMs),
      },
      OR: [{ status: "PENDING" }, { status: "CANCELLED", reconciledAt: null }],
    },
    include: { items: true },
    orderBy: { createdAt: "asc" },
    take: options.limit ?? RECONCILE_BATCH,
  });

  const summary: ReconciliationSummary = {
    checked: candidates.length,
    finalized: 0,
    cancelled: 0,
    refunded: 0,
    failed: 0,
  };

  for (const order of candidates) {
    try {
      const payment = await requestPaymentStatus(order.id);
      const approved = payment?.status === "APPROVED";

      if (order.status === "PENDING" && approved && payment) {
        if (await checkReservations(order.id, order.items)) {
          if (await finalizePaidOrder(order.id, payment.reference)) {
            summary.finalized += 1;
            reconciliationFinalizedTotal.inc();
          }
          continue;
        }
        // الحجز لم يعد صالحًا: لا نثبت الدفع، نلغي ونسترجع
        if (await cancelPendingOrderRecord(order)) {
          summary.cancelled += 1;
          ordersCancelledTotal.inc();
        }
        await requestRefundInternal(payment.reference);
        checkoutCompensationsTotal.inc();
        summary.refunded += 1;
        await markReconciled(order.id);
        continue;
      }

      if (order.status === "CANCELLED") {
        if (approved && payment) {
          await requestRefundInternal(payment.reference);
          checkoutCompensationsTotal.inc();
          summary.refunded += 1;
        }
        await markReconciled(order.id);
      }
      // PENDING بلا دفعة معتمدة: يبقى لمهمة الانتهاء أو الدورة القادمة
    } catch (err) {
      summary.failed += 1;
      reconciliationFailuresTotal.inc();
      logger.error({ err, orderId: order.id }, "reconciliation failed");
    }
  }

  reconciliationRunsTotal.inc();

  const backlog = await countReconciliationBacklog(now);
  reconciliationBacklogOrders.set({ status: "PENDING" }, backlog.pending);
  reconciliationBacklogOrders.set({ status: "CANCELLED" }, backlog.cancelled);
  if (backlog.pending + backlog.cancelled > 0) {
    logger.warn({ backlog }, "orders past the reconciliation horizon need attention");
  }

  return summary;
}
