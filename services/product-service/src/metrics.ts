import { Counter, Histogram, Registry, collectDefaultMetrics } from "prom-client";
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
