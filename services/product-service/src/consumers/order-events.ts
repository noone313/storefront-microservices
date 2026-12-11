import amqp, { Channel, ChannelModel } from "amqplib";
import { config } from "../config";
import { prisma } from "../db";
import { logger } from "../logger";
import {
  confirmOrReserveForOrder,
  releaseForOrder,
  reserveForOrder,
} from "../services/product.service";
import { invalidateProductsCache } from "../cache";
import {
  currentTraceparent,
  producerSpan,
  safeErrorLabel,
  stripTracingHeaders,
  traceConsume,
} from "../messaging-tracing";
import {
  consumerFailuresTotal,
  deadLetteredTotal,
  duplicateEventsIgnoredTotal,
  orderEventsProcessedTotal,
  queueDepth,
  retryScheduledTotal,
} from "../metrics";

export interface OrderCreatedEvent {
  eventId: string;
  orderId: string;
  status?: "PENDING" | "PAID";
  items: { productId: string; quantity: number }[];
}

export interface OrderCancelledEvent {
  eventId: string;
  orderId: string;
  items: { productId: string; quantity: number }[];
}

export interface OrderPaidEvent {
  eventId: string;
  orderId: string;
  items?: { productId: string; quantity: number }[];
}

const isDuplicateEvent = (err: unknown) => (err as { code?: string }).code === "P2002";

// أخطاء دائمة معروفة لا يفيد إعادتها؛ غيرها (انقطاع قاعدة/شبكة) قابل للمحاولة
const isRetryable = (err: unknown) => (err as { code?: string }).code !== "P2025";

