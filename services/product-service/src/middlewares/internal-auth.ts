import { timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";
import { config } from "../config";
import { AppError } from "../errors";

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

// مسارات الخدمات الداخلية: رمز خدمة مشترك بدل توكن مستخدم
export const requireInternalToken: RequestHandler = (req, _res, next) => {
  const expected = config.INTERNAL_API_TOKEN;
  const provided = req.headers["x-internal-token"];
  if (!expected || typeof provided !== "string" || !safeEqual(provided, expected)) {
    next(new AppError(401, "Unauthorized"));
    return;
  }
  next();
};
