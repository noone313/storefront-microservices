import { z } from "zod";

export const createProductSchema = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
  priceCents: z.number().int().min(0),
  currency: z.string().trim().length(3).toUpperCase().optional(),
  stock: z.number().int().min(0).optional(),
  active: z.boolean().optional(),
});
