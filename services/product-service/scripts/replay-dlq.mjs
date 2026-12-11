#!/usr/bin/env node
// إعادة رسائل طابور ميت إلى طابورها الأصلي بعد إصلاح سبب الفشل.
// الاستخدام: node --env-file=.env scripts/replay-dlq.mjs <queue.dlq> [--to <queue>] [--limit N] [--apply]
import amqp from "amqplib";

const args = process.argv.slice(2);
const source = args[0];
const flag = (name) => {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
};
const apply = args.includes("--apply");
const limit = Number(flag("--limit") ?? 10);

if (!source || !source.endsWith(".dlq")) {
  console.error("Usage: replay-dlq.mjs <queue.dlq> [--to <queue>] [--limit N] [--apply]");
  process.exit(1);
}
const target = flag("--to") ?? source.slice(0, -".dlq".length);

const url = process.env.RABBITMQ_URL;
if (!url) {
  console.error("RABBITMQ_URL is not set");
  process.exit(1);
}

const connection = await amqp.connect(url);
const channel = await connection.createChannel();

try {
  const info = await channel.checkQueue(source);
  console.log(`source=${source} messages=${info.messageCount} target=${target} limit=${limit} mode=${apply ? "apply" : "dry-run"}`);
  if (info.messageCount === 0 || !apply) {
    if (!apply && info.messageCount > 0) console.log("pass --apply to move the messages");
    await channel.close();
    await connection.close();
    process.exit(0);
  }

  // نحرّك فقط لقطة الرسائل الموجودة الآن، حتى لا يلتقط السكربت ما يعيده المستهلك لحظيًا
  const max = Math.min(limit, info.messageCount);
  let moved = 0;
  await channel.consume(
    source,
    (msg) => {
      if (!msg || moved >= max) return;
      const headers = { ...(msg.properties.headers ?? {}) };
      delete headers["x-retries"];
      delete headers["x-error"];
      delete headers["x-original-queue"];
      channel.sendToQueue(target, msg.content, {
        persistent: true,
        contentType: msg.properties.contentType,
        headers,
      });
      channel.ack(msg);
      moved += 1;
      if (moved >= max) {
        channel.cancel(msg.fields.consumerTag).catch(() => {});
      }
    },
    { noAck: false },
  );

  await new Promise((resolve) => setTimeout(resolve, 1500));
  console.log(`moved=${moved}`);
} finally {
  await channel.close().catch(() => {});
  await connection.close().catch(() => {});
}
