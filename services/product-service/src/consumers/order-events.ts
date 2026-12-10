import amqp, { Channel, ChannelModel } from "amqplib";
import { config } from "../config";
import { prisma } from "../db";
import { logger } from "../logger";
import { applyOrderCancelled, applyOrderCreated } from "../services/product.service";
import { invalidateProductsCache } from "../cache";
import {
  duplicateEventsIgnoredTotal,
  orderEventsProcessedTotal,
} from "../metrics";

export interface OrderCreatedEvent {
  eventId: string;
  orderId: string;
  items: { productId: string; quantity: number }[];
}

export interface OrderCancelledEvent {
  eventId: string;
  orderId: string;
  items: { productId: string; quantity: number }[];
}

const isDuplicateEvent = (err: unknown) => (err as { code?: string }).code === "P2002";

// تسجيل الحدث وتطبيق أثره في معاملة واحدة: تكرار نفس الحدث لا يضاعف الأثر
export async function handleOrderCreated(event: OrderCreatedEvent) {
  try {
    const skipped = await prisma.$transaction(async (tx) => {
      await tx.processedEvent.create({
        data: { eventId: event.eventId, type: "order.created" },
      });
      return applyOrderCreated(event.items ?? [], tx);
    });
    await invalidateProductsCache();
    orderEventsProcessedTotal.inc({ event: "order.created" });
    if (skipped.length > 0) {
      logger.warn({ orderId: event.orderId, skipped }, "insufficient stock for some items");
    }
  } catch (err) {
    if (isDuplicateEvent(err)) {
      duplicateEventsIgnoredTotal.inc();
      logger.info({ eventId: event.eventId }, "duplicate order.created ignored");
      return;
    }
    throw err;
  }
}

export async function handleOrderCancelled(event: OrderCancelledEvent) {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.processedEvent.create({
        data: { eventId: event.eventId, type: "order.cancelled" },
      });
      await applyOrderCancelled(event.items ?? [], tx);
    });
    await invalidateProductsCache();
    orderEventsProcessedTotal.inc({ event: "order.cancelled" });
  } catch (err) {
    if (isDuplicateEvent(err)) {
      duplicateEventsIgnoredTotal.inc();
      logger.info({ eventId: event.eventId }, "duplicate order.cancelled ignored");
      return;
    }
    throw err;
  }
}

export interface OrderConsumersOptions {
  url?: string;
  exchange?: string;
  createdQueue?: string;
  cancelledQueue?: string;
  retryDelayMs?: number;
  onConnection?: (connection: ChannelModel) => void;
  onReady?: () => void;
  signal?: AbortSignal;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function consume(
  channel: Channel,
  exchange: string,
  queue: string,
  bindingKey: string,
  handler: (data: unknown) => Promise<void>,
) {
  await channel.assertQueue(queue, { durable: true });
  await channel.bindQueue(queue, exchange, bindingKey);

  await channel.consume(queue, async (msg) => {
    if (!msg) return;
    try {
      await handler(JSON.parse(msg.content.toString()));
      channel.ack(msg);
    } catch (err) {
      // رسالة تالفة: نتخلص منها بدل إعادة المحاولة إلى ما لا نهاية
      logger.error({ err, queue }, "failed to process message");
      channel.nack(msg, false, false);
    }
  });

  logger.info({ queue, bindingKey }, "consumer started");
}

// جلسة استهلاك واحدة تنتهي بإغلاق الاتصال (انقطاع الوسيط أو إيقافه)
async function runSession(url: string, options: Required<Pick<OrderConsumersOptions, "exchange" | "createdQueue" | "cancelledQueue">> & OrderConsumersOptions) {
  const connection = await amqp.connect(url, { timeout: 5000 });
  options.onConnection?.(connection);

  try {
    connection.on("error", (err) => logger.error({ err }, "RabbitMQ connection error"));

    const channel = await connection.createChannel();
    channel.on("error", (err) => logger.error({ err }, "RabbitMQ channel error"));

    await channel.assertExchange(options.exchange, "topic", { durable: true });
    await channel.prefetch(10);

    await consume(channel, options.exchange, options.createdQueue, "order.created", async (data) => {
      await handleOrderCreated(data as OrderCreatedEvent);
    });
    await consume(channel, options.exchange, options.cancelledQueue, "order.cancelled", async (data) => {
      await handleOrderCancelled(data as OrderCancelledEvent);
    });

    options.onReady?.();
    await new Promise<void>((resolve) => connection.once("close", () => resolve()));
  } finally {
    await connection.close().catch(() => {});
  }
}

// يعيد الاتصال وبناء الطوابير تلقائيًا بعد أي انقطاع، دون حاجة لإعادة تشغيل الخدمة
export async function startOrderConsumers(options: OrderConsumersOptions = {}) {
  const url = options.url ?? config.RABBITMQ_URL;
  if (!url) {
    logger.warn("RABBITMQ_URL is not set; order consumers disabled");
    return;
  }

  const sessionOptions = {
    ...options,
    url,
    exchange: options.exchange ?? "ecommerce",
    createdQueue: options.createdQueue ?? "product-service.order-created",
    cancelledQueue: options.cancelledQueue ?? "product-service.order-cancelled",
    retryDelayMs: options.retryDelayMs ?? 5000,
  };

  while (!options.signal?.aborted) {
    try {
      await runSession(url, sessionOptions);
      logger.warn("RabbitMQ consumer connection closed; reconnecting");
    } catch (err) {
      if (options.signal?.aborted) return;
      logger.warn(
        { err },
        `RabbitMQ consumer session failed; retrying in ${sessionOptions.retryDelayMs}ms`,
      );
    }

    if (options.signal?.aborted) return;
    await sleep(sessionOptions.retryDelayMs);
  }
}
