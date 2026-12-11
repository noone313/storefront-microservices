import { z } from "zod";

// حقول البطاقة كلها اختيارية: الدفع محاكاة سهلة الإدخال
export const createPaymentSchema = z.object({
  amountCents: z.number().int().min(0),
  orderId: z.string().uuid().optional(),
  cardNumber: z.string().max(30).optional(),
  cardName: z.string().max(100).optional(),
  expiry: z.string().max(10).optional(),
  cvv: z.string().max(4).optional(),
});

export const refundPaymentSchema = z.object({
  reference: z.string().min(4).max(64),
});
