import { Router } from "express";
import { createOrderSchema } from "../schemas/order.schema";
import * as orderService from "../services/order.service";
import { authenticate } from "../middlewares/authenticate";
import { publishOrderCancelled, publishOrderCreated } from "../events/publisher";
import { logger } from "../logger";

export const orderRouter = Router();

function paramId(raw: string | string[]): string {
  return Array.isArray(raw) ? raw[0] : raw;
}

orderRouter.post("/", authenticate, async (req, res, next) => {
  try {
    const { items } = createOrderSchema.parse(req.body);
    const order = await orderService.createOrder(req.user!.id, items);

    // نشر الحدث بعد نجاح الحفظ. فشل النشر لا يُفشل الطلب (يُسجَّل تحذيرًا)
    await publishOrderCreated({
      event: "order.created",
      orderId: order.id,
      userId: order.userId,
      totalCents: order.totalCents,
      items: order.items.map((i) => ({
        productId: i.productId,
        quantity: i.quantity,
        unitPriceCents: i.unitPriceCents,
      })),
      occurredAt: new Date().toISOString(),
    }).catch((err) => logger.warn({ err, orderId: order.id }, "failed to publish order.created"));

    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
});

orderRouter.get("/:id", authenticate, async (req, res, next) => {
  try {
    res.json({ order: await orderService.getOrder(paramId(req.params.id), req.user!) });
  } catch (err) {
    next(err);
  }
});

orderRouter.post("/:id/pay", authenticate, async (req, res, next) => {
  try {
    res.json({ order: await orderService.payOrder(paramId(req.params.id), req.user!) });
  } catch (err) {
    next(err);
  }
});

orderRouter.post("/:id/cancel", authenticate, async (req, res, next) => {
  try {
    const order = await orderService.cancelOrder(paramId(req.params.id), req.user!);

    // حدث تعويضي: خدمة المنتجات تعيد الكمية إلى المخزون
    await publishOrderCancelled({
      event: "order.cancelled",
      orderId: order.id,
      userId: order.userId,
      items: order.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      occurredAt: new Date().toISOString(),
    }).catch((err) => logger.warn({ err, orderId: order.id }, "failed to publish order.cancelled"));

    res.json({ order });
  } catch (err) {
    next(err);
  }
});
