import amqp, { ConfirmChannel } from "amqplib";
import { config } from "../config";
import { prisma } from "../db";
import { publishWithProducerSpan } from "../messaging-tracing";
import {
  outboxEventsPublishedTotal,
  outboxPendingEvents,
  outboxPublishFailuresTotal,
} from "../metrics";

export interface OrderCreatedEvent {
  eventId: string;
  event: "order.created";
  orderId: string;
  userId: string;
  status: "PENDING" | "PAID" | "CANCELLED";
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

export interface OrderPaidEvent {
  eventId: string;
  event: "order.paid";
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
  // traceparent يُحقن في رؤوس الرسالة ليورثه مستهلك الخدمة التالية
  await publishWithProducerSpan(
    `publish ${routingKey}`,
    {
      "messaging.destination.name": "ecommerce",
      "messaging.rabbitmq.routing_key": routingKey,
    },
    async (headers) => {
      channel.publish("ecommerce", routingKey, Buffer.from(JSON.stringify(payload)), {
        persistent: true,
        contentType: "application/json",
        headers,
      });
      await channel.waitForConfirms();
    },
  );
}

// الإطلاق الفوري بعد الطلب قد يتزامن مع الموزّع الدوري: النداءات المتزامنة تتشارك نفس العملية
let inFlight: Promise<void> | undefined;

// ينشر أحداث الـ outbox غير المنشورة. عند فشل الاتصال يتوقف ويترك الباقي للمحاولة القادمة
export function flushOutbox(): Promise<void> {
  if (!inFlight) {
    inFlight = flushOnce().finally(() => {
      inFlight = undefined;
    });
  }
  return inFlight;
}

async function flushOnce() {
  const pending = () => prisma.outboxEvent.count({ where: { publishedAt: null } });
  const rows = await prisma.outboxEvent.findMany({
    where: { publishedAt: null },
    orderBy: { createdAt: "asc" },
    take: 20,
  });
  outboxPendingEvents.set(await pending());

  for (const row of rows) {
    try {
      await publish(row.type, row.payload);
    } catch (err) {
      outboxPublishFailuresTotal.inc();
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
    outboxEventsPublishedTotal.inc();
  }

  outboxPendingEvents.set(await pending());
}
