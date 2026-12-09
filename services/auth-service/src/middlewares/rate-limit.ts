import { RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { AppError } from "../errors";
import { config } from "../config";

const onLimit: RequestHandler = (_req, _res, next) => {
  next(new AppError(429, "Too many requests, please try again later"));
};

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.AUTH_RATE_LIMIT_MAX,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: onLimit,
});