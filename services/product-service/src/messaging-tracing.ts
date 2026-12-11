import {
  context,
  trace,
  SpanKind,
  SpanStatusCode,
  ROOT_CONTEXT,
  type Link,
  type Span,
  type SpanContext,
} from "@opentelemetry/api";

const tracer = trace.getTracer("product-service-messaging");

const TRACEPARENT_RE = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/;
const ZERO_TRACE = "0".repeat(32);
const ZERO_SPAN = "0".repeat(16);

// تحليل صارم لـ W3C traceparent دون الحاجة إلى SDK في الاختبارات
export function parseTraceparent(value: unknown): SpanContext | undefined {
  if (typeof value !== "string") return undefined;
  const match = TRACEPARENT_RE.exec(value.trim());
  if (!match) return undefined;
  const [, traceId, spanId, flags] = match;
  if (traceId === ZERO_TRACE || spanId === ZERO_SPAN) return undefined;
  return { traceId, spanId, traceFlags: Number.parseInt(flags, 16), isRemote: true };
}

export type DeliveryKind = "normal" | "retry" | "replay";

export interface DeliveryPlan {
  kind: DeliveryKind;
  parent?: SpanContext;
  link?: SpanContext;
  attempt: number;
}

// العادي يرث سياق الناشر؛ الإعادة والعزل يبدآن تتبعًا جديدًا مع Link للأصل
export function deliveryPlan(headers: Record<string, unknown>): DeliveryPlan {
  const attempt = Number(headers["x-retries"] ?? 0) || 0;
  const replayed = headers["x-replayed"] === "true";
  const current = parseTraceparent(headers.traceparent);
  const origin = parseTraceparent(headers["x-origin-traceparent"]);

  if (replayed) return { kind: "replay", parent: current, link: origin, attempt };
  if (attempt > 0) return { kind: "retry", parent: undefined, link: origin ?? current, attempt };
  return { kind: "normal", parent: current, attempt };
}

// رسائل تالفة قد تحمل محتواها داخل نص خطأ JSON: نسمّيها فقط دون أي اقتطاع
export function safeErrorLabel(err: unknown): string {
  if (err instanceof SyntaxError) return "invalid-json";
  const name = (err as Error)?.name ?? "Error";
  const code = (err as { code?: string }).code;
  return code ? `${name}:${code}` : name;
}

export function stripTracingHeaders(headers: Record<string, unknown> | undefined) {
  const copy: Record<string, unknown> = { ...(headers ?? {}) };
  delete copy.traceparent;
  delete copy.tracestate;
  delete copy["x-origin-traceparent"];
  delete copy["x-replayed"];
  return copy;
}

export function currentTraceparent(): string | undefined {
  const active = trace.getSpanContext(context.active());
  if (!active) return undefined;
  return `00-${active.traceId}-${active.spanId}-${active.traceFlags.toString(16).padStart(2, "0")}`;
}

export async function traceConsume<T>(
  name: string,
  headers: Record<string, unknown>,
  attributes: Record<string, string | number>,
  fn: (span: Span) => Promise<T>,
): Promise<T> {
  const plan = deliveryPlan(headers);
  const links: Link[] = plan.link ? [{ context: plan.link }] : [];
  const parentContext = plan.parent ? trace.setSpanContext(ROOT_CONTEXT, plan.parent) : ROOT_CONTEXT;

  const span = tracer.startSpan(
    name,
    {
      kind: SpanKind.CONSUMER,
      links,
      attributes: {
        "messaging.system": "rabbitmq",
        "messaging.operation.type": "process",
        "messaging.delivery.kind": plan.kind,
        "messaging.attempt": plan.attempt,
        ...attributes,
      },
    },
    parentContext,
  );

  try {
    return await context.with(trace.setSpan(parentContext, span), () => fn(span));
  } catch (err) {
    // لا نسجل نص خطأ JSON لأنه يحتوي محتوى الرسالة
    if (!(err instanceof SyntaxError)) span.recordException(err as Error);
    span.setStatus({ code: SpanStatusCode.ERROR });
    throw err;
  } finally {
    span.end();
  }
}

export function producerSpan(name: string, attributes: Record<string, string | number>): Span {
  return tracer.startSpan(name, {
    kind: SpanKind.PRODUCER,
    attributes: { "messaging.system": "rabbitmq", ...attributes },
  });
}
