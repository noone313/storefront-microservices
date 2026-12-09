import { prisma } from "../db";
import { AppError } from "../errors";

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
