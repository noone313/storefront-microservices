import "./tracing";
import { app } from "./app";
import { config } from "./config";
import { prisma } from "./db";
import { logger } from "./logger";
import { startOrderConsumers } from "./consumers/order-events";

const server = app.listen(config.PORT, () => {
  console.log(`product-service listening on port ${config.PORT}`);
});

startOrderConsumers().catch((err) =>
  logger.error({ err }, "Failed to start order consumers"),
);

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
