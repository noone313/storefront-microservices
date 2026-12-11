import { Router } from "express";
import type { Request } from "express";
import {
  addCartItemSchema,
  idempotencyKeySchema,
  simulatedCardSchema,
  updateCartItemSchema,
} from "../schemas/cart.schema";
import * as cartService from "../services/cart.service";
import { authenticate } from "../middlewares/authenticate";
import { AppError } from "../errors";
import { flushOutbox } from "../events/publisher";
import { logger } from "../logger";

function triggerOutboxFlush() {
  void flushOutbox().catch((err) => logger.warn({ err }, "outbox flush failed"));
}

export const cartRouter = Router();

function paramProductId(raw: string | string[]): string {
  return Array.isArray(raw) ? raw[0] : raw;
}

function idempotencyKey(req: Request): string | undefined {
  const raw = req.headers["idempotency-key"];
  if (raw === undefined) return undefined;
  const parsed = idempotencyKeySchema.safeParse(Array.isArray(raw) ? raw[0] : raw);
  if (!parsed.success) throw new AppError(400, "Invalid Idempotency-Key header");
  return parsed.data;
}

cartRouter.get("/", authenticate, async (req, res, next) => {
  try {
    res.json(await cartService.listCart(req.user!.id));
  } catch (err) {
    next(err);
  }
});

cartRouter.post("/items", authenticate, async (req, res, next) => {
  try {
    const { productId, quantity } = addCartItemSchema.parse(req.body ?? {});
    res.status(201).json({ item: await cartService.addItem(req.user!.id, productId, quantity) });
  } catch (err) {
    next(err);
  }
});

cartRouter.patch("/items/:productId", authenticate, async (req, res, next) => {
  try {
    const { quantity } = updateCartItemSchema.parse(req.body ?? {});
    res.json({
      item: await cartService.updateItem(
        req.user!.id,
        paramProductId(req.params.productId),
        quantity,
      ),
    });
  } catch (err) {
    next(err);
  }
});

cartRouter.delete("/items/:productId", authenticate, async (req, res, next) => {
  try {
    await cartService.removeItem(req.user!.id, paramProductId(req.params.productId));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

cartRouter.delete("/", authenticate, async (req, res, next) => {
  try {
    await cartService.clearCart(req.user!.id);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

cartRouter.post("/checkout", authenticate, async (req, res, next) => {
  try {
    const card = simulatedCardSchema.parse(req.body ?? {});
    const result = await cartService.checkout(
      req.user!,
      card,
      req.headers.authorization!,
      idempotencyKey(req),
    );
    triggerOutboxFlush();
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});
