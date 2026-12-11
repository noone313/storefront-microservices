import { Router } from "express";
import { createPaymentSchema, refundPaymentSchema } from "../schemas/payment.schema";
import * as paymentService from "../services/payment.service";
import { authenticate } from "../middlewares/authenticate";

export const paymentRouter = Router();

function paramId(raw: string | string[]): string {
  return Array.isArray(raw) ? raw[0] : raw;
}

paymentRouter.post("/", authenticate, async (req, res, next) => {
  try {
    const data = createPaymentSchema.parse(req.body ?? {});
    res.status(201).json({ payment: await paymentService.createPayment(data) });
  } catch (err) {
    next(err);
  }
});

// داخلي: تستخدمه خدمة الطلبات للتعويض فقط، وغير مكشوف عبر البوابة
paymentRouter.post("/refund", authenticate, async (req, res, next) => {
  try {
    const { reference } = refundPaymentSchema.parse(req.body ?? {});
    res.json({ payment: await paymentService.refundPayment(reference) });
  } catch (err) {
    next(err);
  }
});

paymentRouter.get("/:id", authenticate, async (req, res, next) => {
  try {
    res.json({ payment: await paymentService.getPayment(paramId(req.params.id)) });
  } catch (err) {
    next(err);
  }
});
