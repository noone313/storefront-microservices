import { prisma } from "../db";
import { AppError } from "../errors";
import { Prisma } from "../generated/prisma/client";

type Db = Prisma.TransactionClient | typeof prisma;

export function listActive() {
  return prisma.product.findMany({
    where: { active: true },
    orderBy: { createdAt: "asc" },
  });
}

export async function getActiveById(id: string) {
  const product = await prisma.product.findUnique({ where: { id } });
  if (!product || !product.active) throw new AppError(404, "Product not found");
  return product;
}

export function create(data: {
  name: string;
  description?: string;
  priceCents: number;
  currency?: string;
  stock?: number;
  active?: boolean;
}) {
  return prisma.product.create({ data });
}

export async function update(
  id: string,
  data: {
    name?: string;
    description?: string | null;
    priceCents?: number;
    currency?: string;
    stock?: number;
    active?: boolean;
  },
) {
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) throw new AppError(404, "Product not found");
  return prisma.product.update({ where: { id }, data });
}

// خصم المخزون عند وصول حدث طلب جديد. يرجع معرّفات المنتجات التي لم يتوفر لها مخزون
export async function applyOrderCreated(
  items: { productId: string; quantity: number }[],
  db: Db = prisma,
): Promise<string[]> {
  const skipped: string[] = [];
  for (const item of items) {
    const result = await db.product.updateMany({
      where: { id: item.productId, stock: { gte: item.quantity } },
      data: { stock: { decrement: item.quantity } },
    });
    if (result.count === 0) skipped.push(item.productId);
  }
  return skipped;
}

// إرجاع المخزون عند إلغاء الطلب (حدث تعويضي)
export async function applyOrderCancelled(
  items: { productId: string; quantity: number }[],
  db: Db = prisma,
) {
  for (const item of items) {
    await db.product.updateMany({
      where: { id: item.productId },
      data: { stock: { increment: item.quantity } },
    });
  }
}
