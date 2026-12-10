import { app } from "./app";
import { config } from "./config";
import { prisma } from "./db";
import { logger } from "./logger";
import { flushOutbox } from "./events/publisher";

const server = app.listen(config.PORT, () => {
  console.log(`order-service listening on port ${config.PORT}`);
});

// موزّع دوري لأحداث الـ outbox المعلّقة (شبكة أمان إذا فشل النشر الفوري)
const outboxTimer = setInterval(() => {
  flushOutbox().catch((err) => logger.warn({ err }, "outbox flush failed"));
}, 5000);
outboxTimer.unref();

function shutdown(signal: string) {
  console.log(`${signal} received, shutting down gracefully`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
