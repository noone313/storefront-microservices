import { Router } from "express";
import { refundPaymentSchema } from "../schemas/payment.schema";
import * as paymentService from "../services/payment.service";

export const internalPaymentRouter = Router();

function paramId(raw: string | string[]): string {
  return Array.isArray(raw) ? raw[0] : raw;
}

// تستخدمه خدمة الطلبات في المطابقة الدورية بدل قراءة قاعدة الدفع مباشرة
internalPaymentRouter.get("/by-order/:orderId", async (req, res, next) => {
  try {
    res.json({
      payment: await paymentService.findPaymentByOrder(paramId(req.params.orderId)),
    });
  } catch (err) {
    next(err);
  }
});

internalPaymentRouter.post("/refund", async (req, res, next) => {
  try {
    const { reference } = refundPaymentSchema.parse(req.body ?? {});
    res.json({ payment: await paymentService.refundPayment(reference) });
  } catch (err) {
    next(err);
  }
});
