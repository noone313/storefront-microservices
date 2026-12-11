import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(3002),
  DATABASE_URL: z.string().min(1),
  JWT_ISSUER: z.string().min(1).default("auth-service"),
  JWT_AUDIENCE: z.string().min(1).default("ecommerce-api"),
  AUTH_JWKS_URL: z.string().min(1).default("http://127.0.0.1:3001/.well-known/jwks.json"),
  RABBITMQ_URL: z.string().min(1).optional(),
  REDIS_URL: z.string().min(1).optional(),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  CORS_ORIGIN: z.string().default("*"),
  BODY_LIMIT: z.string().default("10kb"),
  INTERNAL_API_TOKEN: z.string().default(""),
});

export const config = schema.parse(process.env);
