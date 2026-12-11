import { NodeSDK } from "@opentelemetry/sdk-node";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { getNodeAutoInstrumentations } from "@opentelemetry/auto-instrumentations-node";

// التتبع يُهيأ قبل تحميل express والبقية، وإلا لا تُحقن المكتبات
process.env.OTEL_SERVICE_NAME ??= "order-service";

export const sdk = new NodeSDK({
  traceExporter: new OTLPTraceExporter(),
  instrumentations: [
    getNodeAutoInstrumentations({
      "@opentelemetry/instrumentation-fs": { enabled: false },
      // النشر يُتبع يدويًا لضمان حقن traceparent في رؤوس الرسالة
      "@opentelemetry/instrumentation-amqplib": { enabled: false },
    }),
  ],
});

sdk.start();
