import { Router } from "express";
import {
  createProductSchema,
  listProductsQuerySchema,
  updateProductSchema,
} from "../schemas/product.schema";
import * as productService from "../services/product.service";
import { authenticate, requireRole } from "../middlewares/authenticate";

export const productRouter = Router();

productRouter.get("/", async (req, res, next) => {
  try {
    const query = listProductsQuerySchema.parse(req.query);
    res.json(await productService.listActive(query));
  } catch (err) {
    next(err);
  }
});

function paramId(raw: string | string[]): string {
  return Array.isArray(raw) ? raw[0] : raw;
}

productRouter.get("/:id", async (req, res, next) => {
  try {
    res.json({ product: await productService.getActiveById(paramId(req.params.id)) });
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

productRouter.patch("/:id", authenticate, requireRole("ADMIN"), async (req, res, next) => {
  try {
    const data = updateProductSchema.parse(req.body);
    res.json({ product: await productService.update(paramId(req.params.id), data) });
  } catch (err) {
    next(err);
  }
});
