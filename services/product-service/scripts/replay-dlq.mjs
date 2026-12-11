#!/usr/bin/env node
// إعادة رسائل طابور ميت إلى طابورها الأصلي بعد إصلاح سبب الفشل.
// الاستخدام: node --env-file=.env scripts/replay-dlq.mjs <queue.dlq> [--to <queue>] [--limit N] [--apply]
import amqp from "amqplib";
import pino from "pino";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { context, propagation, SpanKind, trace } from "@opentelemetry/api";

const args = process.argv.slice(2);
const source = args[0];
const flag = (name) => {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
};
const apply = args.includes("--apply");
const limit = Number(flag("--limit") ?? 10);

if (!source || !source.endsWith(".dlq")) {
  console.error("Usage: replay-dlq.mjs <queue.dlq> [--to <queue>] [--limit N] [--apply]");
  process.exit(1);
}
const target = flag("--to") ?? source.slice(0, -".dlq".length);

const url = process.env.RABBITMQ_URL;
if (!url) {
  console.error("RABBITMQ_URL is not set");
  process.exit(1);
}

// تتبع عملية الإعادة نفسها؛ الـ traceparent يصبح سياق الرسالة الجديدة
process.env.OTEL_SERVICE_NAME ??= "dlq-replay";
const sdk = new NodeSDK({
  traceExporter: new OTLPTraceExporter({
    url: process.env.OTEL_EXPORTER_OTLP_ENDPOINT
      ? `${process.env.OTEL_EXPORTER_OTLP_ENDPOINT.replace(/\/$/, "")}/v1/traces`
      : "http://localhost:4318/v1/traces",
  }),
});
sdk.start();
const tracer = trace.getTracer("dlq-replay");
const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  base: null,
  mixin() {
    const span = trace.getActiveSpan();
    if (!span) return {};
    const { traceId, spanId } = span.spanContext();
    return { trace_id: traceId, span_id: spanId };
  },
});

function stripReplayHeaders(headers) {
  const copy = { ...(headers ?? {}) };
  delete copy.traceparent;
  delete copy.tracestate;
  delete copy["x-retries"];
  delete copy["x-error"];
  delete copy["x-original-queue"];
  return copy;
}

const connection = await amqp.connect(url);
const channel = await connection.createChannel();

try {
  const info = await channel.checkQueue(source);
  console.log(`source=${source} messages=${info.messageCount} target=${target} limit=${limit} mode=${apply ? "apply" : "dry-run"}`);
  if (info.messageCount === 0 || !apply) {
    if (!apply && info.messageCount > 0) console.log("pass --apply to move the messages");
    await channel.close();
    await connection.close();
    await sdk.shutdown();
    process.exit(0);
  }

  // نحرّك فقط لقطة الرسائل الموجودة الآن، حتى لا يلتقط السكربت ما يعيده المستهلك لحظيًا
  const max = Math.min(limit, info.messageCount);
  let moved = 0;
  await channel.consume(
    source,
    (msg) => {
      if (!msg || moved >= max) return;

      const headers = stripReplayHeaders(msg.properties.headers);
      headers["x-replayed"] = "true";

      const origin = headers["x-origin-traceparent"];
      const span = tracer.startSpan(`replay ${source}`, {
        kind: SpanKind.PRODUCER,
        attributes: {
          "messaging.system": "rabbitmq",
          "dlq.source": source,
          "dlq.target": target,
        },
      });
      if (typeof origin === "string") {
        // مرجع صريح للتتبع الأصلي، دون جعله أبًا لعملية الإعادة
        span.setAttribute("dlq.original_trace_id", origin.split("-")[1] ?? "");
      }

      const spanContext = trace.setSpan(context.active(), span);
      const carrier = { ...headers };
      propagation.inject(spanContext, carrier);

      context.with(spanContext, () => {
        channel.sendToQueue(target, msg.content, {
          persistent: true,
          contentType: msg.properties.contentType,
          headers: carrier,
        });
        logger.info({ dlqSource: source, target }, "dlq message replayed");
      });
      span.end();
      channel.ack(msg);

      moved += 1;
      if (moved >= max) {
        channel.cancel(msg.fields.consumerTag).catch(() => {});
      }
    },
    { noAck: false },
  );

  await new Promise((resolve) => setTimeout(resolve, 1500));
  console.log(`moved=${moved}`);
} finally {
  await channel.close().catch(() => {});
  await connection.close().catch(() => {});
  await sdk.shutdown().catch(() => {});
}
