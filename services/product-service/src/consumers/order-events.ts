import amqp, { Channel } from "amqplib";
import { config } from "../config";
import { prisma } from "../db";
import { logger } from "../logger";
import { applyOrderCancelled, applyOrderCreated } from "../services/product.service";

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
    if (skipped.length > 0) {
      logger.warn({ orderId: event.orderId, skipped }, "insufficient stock for some items");
    }
  } catch (err) {
    if (isDuplicateEvent(err)) {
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
  } catch (err) {
    if (isDuplicateEvent(err)) {
      logger.info({ eventId: event.eventId }, "duplicate order.cancelled ignored");
      return;
    }
    throw err;
  }
}

async function connectWithRetry() {
  for (;;) {
    try {
      return await amqp.connect(config.RABBITMQ_URL!, { timeout: 5000 });
    } catch (err) {
      logger.warn({ err }, "RabbitMQ not reachable; retrying in 5s");
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
}

async function consume(
  channel: Channel,
  queue: string,
  bindingKey: string,
  handler: (data: unknown) => Promise<void>,
) {
  await channel.assertQueue(queue, { durable: true });
  await channel.bindQueue(queue, "ecommerce", bindingKey);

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

export async function startOrderConsumers() {
  if (!config.RABBITMQ_URL) {
    logger.warn("RABBITMQ_URL is not set; order consumers disabled");
    return;
  }

  const connection = await connectWithRetry();
  connection.on("error", (err) => logger.error({ err }, "RabbitMQ connection error"));

  const channel = await connection.createChannel();
  await channel.assertExchange("ecommerce", "topic", { durable: true });
  await channel.prefetch(10);

  await consume(channel, "product-service.order-created", "order.created", async (data) => {
    await handleOrderCreated(data as OrderCreatedEvent);
  });

  await consume(channel, "product-service.order-cancelled", "order.cancelled", async (data) => {
    await handleOrderCancelled(data as OrderCancelledEvent);
  });
}
