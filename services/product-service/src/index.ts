import "./tracing";
import { app } from "./app";
import { config } from "./config";
import { prisma } from "./db";
import { logger } from "./logger";
import { startOrderConsumers } from "./consumers/order-events";
import { confirmSettledReservations } from "./services/product.service";

const server = app.listen(config.PORT, () => {
  console.log(`product-service listening on port ${config.PORT}`);
});

startOrderConsumers().catch((err) =>
  logger.error({ err }, "Failed to start order consumers"),
);

// تسوية دورية للحجوزات التي سُجّل لها دفع لكنها بقيت RESERVED بسبب سباق قراءة
async function runReservationSweep() {
  try {
    const confirmed = await confirmSettledReservations();
    if (confirmed > 0) logger.info({ confirmed }, "stale reservations confirmed");
  } catch (err) {
    logger.error({ err }, "reservation settlement sweep failed");
  }
}

void runReservationSweep();
const reservationTimer = setInterval(runReservationSweep, 30_000);
reservationTimer.unref();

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
