import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from "prom-client";
import type { Request, RequestHandler } from "express";

const SERVICE = "product-service";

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

export const orderEventsProcessedTotal = new Counter({
  name: "order_events_processed_total",
  help: "Order events applied to product stock",
  labelNames: ["event"],
  registers: [metricsRegistry],
});

export const duplicateEventsIgnoredTotal = new Counter({
  name: "duplicate_events_ignored_total",
  help: "Events skipped because they were already processed",
  registers: [metricsRegistry],
});

export const cacheHitsTotal = new Counter({
  name: "product_cache_hits_total",
  help: "Product list cache hits",
  registers: [metricsRegistry],
});

export const cacheMissesTotal = new Counter({
  name: "product_cache_misses_total",
  help: "Product list cache misses",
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

export const redisCommandDuration = new Histogram({
  name: "redis_command_duration_seconds",
  help: "Redis command duration in seconds",
  labelNames: ["command"],
  buckets: [0.0005, 0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25],
  registers: [metricsRegistry],
});

export const redisErrorsTotal = new Counter({
  name: "redis_errors_total",
  help: "Redis command errors",
  labelNames: ["command"],
  registers: [metricsRegistry],
});

export const consumerFailuresTotal = new Counter({
  name: "consumer_processing_failures_total",
  help: "Message processing failures before retry or dead-letter",
  labelNames: ["queue"],
  registers: [metricsRegistry],
});

export const retryScheduledTotal = new Counter({
  name: "consumer_retries_scheduled_total",
  help: "Delayed retries scheduled",
  labelNames: ["queue"],
  registers: [metricsRegistry],
});

export const deadLetteredTotal = new Counter({
  name: "consumer_dead_lettered_total",
  help: "Messages dead-lettered",
  labelNames: ["queue"],
  registers: [metricsRegistry],
});

export const queueDepth = new Gauge({
  name: "rabbitmq_queue_depth",
  help: "Messages ready in a queue as seen by the consumer",
  labelNames: ["queue"],
  registers: [metricsRegistry],
});

export const reservationsAutoConfirmedTotal = new Counter({
  name: "reservations_auto_confirmed_total",
  help: "Reservations confirmed by the periodic settlement sweep",
  registers: [metricsRegistry],
});
