import amqp, { ConfirmChannel } from "amqplib";
import { config } from "../config";
import { prisma } from "../db";

export interface OrderCreatedEvent {
  eventId: string;
  event: "order.created";
  orderId: string;
  userId: string;
  totalCents: number;
  items: { productId: string; quantity: number; unitPriceCents: number }[];
  occurredAt: string;
}

export interface OrderCancelledEvent {
  eventId: string;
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

async function publish(routingKey: string, payload: unknown) {
  const channel = await getChannel();
  channel.publish("ecommerce", routingKey, Buffer.from(JSON.stringify(payload)), {
    persistent: true,
    contentType: "application/json",
  });
  await channel.waitForConfirms();
}

// ينشر أحداث الـ outbox غير المنشورة. عند فشل الاتصال يتوقف ويترك الباقي للمحاولة القادمة
export async function flushOutbox() {
  const rows = await prisma.outboxEvent.findMany({
    where: { publishedAt: null },
    orderBy: { createdAt: "asc" },
    take: 20,
  });

  for (const row of rows) {
    try {
      await publish(row.type, row.payload);
    } catch (err) {
      await prisma.outboxEvent.update({
        where: { id: row.id },
        data: { attempts: { increment: 1 } },
      });
      throw err;
    }
    await prisma.outboxEvent.update({
      where: { id: row.id },
      data: { publishedAt: new Date() },
    });
  }
}
