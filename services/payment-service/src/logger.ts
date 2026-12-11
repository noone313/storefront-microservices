import pino from "pino";
import { trace } from "@opentelemetry/api";
import { config } from "./config";

// معرّفات التتبع النشط لكل سجل، دون أي معرفات وهمية عند غياب التتبع
function traceMixin() {
  const span = trace.getActiveSpan();
  if (!span) return {};
  const { traceId, spanId } = span.spanContext();
  return { trace_id: traceId, span_id: spanId };
}

export const logger = pino({ level: config.LOG_LEVEL, mixin: traceMixin });
