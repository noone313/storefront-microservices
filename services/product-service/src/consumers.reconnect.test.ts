import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import amqp, { ChannelModel } from "amqplib";
import { config } from "./config";
import { prisma } from "./db";
import { startOrderConsumers } from "./consumers/order-events";

const url = process.env.TEST_RABBITMQ_URL;
const skip = url ? false : "TEST_RABBITMQ_URL is not set";

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

async function waitForStock(productId: string, expected: number, timeoutMs = 8000) {
  const started = Date.now();
  for (;;) {
    const row = await prisma.product.findUnique({ where: { id: productId } });
    if (row?.stock === expected) return;
    if (Date.now() - started > timeoutMs) {
      throw new Error(`stock did not reach ${expected}; current ${row?.stock}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

describe("consumer reconnection", () => {
  const suffix = randomUUID().slice(0, 8);
  const exchange = `ecommerce.test.${suffix}`;
  const createdQueue = `test.created.${suffix}`;
  const cancelledQueue = `test.cancelled.${suffix}`;
  const paidQueue = `test.paid.${suffix}`;

  const publishOrderCreated = async (event: object) => {
    const conn = await amqp.connect(url!);
    const ch = await conn.createChannel();
    await ch.assertExchange(exchange, "topic", { durable: true });
    ch.publish(exchange, "order.created", Buffer.from(JSON.stringify(event)), {
      persistent: true,
      contentType: "application/json",
    });
    await ch.close();
    await conn.close();
  };

  before(() => {
    assert.ok(
      config.DATABASE_URL.includes("_test"),
      "Refusing to run against a non-test database",
    );
  });

  beforeEach(async () => {
    await prisma.stockReservation.deleteMany();
    await prisma.processedEvent.deleteMany();
    await prisma.product.deleteMany();
  });

  after(async () => {
    await prisma.$disconnect();
  });

  it(
    "reconnects and keeps consuming after the broker connection drops",
    { skip },
    async () => {
      const product = await prisma.product.create({
        data: { name: "Reconnect", priceCents: 1000, stock: 10 },
      });

      const controller = new AbortController();
      const connections: ChannelModel[] = [];
      let firstConnection!: ChannelModel;
      let resolveFirstReady!: () => void;
      let resolveSecondConnection!: () => void;
      let resolveSecondReady!: () => void;
      let readyCount = 0;

      const firstReady = new Promise<void>((resolve) => (resolveFirstReady = resolve));
      const secondConnection = new Promise<void>((resolve) => (resolveSecondConnection = resolve));
      const secondReady = new Promise<void>((resolve) => (resolveSecondReady = resolve));

      const consumers = startOrderConsumers({
        url: url!,
        exchange,
        createdQueue,
        cancelledQueue,
        paidQueue,
        retryDelayMs: 200,
        signal: controller.signal,
        onConnection: (connection) => {
          connections.push(connection);
          if (connections.length === 1) firstConnection = connection;
          if (connections.length === 2) resolveSecondConnection();
        },
        onReady: () => {
          readyCount += 1;
          if (readyCount === 1) resolveFirstReady();
          if (readyCount === 2) resolveSecondReady();
        },
      });

      try {
        await withTimeout(firstReady, 8000, "first consumer session");

        await publishOrderCreated({
          eventId: randomUUID(),
          orderId: randomUUID(),
          items: [{ productId: product.id, quantity: 2 }],
        });
        await waitForStock(product.id, 8);

        // محاكاة انقطاع الاتصال بالوسيط
        await firstConnection.close();

        await withTimeout(secondConnection, 8000, "second connection");
        await withTimeout(secondReady, 8000, "second consumer session");

        await publishOrderCreated({
          eventId: randomUUID(),
          orderId: randomUUID(),
          items: [{ productId: product.id, quantity: 2 }],
        });
        await waitForStock(product.id, 6);
      } finally {
        controller.abort();
        await connections[connections.length - 1]?.close().catch(() => {});
        await consumers.catch(() => {});

        const cleanup = await amqp.connect(url!).catch(() => undefined);
        if (cleanup) {
          const ch = await cleanup.createChannel();
          for (const queue of [createdQueue, cancelledQueue, paidQueue]) {
            await ch.deleteQueue(`${queue}.retry`).catch(() => {});
            await ch.deleteQueue(`${queue}.dlq`).catch(() => {});
            await ch.deleteQueue(queue).catch(() => {});
          }
          await ch.deleteExchange(`${exchange}.retry`).catch(() => {});
          await ch.deleteExchange(exchange).catch(() => {});
          await ch.close();
          await cleanup.close();
        }
      }
    },
  );
});
