import { Counter, Histogram, Registry, collectDefaultMetrics } from "prom-client";
import type { Request, RequestHandler } from "express";

const SERVICE = "payment-service";

export const metricsRegistry = new Registry();
metricsRegistry.setDefaultLabels({ service: SERVICE });
collectDefaultMetrics({ register: metricsRegistry });

export const httpRequestsTotal = new Counter({
  name: "http_requests_total",
  help: "Total number of HTTP requests handled",
  labelNames: ["method", "route", "status"],
  registers: [metricsRegistry],
});

export const httpRequestDuration = new Histogram({
  name: "http_request_duration_seconds",
  help: "HTTP request latency in seconds",
  labelNames: ["method", "route", "status"],
  buckets: [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [metricsRegistry],
});

function routeLabel(req: Request): string {
  if (req.route) return `${req.baseUrl}${req.route.path}` || "/";
  return "unmatched";
}

export const httpMetrics: RequestHandler = (req, res, next) => {
  if (req.path === "/metrics") return next();
  const start = process.hrtime.bigint();
  res.on("finish", () => {
    const labels = {
      method: req.method,
      route: routeLabel(req),
      status: String(res.statusCode),
    };
    httpRequestsTotal.inc(labels);
    httpRequestDuration.observe(
      labels,
      Number(process.hrtime.bigint() - start) / 1e9,
    );
  });
  next();
};

export const metricsEndpoint: RequestHandler = async (_req, res) => {
  res.setHeader("Content-Type", metricsRegistry.contentType);
  res.end(await metricsRegistry.metrics());
};

export const paymentsTotal = new Counter({
  name: "payments_total",
  help: "Simulated payment attempts by outcome",
  labelNames: ["status"],
  registers: [metricsRegistry],
});

export const paymentsRefundedTotal = new Counter({
  name: "payments_refunded_total",
  help: "Approved payments reversed by checkout compensation",
  registers: [metricsRegistry],
});

// زمن استعلامات قاعدة البيانات عبر سياق Prisma (لا يشمل SQL النصي أو القيم)
export const dbQueryDuration = new Histogram({
  name: "db_query_duration_seconds",
  help: "Database operation duration in seconds",
  labelNames: ["model", "operation"],
  buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5],
  registers: [metricsRegistry],
});

export const dbQueryErrorsTotal = new Counter({
  name: "db_query_errors_total",
  help: "Database operation errors",
  labelNames: ["model", "operation"],
  registers: [metricsRegistry],
});
