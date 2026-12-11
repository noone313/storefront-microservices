import {
  Counter,
  Gauge,
  Histogram,
  Registry,
  collectDefaultMetrics,
} from "prom-client";
import type { Request, RequestHandler } from "express";

const SERVICE = "order-service";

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

export const ordersCreatedTotal = new Counter({
  name: "orders_created_total",
  help: "Orders created",
  registers: [metricsRegistry],
});

export const ordersPaidTotal = new Counter({
  name: "orders_paid_total",
  help: "Orders marked as paid",
  registers: [metricsRegistry],
});

export const ordersCancelledTotal = new Counter({
  name: "orders_cancelled_total",
  help: "Orders cancelled",
  registers: [metricsRegistry],
});

export const paymentsDeclinedTotal = new Counter({
  name: "payments_declined_total",
  help: "Payment attempts declined by the simulated gateway",
  registers: [metricsRegistry],
});

export const checkoutCompensationsTotal = new Counter({
  name: "checkout_compensations_total",
  help: "Approved payments refunded because the order could not be completed",
  registers: [metricsRegistry],
});

export const ordersExpiredTotal = new Counter({
  name: "orders_expired_total",
  help: "Unpaid orders cancelled by the payment deadline sweeper",
  registers: [metricsRegistry],
});

export const reconciliationRunsTotal = new Counter({
  name: "reconciliation_runs_total",
  help: "Payment reconciliation sweeps executed",
  registers: [metricsRegistry],
});

export const reconciliationFinalizedTotal = new Counter({
  name: "reconciliation_finalized_total",
  help: "Pending orders finalized from an approved payment",
  registers: [metricsRegistry],
});

export const reconciliationFailuresTotal = new Counter({
  name: "reconciliation_failures_total",
  help: "Reconciliation attempts that will be retried",
  registers: [metricsRegistry],
});

export const reconciliationBacklogOrders = new Gauge({
  name: "reconciliation_backlog_orders",
  help: "Orders past the reconciliation horizon that still need attention",
  labelNames: ["status"],
  registers: [metricsRegistry],
});

export const outboxEventsPublishedTotal = new Counter({
  name: "outbox_events_published_total",
  help: "Outbox events published to RabbitMQ",
  registers: [metricsRegistry],
});

export const outboxPendingEvents = new Gauge({
  name: "outbox_pending_events",
  help: "Outbox events not yet published",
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

export const outboxPublishFailuresTotal = new Counter({
  name: "outbox_publish_failures_total",
  help: "Outbox publish attempts that failed and will retry",
  registers: [metricsRegistry],
});
