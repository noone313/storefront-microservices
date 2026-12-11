import { createClient, type RedisClientType } from "redis";
import { config } from "./config";
import { logger } from "./logger";
import {
  cacheHitsTotal,
  cacheMissesTotal,
  redisCommandDuration,
  redisErrorsTotal,
} from "./metrics";

const commandStart = () => process.hrtime.bigint();

async function timed<T>(command: string, start: bigint, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    redisErrorsTotal.inc({ command });
    throw err;
  } finally {
    redisCommandDuration.observe(
      { command },
      Number(process.hrtime.bigint() - start) / 1e9,
    );
  }
}

let client: RedisClientType | undefined;
let connecting: Promise<void> | undefined;

// الكاش اختياري: إن غاب العنوان أو تعطل ريديس تعمل الخدمة بلا كاش
async function getClient(): Promise<RedisClientType | undefined> {
  if (!config.REDIS_URL) return undefined;

  if (!client) {
    client = createClient({
      url: config.REDIS_URL,
      socket: { reconnectStrategy: (retries) => Math.min(retries * 200, 5000) },
    });
    client.on("error", (err) => logger.warn({ err }, "redis error"));
  }

  if (client.isOpen) return client.isReady ? client : undefined;

  connecting ??= client
    .connect()
    .then(() => undefined)
    .finally(() => {
      connecting = undefined;
    });
  try {
    await connecting;
  } catch (err) {
    logger.warn({ err }, "redis connect failed; serving without cache");
    return undefined;
  }
  return client.isReady ? client : undefined;
}

export async function cacheGetJson<T>(key: string): Promise<T | undefined> {
  try {
    const c = await getClient();
    if (!c) return undefined;
    const raw = await timed("get", commandStart(), () => c.get(key));
    if (raw) {
      cacheHitsTotal.inc();
      return JSON.parse(raw) as T;
    }
    cacheMissesTotal.inc();
    return undefined;
  } catch (err) {
    logger.warn({ err, key }, "cache read failed");
    return undefined;
  }
}

export async function cacheSetJson(key: string, value: unknown, ttlSeconds: number) {
  try {
    const c = await getClient();
    if (!c) return;
    await timed("set", commandStart(), () =>
      c.set(key, JSON.stringify(value), { EX: ttlSeconds }),
    );
  } catch (err) {
    logger.warn({ err, key }, "cache write failed");
  }
}

// رقم إصدار القوائم: أي إبطال يرفعه فتُهمل المفاتيح القديمة وتنتهي تلقائيًا
export async function productsListVersion(): Promise<number> {
  try {
    const c = await getClient();
    if (!c) return 0;
    const value = await timed("get", commandStart(), () => c.get("products:version"));
    return Number(value ?? 0) || 0;
  } catch {
    return 0;
  }
}

export async function invalidateProductsCache() {
  try {
    const c = await getClient();
    if (!c) return;
    await timed("incr", commandStart(), () => c.incr("products:version"));
  } catch (err) {
    logger.warn({ err }, "cache invalidation failed");
  }
}
