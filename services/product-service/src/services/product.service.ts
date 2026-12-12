import { prisma } from "../db";
import { AppError } from "../errors";
import { Prisma, type Product } from "../generated/prisma/client";
import {
  cacheGetJson,
  cacheSetJson,
  invalidateProductsCache,
  productsListVersion,
} from "../cache";
import { reservationsAutoConfirmedTotal } from "../metrics";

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

// حجز المخزون عند وصول حدث طلب: الخصم والحجز في نفس المعاملة.
// يرجع معرّفات المنتجات التي لم يتوفر لها مخزون (لا يُنشأ لها حجز)
export async function reserveForOrder(
  orderId: string,
  items: { productId: string; quantity: number }[],
  status: "RESERVED" | "CONFIRMED" = "RESERVED",
  db: Db = prisma,
): Promise<string[]> {
  const skipped: string[] = [];
  for (const item of items) {
    const result = await db.product.updateMany({
      where: { id: item.productId, stock: { gte: item.quantity } },
      data: { stock: { decrement: item.quantity } },
    });
    if (result.count === 0) {
      skipped.push(item.productId);
      continue;
    }
    await db.stockReservation.create({
      data: { orderId, productId: item.productId, quantity: item.quantity, status },
    });
  }
  return skipped;
}

// تحرير الحجوزات القائمة فقط. تحديث الحالة بشرط RESERVED يضمن التحرير مرة واحدة
export async function releaseForOrder(orderId: string, db: Db = prisma) {
  const reservations = await db.stockReservation.findMany({
    where: { orderId, status: "RESERVED" },
  });
  for (const reservation of reservations) {
    const released = await db.stockReservation.updateMany({
      where: { id: reservation.id, status: "RESERVED" },
      data: { status: "RELEASED" },
    });
    if (released.count === 1) {
      await db.product.updateMany({
        where: { id: reservation.productId },
        data: { stock: { increment: reservation.quantity } },
      });
    }
  }
}

// تسوية دورية: حجز ما زال RESERVED لكن حدث الدفع مسجّل → يؤكَّد.
// يعالج سباق القراءة حين يُسجَّل الدفع بين فحص الإنشاء وتثبيت صف الحجز.
export async function confirmSettledReservations(): Promise<number> {
  const orders = await prisma.stockReservation.findMany({
    where: { status: "RESERVED" },
    select: { orderId: true },
    distinct: ["orderId"],
    take: 500,
  });

  let confirmed = 0;
  for (const { orderId } of orders) {
    const paid = await prisma.processedEvent.findFirst({
      where: { orderId, type: "order.paid" },
      select: { eventId: true },
    });
    if (!paid) continue;
    const result = await prisma.stockReservation.updateMany({
      where: { orderId, status: "RESERVED" },
      data: { status: "CONFIRMED" },
    });
    confirmed += result.count;
  }

  if (confirmed > 0) reservationsAutoConfirmedTotal.inc(confirmed);
  return confirmed;
}

// تأكيد صلاحية الحجز قبل إتمام دفعة معلّقة: كل بند له حجز قائم بالكمية المطلوبة
export async function reservationsValid(
  orderId: string,
  items: { productId: string; quantity: number }[],
): Promise<boolean> {
  if (items.length === 0) return false;
  const rows = await prisma.stockReservation.findMany({ where: { orderId } });
  return items.every((item) => {
    const row = rows.find((r) => r.productId === item.productId);
    return Boolean(
      row &&
        (row.status === "RESERVED" || row.status === "CONFIRMED") &&
        row.quantity >= item.quantity,
    );
  });
}

// ترتيب الأحداث غير مضمون بين الطوابير: إن وصل الدفع قبل الإنشاء نحجز ونؤكد مباشرة.
// إن كان الحجز موجودًا مسبقًا نكتفي بتأكيده، فلا خصم مزدوج ولا حجز بلا تأكيد.
export async function confirmOrReserveForOrder(
  orderId: string,
  items: { productId: string; quantity: number }[],
  db: Db = prisma,
): Promise<string[]> {
  const skipped: string[] = [];
  for (const item of items) {
    const confirmed = await db.stockReservation.updateMany({
      where: { orderId, productId: item.productId, status: "RESERVED" },
      data: { status: "CONFIRMED" },
    });
    if (confirmed.count === 1) continue;

    const existing = await db.stockReservation.findUnique({
      where: { orderId_productId: { orderId, productId: item.productId } },
    });
    if (existing) continue;

    const result = await db.product.updateMany({
      where: { id: item.productId, stock: { gte: item.quantity } },
      data: { stock: { decrement: item.quantity } },
    });
    if (result.count === 0) {
      skipped.push(item.productId);
      continue;
    }
    try {
      await db.stockReservation.create({
        data: { orderId, productId: item.productId, quantity: item.quantity, status: "CONFIRMED" },
      });
    } catch (err) {
      // سباق مع حدث آخر لنفس البند: صف الحجز أُنشئ للتو
      if ((err as { code?: string }).code !== "P2002") throw err;
      const confirmed = await db.stockReservation.updateMany({
        where: { orderId, productId: item.productId, status: "RESERVED" },
        data: { status: "CONFIRMED" },
      });
      if (confirmed.count === 0) {
        // الصف موجود ومؤكد مسبقًا: خصمنا لم يُطبَّق فعليًا، نتراجع عنه
        await db.product.updateMany({
          where: { id: item.productId },
          data: { stock: { increment: item.quantity } },
        });
      }
    }
  }
  return skipped;
}
