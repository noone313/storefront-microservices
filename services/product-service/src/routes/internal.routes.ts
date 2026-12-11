import { Router } from "express";
import { z } from "zod";
import { reservationsValid } from "../services/product.service";
import { AppError } from "../errors";

const checkSchema = z.object({
  orderId: z.string().uuid(),
  items: z
    .array(z.object({ productId: z.string().uuid(), quantity: z.number().int().min(1) }))
    .min(1),
});

export const internalProductRouter = Router();

// تتحقق خدمة الطلبات قبل إتمام دفعة معلّقة: هل الحجز ما زال صالحًا؟
internalProductRouter.post("/reservations/check", async (req, res, next) => {
  try {
    const data = checkSchema.safeParse(req.body ?? {});
    if (!data.success) throw new AppError(400, "Validation failed");
    res.json({ valid: await reservationsValid(data.data.orderId, data.data.items) });
  } catch (err) {
    next(err);
  }
});
