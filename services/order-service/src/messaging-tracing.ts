import { context, trace, propagation, SpanKind, SpanStatusCode } from "@opentelemetry/api";

const tracer = trace.getTracer("order-service-messaging");

// كل نشر يحمل span منتجًا ويحقن traceparent في رؤوس الرسالة ليورثه المستهلك
export async function publishWithProducerSpan<T>(
  name: string,
  attributes: Record<string, string | number>,
  fn: (headers: Record<string, string>) => Promise<T>,
): Promise<T> {
  const span = tracer.startSpan(name, {
    kind: SpanKind.PRODUCER,
    attributes: { "messaging.system": "rabbitmq", ...attributes },
  });
  const spanContext = trace.setSpan(context.active(), span);
  const headers: Record<string, string> = {};
  propagation.inject(spanContext, headers);

  try {
    return await context.with(spanContext, () => fn(headers));
  } catch (err) {
    span.recordException(err as Error);
    span.setStatus({ code: SpanStatusCode.ERROR });
    throw err;
  } finally {
    span.end();
  }
}
