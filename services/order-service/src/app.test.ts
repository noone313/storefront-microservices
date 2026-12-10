import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { SignJWT, importPKCS8 } from "jose";
import { app } from "./app";
import { config } from "./config";
import { prisma } from "./db";
import { flushOutbox } from "./events/publisher";

// يجب أن يطابق المعرّف في src/test/setup.ts (خدمة المنتجات الوهمية)
const PRODUCT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_ID = "11111111-1111-1111-1111-111111111111";
const OTHER_USER_ID = "22222222-2222-2222-2222-222222222222";

let privateKeyPromise: ReturnType<typeof importPKCS8> | undefined;

function privateKey() {
  privateKeyPromise ??= importPKCS8(
    Buffer.from(process.env.JWT_PRIVATE_KEY_BASE64!, "base64").toString("utf8"),
    "RS256",
  );
  return privateKeyPromise;
}

async function signToken(role: string, sub = USER_ID) {
  return new SignJWT({ role })
    .setProtectedHeader({ alg: "RS256", kid: "test-key" })
    .setIssuer(config.JWT_ISSUER)
    .setAudience(config.JWT_AUDIENCE)
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(await privateKey());
}

async function createOrderWith(token: string, items: { productId: string; quantity: number }[]) {
  return request(app).post("/orders").set("Authorization", `Bearer ${token}`).send({ items });
}

