import { Router } from "express";
import { createOrderSchema, listOrdersQuerySchema } from "../schemas/order.schema";
import { simulatedCardSchema } from "../schemas/cart.schema";
import * as orderService from "../services/order.service";
import { authenticate } from "../middlewares/authenticate";
import { flushOutbox } from "../events/publisher";
import { logger } from "../logger";

export const orderRouter = Router();

function paramId(raw: string | string[]): string {
  return Array.isArray(raw) ? raw[0] : raw;
}

function triggerOutboxFlush() {
  // لا ننتظر النشر: الطلب محفوظ مع حدثه، والموزّع الدوري سيكمل عند أي فشل
  void flushOutbox().catch((err) => logger.warn({ err }, "outbox flush failed"));
}

orderRouter.post("/", authenticate, async (req, res, next) => {
  try {
    const { items } = createOrderSchema.parse(req.body);
    const order = await orderService.createOrder(req.user!.id, items);
    triggerOutboxFlush();
    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
});

orderRouter.get("/", authenticate, async (req, res, next) => {
  try {
    const query = listOrdersQuerySchema.parse(req.query);
    res.json(await orderService.listOrders(req.user!, query));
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
    const card = simulatedCardSchema.parse(req.body ?? {});
    const order = await orderService.payOrder(
      paramId(req.params.id),
      req.user!,
      card,
      req.headers.authorization!,
    );
    triggerOutboxFlush();
    res.json({ order, payment: { simulated: true, reference: order.paymentRef } });
  } catch (err) {
    next(err);
  }
});

orderRouter.post("/:id/cancel", authenticate, async (req, res, next) => {
  try {
    const order = await orderService.cancelOrder(paramId(req.params.id), req.user!);
    triggerOutboxFlush();
    res.json({ order });
  } catch (err) {
    next(err);
  }
});
