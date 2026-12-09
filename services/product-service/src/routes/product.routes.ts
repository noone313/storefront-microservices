import { Router } from "express";
import { createProductSchema } from "../schemas/product.schema";
import * as productService from "../services/product.service";
import { authenticate, requireRole } from "../middlewares/authenticate";

export const productRouter = Router();

productRouter.get("/", async (_req, res, next) => {
  try {
    res.json({ products: await productService.listActive() });
  } catch (err) {
    next(err);
  }
});

productRouter.get("/:id", async (req, res, next) => {
  try {
    res.json({ product: await productService.getActiveById(req.params.id) });
  } catch (err) {
    next(err);
  }
});

productRouter.post("/", authenticate, requireRole("ADMIN"), async (req, res, next) => {
  try {
    const data = createProductSchema.parse(req.body);
    res.status(201).json({ product: await productService.create(data) });
  } catch (err) {
    next(err);
  }
});
