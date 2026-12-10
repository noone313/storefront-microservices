import { prisma } from "../db";
import { AppError } from "../errors";
import { Prisma, type Product } from "../generated/prisma/client";
import {
  cacheGetJson,
  cacheSetJson,
  invalidateProductsCache,
  productsListVersion,
} from "../cache";

const LIST_CACHE_TTL_SECONDS = 15;

type Db = Prisma.TransactionClient | typeof prisma;

export async function listActive(filters: { limit?: number; offset?: number; q?: string } = {}) {
  const limit = filters.limit ?? 20;
  const offset = filters.offset ?? 0;
  const version = await productsListVersion();
  const cacheKey = `products:list:${version}:${limit}:${offset}:${filters.q ?? ""}`;

  const cached = await cacheGetJson<{ products: Product[]; total: number }>(cacheKey);
  if (cached) return cached;

  const where = {
    active: true,
    ...(filters.q ? { name: { contains: filters.q, mode: "insensitive" as const } } : {}),
  };

  const [products, total] = await prisma.$transaction([
    prisma.product.findMany({
      where,
      orderBy: { createdAt: "asc" },
      take: limit,
      skip: offset,
    }),
    prisma.product.count({ where }),
  ]);

  const result = { products, total };
  await cacheSetJson(cacheKey, result, LIST_CACHE_TTL_SECONDS);
  return result;
}

export async function getActiveById(id: string) {
  const product = await prisma.product.findUnique({ where: { id } });
  if (!product || !product.active) throw new AppError(404, "Product not found");
  return product;
}

export async function create(data: {
  name: string;
  description?: string;
  priceCents: number;
  currency?: string;
  stock?: number;
  active?: boolean;
}) {
  const product = await prisma.product.create({ data });
  await invalidateProductsCache();
  return product;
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
  const product = await prisma.product.update({ where: { id }, data });
  await invalidateProductsCache();
  return product;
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