describe("order-service", () => {
  before(() => {
    assert.ok(
      config.DATABASE_URL.includes("_test"),
      "Refusing to run tests against a non-test database",
    );
  });

  beforeEach(async () => {
    await prisma.outboxEvent.deleteMany();
    await prisma.orderItem.deleteMany();
    await prisma.order.deleteMany();
  });

  after(async () => {
    await prisma.$disconnect();
  });

  it("GET /health returns ok", async () => {
    const res = await request(app).get("/health");
    assert.equal(res.status, 200);
    assert.equal(res.body.service, "order-service");
  });

  it("POST /orders requires a token", async () => {
    const res = await request(app)
      .post("/orders")
      .send({ items: [{ productId: PRODUCT_ID, quantity: 1 }] });
    assert.equal(res.status, 401);
  });

  it("POST /orders creates an order with prices from the product service", async () => {
    const token = await signToken("USER");
    const res = await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 2 }]);
    assert.equal(res.status, 201);
    assert.equal(res.body.order.totalCents, 50000);
    assert.equal(res.body.order.status, "PENDING");
    assert.equal(res.body.order.items.length, 1);
    assert.equal(res.body.order.items[0].quantity, 2);
    assert.equal(res.body.order.items[0].unitPriceCents, 25000);
  });

  it("POST /orders aggregates duplicate lines", async () => {
    const token = await signToken("USER");
    const res = await createOrderWith(token, [
      { productId: PRODUCT_ID, quantity: 2 },
      { productId: PRODUCT_ID, quantity: 3 },
    ]);
    assert.equal(res.status, 201);
    assert.equal(res.body.order.items.length, 1);
    assert.equal(res.body.order.items[0].quantity, 5);
    assert.equal(res.body.order.totalCents, 125000);
  });

  it("POST /orders rejects an order that exceeds available stock with 409", async () => {
    const token = await signToken("USER");
    const res = await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 6 }]);
    assert.equal(res.status, 409);
    assert.equal(res.body.error.message, "Insufficient stock");
    assert.equal(await prisma.order.count(), 0);
  });

  it("POST /orders rejects an unknown product with 400", async () => {
    const token = await signToken("USER");
    const res = await createOrderWith(token, [
      { productId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", quantity: 1 },
    ]);
    assert.equal(res.status, 400);
    assert.equal(res.body.error.message, "Invalid product in order");
  });

  it("POST /orders validates the body", async () => {
    const token = await signToken("USER");
    const empty = await createOrderWith(token, []);
    assert.equal(empty.status, 400);

    const zero = await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 0 }]);
    assert.equal(zero.status, 400);
  });

  it("GET /orders/:id returns the owner's order, 403 for others, 200 for ADMIN", async () => {
    const token = await signToken("USER");
    const created = await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 1 }]);
    const id = created.body.order.id;

    const own = await request(app).get(`/orders/${id}`).set("Authorization", `Bearer ${token}`);
    assert.equal(own.status, 200);
    assert.equal(own.body.order.id, id);

    const otherToken = await signToken("USER", OTHER_USER_ID);
    const other = await request(app)
      .get(`/orders/${id}`)
      .set("Authorization", `Bearer ${otherToken}`);
    assert.equal(other.status, 403);

    const adminToken = await signToken("ADMIN", OTHER_USER_ID);
    const admin = await request(app)
      .get(`/orders/${id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(admin.status, 200);
  });

  it("GET /orders/:id returns 404 for unknown ids", async () => {
    const token = await signToken("USER");
    const res = await request(app)
      .get("/orders/33333333-3333-3333-3333-333333333333")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(res.status, 404);
  });

  it("POST /orders/:id/pay confirms payment once, then rejects with 409", async () => {
    const token = await signToken("USER");
    const created = await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 1 }]);
    const id = created.body.order.id;

    const paid = await request(app)
      .post(`/orders/${id}/pay`)
      .set("Authorization", `Bearer ${token}`);
    assert.equal(paid.status, 200);
    assert.equal(paid.body.order.status, "PAID");

    const again = await request(app)
      .post(`/orders/${id}/pay`)
      .set("Authorization", `Bearer ${token}`);
    assert.equal(again.status, 409);

    const fetched = await request(app)
      .get(`/orders/${id}`)
      .set("Authorization", `Bearer ${token}`);
    assert.equal(fetched.body.order.status, "PAID");
  });

  it("POST /orders/:id/pay enforces ownership and existence", async () => {
    const token = await signToken("USER");
    const created = await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 1 }]);
    const id = created.body.order.id;

    const otherToken = await signToken("USER", OTHER_USER_ID);
    const other = await request(app)
      .post(`/orders/${id}/pay`)
      .set("Authorization", `Bearer ${otherToken}`);
    assert.equal(other.status, 403);

    const adminToken = await signToken("ADMIN", OTHER_USER_ID);
    const admin = await request(app)
      .post(`/orders/${id}/pay`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(admin.status, 200);

    const unknown = await request(app)
      .post("/orders/33333333-3333-4333-8333-333333333333/pay")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(unknown.status, 404);

    const anonymous = await request(app).post(`/orders/${id}/pay`);
    assert.equal(anonymous.status, 401);
  });

  it("GET /orders lists own orders with pagination and status filter", async () => {
    const token = await signToken("USER");
    await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 1 }]);
    await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 1 }]);
    const paidOrder = await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 1 }]);
    await request(app)
      .post(`/orders/${paidOrder.body.order.id}/pay`)
      .set("Authorization", `Bearer ${token}`);

    const page = await request(app)
      .get("/orders?limit=2")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(page.status, 200);
    assert.equal(page.body.orders.length, 2);
    assert.equal(page.body.total, 3);

    const secondPage = await request(app)
      .get("/orders?limit=2&offset=2")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(secondPage.body.orders.length, 1);

    const paid = await request(app)
      .get("/orders?status=PAID")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(paid.body.orders.length, 1);
    assert.equal(paid.body.orders[0].id, paidOrder.body.order.id);
  });

  it("GET /orders shows only own orders to users and all orders to ADMIN", async () => {
    const userToken = await signToken("USER");
    await createOrderWith(userToken, [{ productId: PRODUCT_ID, quantity: 1 }]);
    const otherToken = await signToken("USER", OTHER_USER_ID);
    await createOrderWith(otherToken, [{ productId: PRODUCT_ID, quantity: 1 }]);

    const mine = await request(app)
      .get("/orders")
      .set("Authorization", `Bearer ${userToken}`);
    assert.equal(mine.body.total, 1);

    const adminToken = await signToken("ADMIN", OTHER_USER_ID);
    const all = await request(app)
      .get("/orders")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(all.body.total, 2);
  });

  it("POST /orders/:id/cancel cancels a PENDING order, then blocks repeat and payment", async () => {
    const token = await signToken("USER");
    const created = await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 1 }]);
    const id = created.body.order.id;

    const cancelled = await request(app)
      .post(`/orders/${id}/cancel`)
      .set("Authorization", `Bearer ${token}`);
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.order.status, "CANCELLED");

    const again = await request(app)
      .post(`/orders/${id}/cancel`)
      .set("Authorization", `Bearer ${token}`);
    assert.equal(again.status, 409);

    const pay = await request(app)
      .post(`/orders/${id}/pay`)
      .set("Authorization", `Bearer ${token}`);
    assert.equal(pay.status, 409);
  });

  it("POST /orders/:id/cancel enforces ownership and existence", async () => {
    const token = await signToken("USER");
    const created = await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 1 }]);
    const id = created.body.order.id;

    const otherToken = await signToken("USER", OTHER_USER_ID);
    const other = await request(app)
      .post(`/orders/${id}/cancel`)
      .set("Authorization", `Bearer ${otherToken}`);
    assert.equal(other.status, 403);

    const adminToken = await signToken("ADMIN", OTHER_USER_ID);
    const admin = await request(app)
      .post(`/orders/${id}/cancel`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(admin.status, 200);

    const unknown = await request(app)
      .post("/orders/44444444-4444-4444-8444-444444444444/cancel")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(unknown.status, 404);
  });

  it("stores order events in the outbox with the same eventId", async () => {
    const token = await signToken("USER");
    await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 1 }]);

    const rows = await prisma.outboxEvent.findMany();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].type, "order.created");
    assert.equal(rows[0].publishedAt, null);
    const payload = rows[0].payload as { eventId: string };
    assert.equal(payload.eventId, rows[0].id);
  });

  it("stores a cancellation event in the outbox", async () => {
    const token = await signToken("USER");
    const created = await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 1 }]);
    await request(app)
      .post(`/orders/${created.body.order.id}/cancel`)
      .set("Authorization", `Bearer ${token}`);

    const rows = await prisma.outboxEvent.findMany({ orderBy: { createdAt: "asc" } });
    assert.deepEqual(
      rows.map((r) => r.type),
      ["order.created", "order.cancelled"],
    );
  });

  it("keeps unpublished events for retry when the broker is unreachable", async () => {
    const token = await signToken("USER");
    await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 1 }]);

    await assert.rejects(flushOutbox());

    const row = await prisma.outboxEvent.findFirstOrThrow();
    assert.equal(row.publishedAt, null);
    assert.ok(row.attempts >= 1);
  });

  it("rejects a garbage token", async () => {
    const res = await request(app)
      .post("/orders")
      .set("Authorization", "Bearer not.a.jwt")
      .send({ items: [{ productId: PRODUCT_ID, quantity: 1 }] });
    assert.equal(res.status, 401);
  });
});
