import { NodeSDK } from "@opentelemetry/sdk-node";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { getNodeAutoInstrumentations } from "@opentelemetry/auto-instrumentations-node";

// التتبع يُهيأ قبل تحميل express والبقية، وإلا لا تُحقن المكتبات
process.env.OTEL_SERVICE_NAME ??= "product-service";

export const sdk = new NodeSDK({
  traceExporter: new OTLPTraceExporter(),
  instrumentations: [
    getNodeAutoInstrumentations({
      "@opentelemetry/instrumentation-fs": { enabled: false },
      // التتبع اليدوي للرسائل يقرر بين الأبوة وLink للإعادة والعزل
      "@opentelemetry/instrumentation-amqplib": { enabled: false },
    }),
  ],
});

sdk.start();
