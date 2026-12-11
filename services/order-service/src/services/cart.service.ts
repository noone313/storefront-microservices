import { prisma } from "../db";
import { AppError } from "../errors";
import { Prisma } from "../generated/prisma/client";
import { createOrder, fetchProduct, requestPayment } from "./order.service";
import type { SimulatedCardInput } from "./order.service";
import { paymentsDeclinedTotal } from "../metrics";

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
  idempotencyKey?: string,
) {
  if (idempotencyKey) {
    const existing = await prisma.checkoutRequest.findUnique({
      where: { userId_key: { userId: user.id, key: idempotencyKey } },
    });
    if (existing) return replayCheckout(existing);

    try {
      await prisma.checkoutRequest.create({ data: { userId: user.id, key: idempotencyKey } });
    } catch (err) {
      if ((err as { code?: string }).code !== "P2002") throw err;
      const raced = await prisma.checkoutRequest.findUnique({
        where: { userId_key: { userId: user.id, key: idempotencyKey } },
      });
      if (raced) return replayCheckout(raced);
      throw err;
    }
  }

  // حجز ذري: أول طلب يسحب بنود السلة يفوز، والثاني يجدها فارغة فيُرفض قبل أي دفع
  const items = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ product_id: string; quantity: number }[]>`
      DELETE FROM cart_items WHERE user_id = ${user.id}
      RETURNING product_id, quantity
    `;
    if (rows.length === 0) throw new AppError(409, "Cart is empty");
    return rows.map((row) => ({ productId: row.product_id, quantity: row.quantity }));
  });

  const restoreCart = () =>
    prisma.cartItem.createMany({
      data: items.map((item) => ({ userId: user.id, ...item })),
      skipDuplicates: true,
    });

  const releaseKey = () =>
    idempotencyKey
      ? prisma.checkoutRequest.deleteMany({ where: { userId: user.id, key: idempotencyKey } })
      : Promise.resolve();

  try {
    // قرار الدفع من خدمة الدفع بعد الحجز، فلا يُنشأ طلب عند بطاقة مرفوضة
    let payment;
    if (card?.cardNumber) {
      const lines = await Promise.all(
        items.map(async (item) => {
          const product = await fetchProduct(item.productId);
          if (product.stock < item.quantity) throw new AppError(409, "Insufficient stock");
          return product.priceCents * item.quantity;
        }),
      );
      const totalCents = lines.reduce((sum, line) => sum + line, 0);
      payment = await requestPayment(totalCents, undefined, card, authorization);
      if (payment.status !== "APPROVED") {
        paymentsDeclinedTotal.inc();
        throw new AppError(402, "Payment declined by simulated gateway");
      }
    }

    const order = await createOrder(
      user.id,
      items,
      payment ? { paymentRef: payment.reference } : {},
    );
    const response = { order, paid: Boolean(payment) };

    if (idempotencyKey) {
      await prisma.checkoutRequest.update({
        where: { userId_key: { userId: user.id, key: idempotencyKey } },
        data: { status: "COMPLETED", response: response as unknown as Prisma.InputJsonValue },
      });
    }
    return response;
  } catch (err) {
    // فشل الدفع أو إنشاء الطلب: تعود البنود للسلة ويُحرر مفتاح الإعادة
    await restoreCart().catch(() => {});
    await releaseKey().catch(() => {});
    throw err;
  }
}

// نفس المفتاح يعيد نفس الاستجابة بدل شراء جديد
function replayCheckout(row: { status: string; response: Prisma.JsonValue | null }) {
  if (row.status === "COMPLETED" && row.response) {
    return row.response as unknown as { order: unknown; paid: boolean };
  }
  throw new AppError(409, "Checkout already in progress");
}
