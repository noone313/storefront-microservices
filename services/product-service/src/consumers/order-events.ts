import amqp from "amqplib";
import { config } from "../config";
import { logger } from "../logger";
import { applyOrderCreated } from "../services/product.service";

interface OrderCreatedEvent {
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

export async function startOrderCreatedConsumer() {
  if (!config.RABBITMQ_URL) {
    logger.warn("RABBITMQ_URL is not set; order consumer disabled");
    return;
  }

  const connection = await connectWithRetry();
  connection.on("error", (err) => logger.error({ err }, "RabbitMQ connection error"));

  const channel = await connection.createChannel();
  const queue = "product-service.order-created";
  await channel.assertExchange("ecommerce", "topic", { durable: true });
  await channel.assertQueue(queue, { durable: true });
  await channel.bindQueue(queue, "ecommerce", "order.created");
  await channel.prefetch(10);

  await channel.consume(queue, async (msg) => {
    if (!msg) return;
    try {
      const event = JSON.parse(msg.content.toString()) as OrderCreatedEvent;
      const skipped = await applyOrderCreated(event.items ?? []);
      if (skipped.length > 0) {
        logger.warn({ orderId: event.orderId, skipped }, "insufficient stock for some items");
      }
      channel.ack(msg);
    } catch (err) {
      // رسالة تالفة: نتخلص منها بدل إعادة المحاولة إلى ما لا نهاية
      logger.error({ err }, "failed to process order.created");
      channel.nack(msg, false, false);
    }
  });

  logger.info({ queue }, "order.created consumer started");
}
