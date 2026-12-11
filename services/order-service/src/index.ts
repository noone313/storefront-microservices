import { app } from "./app";
import { config } from "./config";
import { prisma } from "./db";
import { logger } from "./logger";
import { flushOutbox } from "./events/publisher";
import { cancelExpiredOrders, EXPIRY_INTERVAL_MS } from "./services/order.service";

const server = app.listen(config.PORT, () => {
  console.log(`order-service listening on port ${config.PORT}`);
});

// موزّع دوري لأحداث الـ outbox المعلّقة (شبكة أمان إذا فشل النشر الفوري)
const outboxTimer = setInterval(() => {
  flushOutbox().catch((err) => logger.warn({ err }, "outbox flush failed"));
}, 5000);
outboxTimer.unref();

// إلغاء الطلبات غير المدفوعة بعد المهلة: يُحرَّر الحجز عبر order.cancelled
async function runExpirySweep() {
  try {
    const cancelled = await cancelExpiredOrders();
    if (cancelled.length > 0) {
      logger.info({ count: cancelled.length }, "expired pending orders cancelled");
      await flushOutbox().catch((err) => logger.warn({ err }, "outbox flush failed"));
    }
  } catch (err) {
    logger.error({ err }, "expiry sweep failed");
  }
}

void runExpirySweep();
const expiryTimer = setInterval(runExpirySweep, EXPIRY_INTERVAL_MS);
expiryTimer.unref();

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
