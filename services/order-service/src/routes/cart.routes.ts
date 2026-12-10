import { Router } from "express";
import {
  addCartItemSchema,
  simulatedCardSchema,
  updateCartItemSchema,
} from "../schemas/cart.schema";
import * as cartService from "../services/cart.service";
import { authenticate } from "../middlewares/authenticate";

export const cartRouter = Router();

function paramProductId(raw: string | string[]): string {
  return Array.isArray(raw) ? raw[0] : raw;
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
    res.status(201).json(await cartService.checkout(req.user!, card, req.headers.authorization!));
  } catch (err) {
    next(err);
  }
});
