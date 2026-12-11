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
} from "../metrics";

type ItemInput = { productId: string; quantity: number };

// مهلة إتمام الدفع قبل إلغاء الطلب تلقائيًا وإعادة المخزون
export const PENDING_PAYMENT_TTL_MS = 15 * 60 * 1000;
export const EXPIRY_INTERVAL_MS = 60 * 1000;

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
  const paidOrder = await prisma.$transaction(async (tx) => {
    const result = await tx.order.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "PAID", paymentRef: payment.reference },
    });
    if (result.count === 0) return null;

    const eventId = randomUUID();
    const payload: OrderPaidEvent = {
      eventId,
      event: "order.paid",
      orderId: id,
      userId: order.userId,
      items: order.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      occurredAt: new Date().toISOString(),
    };
    await tx.outboxEvent.create({
      data: { id: eventId, type: "order.paid", payload: payload as unknown as Prisma.InputJsonValue },
    });

    return tx.order.findUniqueOrThrow({ where: { id }, include: { items: true } });
  });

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
    const done = await prisma.$transaction(async (tx) => {
      const result = await tx.order.updateMany({
        where: { id: order.id, status: "PENDING", createdAt: { lt: cutoff } },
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

    if (done) {
      cancelled.push(order.id);
      ordersCancelledTotal.inc();
      ordersExpiredTotal.inc();
    }
  }
  return cancelled;
}
