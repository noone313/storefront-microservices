import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(3001),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32),
JWT_EXPIRES_IN_SECONDS: z.coerce.number().int().positive().default(900),
AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  CORS_ORIGIN: z.string().default("*"),
  BODY_LIMIT: z.string().default("10kb"),
});

export const config = schema.parse(process.env);