// تسجيل الحدث وتطبيق أثره في معاملة واحدة: تكرار نفس الحدث لا يضاعف الأثر
export async function handleOrderCreated(event: OrderCreatedEvent) {
  try {
    const skipped = await prisma.$transaction(async (tx) => {
      await tx.processedEvent.create({
        data: { eventId: event.eventId, orderId: event.orderId, type: "order.created" },
      });

      // وصل الإلغاء أو الدفع قبل الإنشاء: لا حجز جديد
      const cancelled = await tx.processedEvent.findFirst({
        where: { orderId: event.orderId, type: "order.cancelled" },
      });
      if (cancelled) return [];

      const paid = await tx.processedEvent.findFirst({
        where: { orderId: event.orderId, type: "order.paid" },
      });
      return reserveForOrder(
        event.orderId,
        event.items ?? [],
        event.status === "PAID" || paid ? "CONFIRMED" : "RESERVED",
        tx,
      );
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
        data: { eventId: event.eventId, orderId: event.orderId, type: "order.cancelled" },
      });
      await releaseForOrder(event.orderId, tx);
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

// الدفع اللاحق يؤكد الحجز، وإن سبق حدث الإنشاء يحجز ويؤكد بنفسه
export async function handleOrderPaid(event: OrderPaidEvent) {
  try {
    const skipped = await prisma.$transaction(async (tx) => {
      await tx.processedEvent.create({
        data: { eventId: event.eventId, orderId: event.orderId, type: "order.paid" },
      });

      const cancelled = await tx.processedEvent.findFirst({
        where: { orderId: event.orderId, type: "order.cancelled" },
      });
      if (cancelled) return [];

      return confirmOrReserveForOrder(event.orderId, event.items ?? [], tx);
    });
    if (skipped.length > 0) {
      logger.warn({ orderId: event.orderId, skipped }, "insufficient stock while confirming a paid order");
    }
    orderEventsProcessedTotal.inc({ event: "order.paid" });
  } catch (err) {
    if (isDuplicateEvent(err)) {
      duplicateEventsIgnoredTotal.inc();
      logger.info({ eventId: event.eventId }, "duplicate order.paid ignored");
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
  paidQueue?: string;
  retryDelayMs?: number;
  retryTtlMs?: number;
  maxRetries?: number;
  onConnection?: (connection: ChannelModel) => void;
  onReady?: () => void;
  signal?: AbortSignal;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

interface ConsumeTarget {
  queue: string;
  bindingKey: string;
  handler: (data: unknown) => Promise<void>;
}

interface RetryOptions {
  exchange: string;
  retryExchange: string;
  retryTtlMs: number;
  maxRetries: number;
}

// كل طابور معه: طابور إعادة بتأخير (TTL) يعيد للطابور الأصلي، وطابور ميت للمراجعة
async function declareQueues(
  channel: Channel,
  exchange: string,
  target: ConsumeTarget,
  options: RetryOptions,
) {
  await channel.assertQueue(target.queue, { durable: true });
  await channel.bindQueue(target.queue, exchange, target.bindingKey);

  await channel.assertExchange(options.retryExchange, "topic", { durable: true });
  const retryQueue = `${target.queue}.retry`;
  await channel.assertQueue(retryQueue, {
    durable: true,
    arguments: {
      "x-message-ttl": options.retryTtlMs,
      "x-dead-letter-exchange": exchange,
      "x-dead-letter-routing-key": target.bindingKey,
    },
  });
  await channel.bindQueue(retryQueue, options.retryExchange, retryQueue);
}

// إعادة الإرسال: تتبع جديد للمحاولة، مع Link إلى الأصل عبر x-origin-traceparent
function publishRetry(
  channel: Channel,
  options: RetryOptions,
  target: ConsumeTarget,
  msg: amqp.ConsumeMessage,
  nextAttempt: number,
) {
  const previousOrigin = (msg.properties.headers ?? {})["x-origin-traceparent"];
  const headers = stripTracingHeaders(msg.properties.headers as Record<string, unknown>);
  headers["x-origin-traceparent"] =
    typeof previousOrigin === "string" ? previousOrigin : currentTraceparent();
  headers["x-retries"] = nextAttempt;
  retryScheduledTotal.inc({ queue: target.queue });

  const span = producerSpan("schedule retry", {
    "messaging.destination.name": `${target.queue}.retry`,
    "messaging.retry.attempt": nextAttempt,
  });
  try {
    channel.publish(options.retryExchange, `${target.queue}.retry`, msg.content, {
      persistent: true,
      contentType: "application/json",
      headers,
    });
  } finally {
    span.end();
  }
}

// العزل النهائي: يبقى سياق الرسالة الأصلية في الرأس، والخطأ مصنّف دون محتوى
function publishDeadLetter(
  channel: Channel,
  dlq: string,
  queue: string,
  msg: amqp.ConsumeMessage,
  reason: string,
) {
  const previousOrigin = (msg.properties.headers ?? {})["x-origin-traceparent"];
  const headers = stripTracingHeaders(msg.properties.headers as Record<string, unknown>);
  headers["x-origin-traceparent"] =
    typeof previousOrigin === "string" ? previousOrigin : currentTraceparent();
  headers["x-original-queue"] = queue;
  headers["x-error"] = reason;
  deadLetteredTotal.inc({ queue });

  const span = producerSpan("dead-letter", {
    "messaging.destination.name": dlq,
    "messaging.error.type": reason,
  });
  try {
    channel.sendToQueue(dlq, msg.content, {
      persistent: true,
      contentType: msg.properties.contentType,
      headers,
    });
  } finally {
    span.end();
  }
}

function retryCount(msg: amqp.ConsumeMessage): number {
  const value = (msg.properties.headers ?? {})["x-retries"];
  return Number(value ?? 0) || 0;
}

async function consume(
  channel: Channel,
  target: ConsumeTarget,
  options: RetryOptions,
  dlq: string,
) {
  await channel.consume(target.queue, async (msg) => {
    if (!msg) return;
    const headers = (msg.properties.headers ?? {}) as Record<string, unknown>;

    try {
      await traceConsume(
        `${target.queue} process`,
        headers,
        { "messaging.destination.name": target.queue },
        async (span) => {
          let payload: unknown;
          try {
            payload = JSON.parse(msg.content.toString());
          } catch {
            // رسالة تالفة لا تفيد إعادتها: عزل مباشر دون كشف المحتوى
            span.setAttribute("error.type", "invalid-json");
            logger.error(
              { queue: target.queue, error: "invalid-json" },
              "invalid message payload; dead-lettered",
            );
            publishDeadLetter(channel, dlq, target.queue, msg, "invalid-json");
            return;
          }

          const eventId = (payload as { eventId?: unknown }).eventId;
          if (typeof eventId === "string") span.setAttribute("messaging.message.id", eventId);

          try {
            await target.handler(payload);
            logger.info(
              { queue: target.queue, orderId: (payload as { orderId?: unknown }).orderId },
              "order event processed",
            );
          } catch (err) {
            // لا ACK قبل نجاح المعاملة؛ الفشل إما إعادة متأخرة محدودة أو عزل نهائي
            consumerFailuresTotal.inc({ queue: target.queue });
            const attempts = retryCount(msg);
            if (isRetryable(err) && attempts < options.maxRetries) {
              logger.warn(
                { err, queue: target.queue, attempt: attempts + 1 },
                "processing failed; scheduled for retry",
              );
              publishRetry(channel, options, target, msg, attempts + 1);
            } else {
              logger.error({ err, queue: target.queue }, "processing failed; dead-lettered");
              publishDeadLetter(channel, dlq, target.queue, msg, safeErrorLabel(err));
            }
            throw err;
          }
        },
      );
    } catch {
      // الفشل سُجّل على الـ span، والرسالة أُعيدت أو عُزلت
    }

    channel.ack(msg);
  });

  logger.info({ queue: target.queue, bindingKey: target.bindingKey }, "consumer started");
}

// جلسة استهلاك واحدة تنتهي بإغلاق الاتصال (انقطاع الوسيط أو إيقافه)
async function runSession(
  url: string,
  options: Required<
    Pick<
      OrderConsumersOptions,
      "exchange" | "createdQueue" | "cancelledQueue" | "paidQueue" | "retryTtlMs" | "maxRetries"
    >
  > &
    OrderConsumersOptions,
) {
  const connection = await amqp.connect(url, { timeout: 5000 });
  options.onConnection?.(connection);

  try {
    connection.on("error", (err) => logger.error({ err }, "RabbitMQ connection error"));

    const channel = await connection.createChannel();
    channel.on("error", (err) => logger.error({ err }, "RabbitMQ channel error"));

    await channel.assertExchange(options.exchange, "topic", { durable: true });
    await channel.prefetch(10);

    const retryOptions: RetryOptions = {
      exchange: options.exchange,
      retryExchange: `${options.exchange}.retry`,
      retryTtlMs: options.retryTtlMs,
      maxRetries: options.maxRetries,
    };

    const targets: ConsumeTarget[] = [
      {
        queue: options.createdQueue,
        bindingKey: "order.created",
        handler: async (data) => handleOrderCreated(data as OrderCreatedEvent),
      },
      {
        queue: options.cancelledQueue,
        bindingKey: "order.cancelled",
        handler: async (data) => handleOrderCancelled(data as OrderCancelledEvent),
      },
      {
        queue: options.paidQueue,
        bindingKey: "order.paid",
        handler: async (data) => handleOrderPaid(data as OrderPaidEvent),
      },
    ];

    for (const target of targets) {
      await declareQueues(channel, options.exchange, target, retryOptions);
      await channel.assertQueue(`${target.queue}.dlq`, { durable: true });
    }
    for (const target of targets) {
      await consume(channel, target, retryOptions, `${target.queue}.dlq`);
    }

    // عمق الطوابير الحقيقي: الرئيسية + الإعادة + الميتة، كل 15 ثانية
    const watchedQueues = targets.flatMap((target) => [
      target.queue,
      `${target.queue}.retry`,
      `${target.queue}.dlq`,
    ]);
    const updateDepths = async () => {
      for (const queue of watchedQueues) {
        try {
          const info = await channel.checkQueue(queue);
          queueDepth.set({ queue }, info.messageCount);
        } catch {
          // الطابور قد يُعاد بناؤه بعد انقطاع: نتركه للدورة التالية
        }
      }
    };
    await updateDepths();
    const depthTimer = setInterval(() => void updateDepths(), 15_000);

    options.onReady?.();
    await new Promise<void>((resolve) => connection.once("close", () => resolve()));
    clearInterval(depthTimer);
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
    paidQueue: options.paidQueue ?? "product-service.order-paid",
    retryDelayMs: options.retryDelayMs ?? 5000,
    retryTtlMs: options.retryTtlMs ?? 10_000,
    maxRetries: options.maxRetries ?? 5,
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
