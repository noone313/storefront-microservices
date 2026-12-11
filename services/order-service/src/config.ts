import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(3003),
  DATABASE_URL: z.string().min(1),
  JWT_ISSUER: z.string().min(1).default("auth-service"),
  JWT_AUDIENCE: z.string().min(1).default("ecommerce-api"),
  AUTH_JWKS_URL: z.string().min(1).default("http://127.0.0.1:3001/.well-known/jwks.json"),
  PRODUCT_SERVICE_URL: z.string().min(1).default("http://127.0.0.1:3002"),
  PAYMENT_SERVICE_URL: z.string().min(1).default("http://127.0.0.1:3004"),
  RABBITMQ_URL: z.string().min(1).default("amqp://guest:guest@127.0.0.1:5672"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  CORS_ORIGIN: z.string().default("*"),
  BODY_LIMIT: z.string().default("10kb"),
  INTERNAL_API_TOKEN: z.string().default(""),
});

export const config = schema.parse(process.env);
