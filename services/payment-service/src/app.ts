import { randomUUID } from "node:crypto";
import express, { Application, Request, Response } from "express";
import helmet from "helmet";
import cors from "cors";
import pinoHttp from "pino-http";
import { prisma } from "./db";
import { paymentRouter } from "./routes/payment.routes";
import { internalPaymentRouter } from "./routes/internal.routes";
import { requireInternalToken } from "./middlewares/internal-auth";
import { errorHandler, notFound } from "./middlewares/error-handler";
import { config } from "./config";
import { logger } from "./logger";
import { httpMetrics, metricsEndpoint } from "./metrics";

function generateRequestId(req: Request): string {
  const incoming = req.headers["x-request-id"];
  const isValid =
    typeof incoming === "string" && /^[\w-]{1,100}$/.test(incoming);
  return isValid ? incoming : randomUUID();
}

export const app: Application = express();

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  }),
);

app.use(
  cors({
    origin: config.CORS_ORIGIN === "*" ? true : config.CORS_ORIGIN.split(","),
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-request-id"],
    credentials: true,
    maxAge: 86400,
  }),
);

app.use(express.json({ limit: config.BODY_LIMIT }));

app.use(
  pinoHttp({
    logger,
    level: config.LOG_LEVEL,
    genReqId: (req, res) => {
      const id = generateRequestId(req);
      res.setHeader("x-request-id", id);
      return id;
    },
    serializers: {
      req: (req) => ({
        id: req.id,
        method: req.method,
        url: req.url,
        remoteAddress: req.ip,
      }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
    customLogLevel: (req, res, err) => {
      if (err) return "error";
      if (res.statusCode >= 500) return "error";
      if (res.statusCode >= 400) return "warn";
      return "info";
    },
  }),
);

app.use(httpMetrics);
// يُسحب داخليًا فقط (Prometheus)، وغير معروض عبر البوابة
app.get("/metrics", metricsEndpoint);

app.get("/health", (_req: Request, res: Response) => {
  res.json({
    status: "ok",
    service: "payment-service",
    timestamp: new Date().toISOString(),
  });
});

app.get("/ready", async (_req: Request, res: Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ready", service: "payment-service" });
  } catch (err) {
    logger.error({ err }, "Readiness check failed: database unreachable");
    res.status(503).json({ status: "unavailable", service: "payment-service" });
  }
});

app.use("/internal/payments", requireInternalToken, internalPaymentRouter);
app.use("/payments", paymentRouter);

app.use(notFound);
app.use(errorHandler);
