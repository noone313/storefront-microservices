import { randomUUID } from "node:crypto";
import { prisma } from "../db";
import { AppError } from "../errors";
import { paymentsTotal } from "../metrics";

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

  return prisma.payment.create({
    data: {
      orderId: input.orderId ?? null,
      amountCents: input.amountCents,
      status: declined ? "DECLINED" : "APPROVED",
      reference,
      cardLast4: input.cardNumber ? input.cardNumber.trim().slice(-4) : null,
    },
  }).then((payment) => {
    paymentsTotal.inc({ status: payment.status });
    return payment;
  });
}

export async function getPayment(id: string) {
  const payment = await prisma.payment.findUnique({ where: { id } });
  if (!payment) throw new AppError(404, "Payment not found");
  return payment;
}
