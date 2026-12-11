import { z } from "zod";

export const addCartItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().min(1).max(100).default(1),
});

export const updateCartItemSchema = z.object({
  quantity: z.number().int().min(1).max(100),
});

// حقول البطاقة كلها اختيارية: الدفع محاكاة سهلة الإدخال
export const simulatedCardSchema = z.object({
  cardNumber: z.string().max(30).optional(),
  cardName: z.string().max(100).optional(),
  expiry: z.string().max(10).optional(),
  cvv: z.string().max(4).optional(),
});

export const idempotencyKeySchema = z.string().uuid();
