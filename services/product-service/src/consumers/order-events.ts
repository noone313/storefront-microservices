import amqp, { Channel } from "amqplib";
import { config } from "../config";
import { logger } from "../logger";
import { applyOrderCancelled, applyOrderCreated } from "../services/product.service";

interface OrderCreatedEvent {
  orderId: string;
  items: { productId: string; quantity: number }[];
}

interface OrderCancelledEvent {
  orderId: string;
  items: { productId: string; quantity: number }[];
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
    const event = data as OrderCreatedEvent;
    const skipped = await applyOrderCreated(event.items ?? []);
    if (skipped.length > 0) {
      logger.warn({ orderId: event.orderId, skipped }, "insufficient stock for some items");
    }
  });

  await consume(channel, "product-service.order-cancelled", "order.cancelled", async (data) => {
    const event = data as OrderCancelledEvent;
    await applyOrderCancelled(event.items ?? []);
  });
}
