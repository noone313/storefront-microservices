import amqp, { ConfirmChannel } from "amqplib";
import { config } from "../config";
import { logger } from "../logger";

export interface OrderCreatedEvent {
  event: "order.created";
  orderId: string;
  userId: string;
  totalCents: number;
  items: { productId: string; quantity: number; unitPriceCents: number }[];
  occurredAt: string;
}

export interface OrderCancelledEvent {
  event: "order.cancelled";
  orderId: string;
  userId: string;
  items: { productId: string; quantity: number }[];
  occurredAt: string;
}

let channelPromise: Promise<ConfirmChannel> | undefined;

function getChannel(): Promise<ConfirmChannel> {
  channelPromise ??= amqp
    .connect(config.RABBITMQ_URL, { timeout: 5000 })
    .then(async (connection) => {
      connection.on("error", (err) => logger.error({ err }, "RabbitMQ connection error"));
      connection.on("close", () => {
        channelPromise = undefined;
      });
      const channel = await connection.createConfirmChannel();
      channel.on("close", () => {
        channelPromise = undefined;
      });
      await channel.assertExchange("ecommerce", "topic", { durable: true });
      return channel;
    })
    .catch((err) => {
      channelPromise = undefined;
      throw err;
    });
  return channelPromise;
}

async function publish(routingKey: string, event: object) {
  const channel = await getChannel();
  channel.publish("ecommerce", routingKey, Buffer.from(JSON.stringify(event)), {
    persistent: true,
    contentType: "application/json",
  });
  await channel.waitForConfirms();
}

export function publishOrderCreated(event: OrderCreatedEvent) {
  return publish("order.created", event);
}

export function publishOrderCancelled(event: OrderCancelledEvent) {
  return publish("order.cancelled", event);
}
