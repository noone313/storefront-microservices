import { prisma } from "../db";
import { AppError } from "../errors";
import { createOrder, fetchProduct, requestPayment } from "./order.service";
import type { SimulatedCardInput } from "./order.service";
import { ordersPaidTotal, paymentsDeclinedTotal } from "../metrics";

export async function listCart(userId: string) {
  const items = await prisma.cartItem.findMany({
    where: { userId },
    orderBy: { updatedAt: "asc" },
  });

  const enriched = await Promise.all(
    items.map(async (item) => {
      const product = await fetchProduct(item.productId).catch(() => null);
      const lineTotalCents = product ? product.priceCents * item.quantity : 0;
      return { productId: item.productId, quantity: item.quantity, product, lineTotalCents };
    }),
  );

  const totalCents = enriched.reduce((sum, item) => sum + item.lineTotalCents, 0);
  return { items: enriched, totalCents };
}

export async function addItem(userId: string, productId: string, quantity: number) {
  await fetchProduct(productId);

  const existing = await prisma.cartItem.findUnique({
    where: { userId_productId: { userId, productId } },
  });
  const nextQuantity = (existing?.quantity ?? 0) + quantity;
  if (nextQuantity > 100) throw new AppError(400, "Quantity too large");

  return prisma.cartItem.upsert({
    where: { userId_productId: { userId, productId } },
    create: { userId, productId, quantity },
    update: { quantity: nextQuantity },
  });
}

export async function updateItem(userId: string, productId: string, quantity: number) {
  const result = await prisma.cartItem.updateMany({
    where: { userId, productId },
    data: { quantity },
  });
  if (result.count === 0) throw new AppError(404, "Cart item not found");

  return prisma.cartItem.findUniqueOrThrow({
    where: { userId_productId: { userId, productId } },
  });
}

export async function removeItem(userId: string, productId: string) {
  await prisma.cartItem.deleteMany({ where: { userId, productId } });
}

export async function clearCart(userId: string) {
  await prisma.cartItem.deleteMany({ where: { userId } });
}

export async function checkout(
  user: { id: string; role: string },
  card: SimulatedCardInput | undefined,
  authorization: string,
) {
  const cart = await listCart(user.id);
  if (cart.items.length === 0) throw new AppError(400, "Cart is empty");

  // قرار الدفع من خدمة الدفع أولًا، فلا يُنشأ طلب عند بطاقة مرفوضة
  let payment;
  if (card?.cardNumber) {
    payment = await requestPayment(cart.totalCents, undefined, card, authorization);
    if (payment.status !== "APPROVED") {
      paymentsDeclinedTotal.inc();
      throw new AppError(402, "Payment declined by simulated gateway");
    }
  }

  const order = await createOrder(
    user.id,
    cart.items.map((item) => ({ productId: item.productId, quantity: item.quantity })),
    { clearCart: true },
  );

  if (!payment) return { order, paid: false as const };

  const paidOrder = await prisma.order.update({
    where: { id: order.id },
    data: { status: "PAID", paymentRef: payment.reference },
    include: { items: true },
  });
  ordersPaidTotal.inc();
  return { order: paidOrder, paid: true as const };
}
