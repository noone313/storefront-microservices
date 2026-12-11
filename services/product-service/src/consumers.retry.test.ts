import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import amqp, { Channel, ChannelModel } from "amqplib";
import { prisma } from "./db";
import { startOrderConsumers } from "./consumers/order-events";

const url = process.env.TEST_RABBITMQ_URL;
const skip = url ? false : "TEST_RABBITMQ_URL is not set";

type DlqMessage = { headers: Record<string, unknown>; body: string };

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

function waitForMessage(messages: DlqMessage[], timeoutMs = 8000): Promise<DlqMessage> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      if (messages.length > 0) {
        clearInterval(timer);
        resolve(messages.shift()!);
        return;
      }
      if (Date.now() - started > timeoutMs) {
        clearInterval(timer);
        reject(new Error("DLQ message did not arrive"));
      }
    }, 50);
  });
}

describe("consumer retry and dead-letter", () => {
  const suffix = randomUUID().slice(0, 8);
  const exchange = `ecommerce.retry.test.${suffix}`;
  const createdQueue = `test.retry.created.${suffix}`;
  const cancelledQueue = `test.retry.cancelled.${suffix}`;
  const paidQueue = `test.retry.paid.${suffix}`;

  before(() => {
    assert.ok(
      process.env.DATABASE_URL?.includes("_test"),
      "Refusing to run against a non-test database",
    );
  });

  after(async () => {
    await prisma.$disconnect();
  });

  it(
    "retries a failing message a bounded number of times, then dead-letters it",
    { skip },
    async () => {
      const controller = new AbortController();
      const messages: DlqMessage[] = [];
      const connections: ChannelModel[] = [];
      let ready!: () => void;
      const readyPromise = new Promise<void>((resolve) => (ready = resolve));

      const consumers = startOrderConsumers({
        url: url!,
        exchange,
        createdQueue,
        cancelledQueue,
        paidQueue,
        retryDelayMs: 200,
        retryTtlMs: 100,
        maxRetries: 2,
        signal: controller.signal,
        onConnection: (connection) => connections.push(connection),
        onReady: ready,
      });

      const dlqConn = await amqp.connect(url!);
      const dlqChannel: Channel = await dlqConn.createChannel();
      const dlq = `${createdQueue}.dlq`;
      await dlqChannel.assertQueue(dlq, { durable: true });
      await dlqChannel.consume(dlq, (msg) => {
        if (!msg) return;
        messages.push({
          headers: (msg.properties.headers ?? {}) as Record<string, unknown>,
          body: msg.content.toString(),
        });
        dlqChannel.ack(msg);
      });

      const publish = async (body: Buffer) => {
        const conn = await amqp.connect(url!);
        const ch = await conn.createChannel();
        ch.sendToQueue(createdQueue, body, { persistent: true, contentType: "application/json" });
        await ch.close();
        await conn.close();
      };

      try {
        await withTimeout(readyPromise, 8000, "consumer session");

        // رسالة تالفة: عزل مباشر دون إعادة
        await publish(Buffer.from("not-json"));
        const invalid = await waitForMessage(messages);
        assert.equal(invalid.body, "not-json");
        assert.equal(invalid.headers["x-original-queue"], createdQueue);
        assert.ok(invalid.headers["x-error"]);

        // حدث صالح البنية لكنه يفشل دائمًا: إعادتان ثم عزل
        await publish(Buffer.from(JSON.stringify({ orderId: randomUUID() })));
        const poisoned = await waitForMessage(messages);
        assert.equal(Number(poisoned.headers["x-retries"]), 2);
        assert.ok(poisoned.headers["x-error"]);
      } finally {
        controller.abort();
        await connections[connections.length - 1]?.close().catch(() => {});
        await consumers.catch(() => {});
        await dlqChannel.close().catch(() => {});
        await dlqConn.close().catch(() => {});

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
