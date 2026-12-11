import "./tracing";
import { app, logger } from "./app";
import { config } from "./config";
import { prisma } from "./db";
import { cleanupRefreshTokens } from "./services/refresh-token.service";

const server = app.listen(config.PORT, () => {
  console.log(`auth-service listening on port ${config.PORT}`);
});

function runRefreshTokenCleanup() {
  cleanupRefreshTokens()
    .then((count) => {
      if (count > 0) logger.info({ count }, "expired refresh tokens removed");
    })
    .catch((err) => logger.error({ err }, "refresh token cleanup failed"));
}

runRefreshTokenCleanup();
const refreshCleanupTimer = setInterval(runRefreshTokenCleanup, 24 * 60 * 60 * 1000);
refreshCleanupTimer.unref();

function shutdown(signal: string) {
  console.log(`${signal} received, shutting down gracefully`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  // لو بقيت اتصالات معلّقة، نجبر الإغلاق بعد 10 ثواني
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));