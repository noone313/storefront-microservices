import { randomUUID } from "node:crypto";
import express, { Application, Request, Response } from "express";
import helmet from "helmet";
import cors from "cors";
import pino from "pino";
import pinoHttp from "pino-http";
import { trace } from "@opentelemetry/api";
import { prisma } from "./db";
import { authRouter } from "./routes/auth.routes";
import { errorHandler, notFound } from "./middlewares/error-handler";
import { config } from "./config";
import { publicJwk } from "./keys";
import { httpMetrics, metricsEndpoint } from "./metrics";
// ---- Logger مخصص للتطبيق (على contrary لـ req.log الذي يضيفه pino-http لكل طلب) ----
// معرّفات التتبع النشط لكل سجل، دون أي معرفات وهمية عند غيابه
function traceMixin() {
  const span = trace.getActiveSpan();
  if (!span) return {};
  const { traceId, spanId } = span.spanContext();
  return { trace_id: traceId, span_id: spanId };
}

export const logger = pino({ level: config.LOG_LEVEL, mixin: traceMixin });

// ---- مساعدة لتوليد/التحقق من معرّف الطلب (Request ID) ----
function generateRequestId(req: Request): string {
  const incoming = req.headers["x-request-id"];
  const isValid =
    typeof incoming === "string" && /^[\w-]{1,100}$/.test(incoming);
  return isValid ? incoming : randomUUID();
}

export const app: Application = express();

// ============================================================
// 1. وسائط الأمان (Security)
// ============================================================
app.use(
  helmet({
    contentSecurityPolicy: false, // يمكن تفعيله وتكوينه يدوياً إذا لزم الأمر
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

// ============================================================
// 2. وسائط تحليل الطلب (Parsing)
// ============================================================
app.use(express.json({ limit: config.BODY_LIMIT }));

// ============================================================
// 3. وسائط التسجيل (Logging) – يجب أن يأتي بعد middlewares التي تضبط الـ IP الحقيقي (مثل trust proxy)
// ============================================================
app.use(
  pinoHttp({
    logger,
    level: config.LOG_LEVEL,
    genReqId: (req, res) => {
      const id = generateRequestId(req);
      res.setHeader("x-request-id", id);
      return id;
    },
    // نسجّل حقول محددة فقط، без headers (تحتوي على Authorization و cookies)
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
    customSuccessMessage: (req, res) => {
      const status = res.statusCode;
      if (status >= 500) return "server error";
      if (status >= 400) return "client error";
      return "request completed";
    },
  }),
);

// ============================================================
// 4. المقاييس (Metrics)
// ============================================================
app.use(httpMetrics);
// يُسحب داخليًا فقط (Prometheus)، وغير معروض عبر البوابة
app.get("/metrics", metricsEndpoint);

// ============================================================
// 5. نقاط المراقبة (Health / Readiness)
// ============================================================
// Liveness: العملية شغّالة (لا تعتمد على अधاريات خارجية)
app.get("/health", (_req: Request, res: Response) => {
  res.json({
    status: "ok",
    service: "auth-service",
    timestamp: new Date().toISOString(),
  });
});

// Readiness: جاهزة لاستقبال الطلبات (قاعدة البيانات متصلة)
app.get("/ready", async (_req: Request, res: Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ready", service: "auth-service" });
  } catch (err) {
    logger.error({ err }, "Readiness check failed: database unreachable");
    res.status(503).json({ status: "unavailable", service: "auth-service" });
  }
});

// ============================================================
// 5. المسارات (Routes)
// ============================================================
// المفتاح العام: الخدمات الثانية تتحقق منه بدون ما تعرف أي سر
app.get("/.well-known/jwks.json", (_req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json({ keys: [publicJwk] });
});
app.use("/auth", authRouter);

// ============================================================
// 6. معالجة الأخطاء (Error Handling)
// ============================================================
app.use(notFound);
app.use(errorHandler);

// ============================================================
// 7. تشغيل الخادم مع إيقاف أنيق (Graceful Shutdown)
// ============================================================
export function startServer(
  port: number = config.PORT,
): ReturnType<typeof app.listen> {
  const server = app.listen(port, () => {
    logger.info({ port }, `Auth service listening on port ${port}`);
  });

  const gracefulShutdown = (signal: string) => {
    logger.info({ signal }, `Received ${signal}, shutting down gracefully`);
    server.close(async () => {
      try {
        await prisma.$disconnect();
        logger.info("Prisma disconnected");
        process.exit(0);
      } catch (err) {
        logger.error({ err }, "Error during graceful shutdown");
        process.exit(1);
      }
    });

    // إجبار الإنهاء بعد مهلة إذا لم يغلق الخادم
    setTimeout(() => {
      logger.warn("Forced shutdown after timeout");
      process.exit(1);
    }, 10_000).unref();
  };

  process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
  process.on("SIGINT", () => gracefulShutdown("SIGINT"));

  // استثناءات غير ملتقطة
  process.on("uncaughtException", (err) => {
    logger.fatal({ err }, "Uncaught exception");
    process.exit(1);
  });

  process.on("unhandledRejection", (reason) => {
    logger.fatal({ reason }, "Unhandled rejection");
    process.exit(1);
  });

  return server;
}