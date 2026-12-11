import { randomUUID } from "node:crypto";
import { prisma } from "../db";
import { AppError } from "../errors";
import { paymentsRefundedTotal, paymentsTotal } from "../metrics";

export interface CardInput {
  cardNumber?: string;
  cardName?: string;
  expiry?: string;
  cvv?: string;
}

// أي بطاقة تُقبل، وما ينتهي بأربعة أصفار يُرفض للتوضيح
export async function createPayment(input: CardInput & { amountCents: number; orderId?: string }) {
  const declined = input.cardNumber?.trim().endsWith("0000") ?? false;
  const reference = `SIM-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 6).toUpperCase()}`;

  try {
    const payment = await prisma.payment.create({
      data: {
        orderId: input.orderId ?? null,
        amountCents: input.amountCents,
        status: declined ? "DECLINED" : "APPROVED",
        reference,
        cardLast4: input.cardNumber ? input.cardNumber.trim().slice(-4) : null,
        approvedOrderId: !declined && input.orderId ? input.orderId : null,
      },
    });
    paymentsTotal.inc({ status: payment.status });
    return payment;
  } catch (err) {
    // قيد approvedOrderId الفريد يضمن دفعة معتمدة واحدة لكل طلب؛ نعيد القائمة بدل سحب ثانٍ
    if (declined || !input.orderId) throw err;
    if ((err as { code?: string }).code !== "P2002") throw err;
    const existing = await prisma.payment.findFirst({
      where: { orderId: input.orderId, status: "APPROVED" },
    });
    if (existing) return existing;
    throw err;
  }
}

export async function getPayment(id: string) {
  const payment = await prisma.payment.findUnique({ where: { id } });
  if (!payment) throw new AppError(404, "Payment not found");
  return payment;
}

// آخر دفعة معتمدة أو مسترجعة لطلب معيّن (للمطابقة الدورية)
export async function findPaymentByOrder(orderId: string) {
  return prisma.payment.findFirst({
    where: { orderId, status: { in: ["APPROVED", "REFUNDED"] } },
    orderBy: { createdAt: "desc" },
  });
}

// تعويض الساغا: عكس دفعة معتمدة مرة واحدة فقط، والإعادة آمنة
export async function refundPayment(reference: string) {
  const payment = await prisma.payment.findUnique({ where: { reference } });
  if (!payment) throw new AppError(404, "Payment not found");
  if (payment.status === "REFUNDED") return payment;
  if (payment.status !== "APPROVED") {
    throw new AppError(409, "Only approved payments can be refunded");
  }

  const updated = await prisma.payment.updateMany({
    where: { id: payment.id, status: "APPROVED" },
    data: { status: "REFUNDED" },
  });
  if (updated.count === 0) {
    return prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
  }
  paymentsRefundedTotal.inc();
  return prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
}
