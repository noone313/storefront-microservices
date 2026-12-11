import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { SignJWT, importPKCS8 } from "jose";
import { app } from "./app";
import { config } from "./config";
import { prisma } from "./db";
import { flushOutbox } from "./events/publisher";
import {
  cancelExpiredOrders,
  countReconciliationBacklog,
  PENDING_PAYMENT_TTL_MS,
  RECONCILE_HORIZON_MS,
  reconcileOrders,
} from "./services/order.service";
import { paymentStub, resetPaymentStub } from "./test/setup";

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
    resetPaymentStub();
    await prisma.checkoutRequest.deleteMany();
    await prisma.outboxEvent.deleteMany();
    await prisma.orderItem.deleteMany();
    await prisma.order.deleteMany();
    await prisma.cartItem.deleteMany();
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

  it("cart: add, merge, list with live prices, update, remove and clear", async () => {
    const token = await signToken("USER");
    const auth = { Authorization: `Bearer ${token}` };

    const add = await request(app).post("/cart/items").set(auth).send({ productId: PRODUCT_ID });
    assert.equal(add.status, 201);
    assert.equal(add.body.item.quantity, 1);

    await request(app).post("/cart/items").set(auth).send({ productId: PRODUCT_ID, quantity: 2 });

    const list = await request(app).get("/cart").set(auth);
    assert.equal(list.status, 200);
    assert.equal(list.body.items.length, 1);
    assert.equal(list.body.items[0].quantity, 3);
    assert.equal(list.body.items[0].product.priceCents, 25000);
    assert.equal(list.body.totalCents, 75000);

    const patch = await request(app)
      .patch(`/cart/items/${PRODUCT_ID}`)
      .set(auth)
      .send({ quantity: 4 });
    assert.equal(patch.status, 200);
    assert.equal(patch.body.item.quantity, 4);

    const invalid = await request(app)
      .post("/cart/items")
      .set(auth)
      .send({ productId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" });
    assert.equal(invalid.status, 400);

    const removed = await request(app).delete(`/cart/items/${PRODUCT_ID}`).set(auth);
    assert.equal(removed.status, 204);

    await request(app).post("/cart/items").set(auth).send({ productId: PRODUCT_ID });
    const cleared = await request(app).delete("/cart").set(auth);
    assert.equal(cleared.status, 204);

    const empty = await request(app).get("/cart").set(auth);
    assert.equal(empty.body.items.length, 0);
    assert.equal(empty.body.totalCents, 0);
  });

  it("cart checkout creates a PENDING order and clears the cart", async () => {
    const token = await signToken("USER");
    const auth = { Authorization: `Bearer ${token}` };

    await request(app)
      .post("/cart/items")
      .set(auth)
      .send({ productId: PRODUCT_ID, quantity: 2 });

    const out = await request(app).post("/cart/checkout").set(auth).send({});
    assert.equal(out.status, 201);
    assert.equal(out.body.paid, false);
    assert.equal(out.body.order.status, "PENDING");
    assert.equal(out.body.order.totalCents, 50000);
    assert.equal(await prisma.order.count(), 1);

    const cart = await request(app).get("/cart").set(auth);
    assert.equal(cart.body.items.length, 0);
  });

  it("cart checkout rejects an empty cart", async () => {
    const token = await signToken("USER");
    const res = await request(app)
      .post("/cart/checkout")
      .set("Authorization", `Bearer ${token}`)
      .send({});
    assert.equal(res.status, 409);
    assert.equal(res.body.error.message, "Cart is empty");
  });

  it("checkout with a simulated card pays immediately", async () => {
    const token = await signToken("USER");
    const auth = { Authorization: `Bearer ${token}` };

    await request(app).post("/cart/items").set(auth).send({ productId: PRODUCT_ID });

    const out = await request(app).post("/cart/checkout").set(auth).send({
      cardNumber: "4111111111111111",
      cardName: "Test User",
      expiry: "12/30",
      cvv: "123",
    });
    assert.equal(out.status, 201);
    assert.equal(out.body.paid, true);
    assert.equal(out.body.order.status, "PAID");
    assert.match(out.body.order.paymentRef, /^SIM-/);
  });

  it("checkout declines a card ending in 0000 and compensates by cancelling the order", async () => {
    const token = await signToken("USER");
    const auth = { Authorization: `Bearer ${token}` };

    await request(app).post("/cart/items").set(auth).send({ productId: PRODUCT_ID });

    const out = await request(app)
      .post("/cart/checkout")
      .set(auth)
      .send({ cardNumber: "4000000000000000" });
    assert.equal(out.status, 402);
    assert.equal(out.body.error.message, "Payment declined by simulated gateway");

    const orders = await prisma.order.findMany();
    assert.equal(orders.length, 1);
    assert.equal(orders[0].status, "CANCELLED");
    assert.equal(await prisma.outboxEvent.count({ where: { type: "order.cancelled" } }), 1);

    const cart = await request(app).get("/cart").set(auth);
    assert.equal(cart.body.items.length, 1);
  });

  it("cancels pending orders past the payment deadline and leaves paid ones alone", async () => {
    const token = await signToken("USER");
    const auth = { Authorization: `Bearer ${token}` };

    const stale = await request(app)
      .post("/orders")
      .set(auth)
      .send({ items: [{ productId: PRODUCT_ID, quantity: 1 }] });
    const staleId = stale.body.order.id;
    await prisma.order.update({
      where: { id: staleId },
      data: { createdAt: new Date(Date.now() - PENDING_PAYMENT_TTL_MS - 60_000) },
    });

    const paid = await request(app)
      .post("/orders")
      .set(auth)
      .send({ items: [{ productId: PRODUCT_ID, quantity: 1 }] });
    const paidId = paid.body.order.id;
    await request(app).post(`/orders/${paidId}/pay`).set(auth);
    await prisma.order.update({
      where: { id: paidId },
      data: { createdAt: new Date(Date.now() - PENDING_PAYMENT_TTL_MS - 60_000) },
    });

    const cancelled = await cancelExpiredOrders();
    assert.deepEqual(cancelled, [staleId]);

    const staleRow = await prisma.order.findUniqueOrThrow({ where: { id: staleId } });
    assert.equal(staleRow.status, "CANCELLED");
    const paidRow = await prisma.order.findUniqueOrThrow({ where: { id: paidId } });
    assert.equal(paidRow.status, "PAID");
    assert.equal(await prisma.outboxEvent.count({ where: { type: "order.cancelled" } }), 1);

    assert.deepEqual(await cancelExpiredOrders(), []);
  });

  it("finalizes an order when payment succeeded but the response was lost", async () => {
    const token = await signToken("USER");
    const auth = { Authorization: `Bearer ${token}` };
    const created = await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 1 }]);
    const id = created.body.order.id;

    const lost = await request(app)
      .post(`/orders/${id}/pay`)
      .set(auth)
      .send({ cardNumber: "4888888888888888" });
    assert.equal(lost.status, 500);
    let row = await prisma.order.findUniqueOrThrow({ where: { id } });
    assert.equal(row.status, "PENDING");
    assert.equal(paymentStub.payAttempts.get(id), 1);

    await prisma.order.update({
      where: { id },
      data: { createdAt: new Date(Date.now() - 3 * 60 * 1000) },
    });
    const summary = await reconcileOrders();
    assert.equal(summary.finalized, 1);

    row = await prisma.order.findUniqueOrThrow({ where: { id } });
    assert.equal(row.status, "PAID");
    assert.equal(row.paymentRef, "SIM-TEST-REF");
    // لا دفعة ثانية: نفس المحاولة الوحيدة
    assert.equal(paymentStub.payAttempts.get(id), 1);
    assert.equal(await prisma.outboxEvent.count({ where: { type: "order.paid" } }), 1);
  });

  it("settles the expiry-versus-payment race with a single refund and no contradiction", async () => {
    const token = await signToken("USER");
    const auth = { Authorization: `Bearer ${token}` };
    const created = await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 1 }]);
    const id = created.body.order.id;
    await prisma.order.update({
      where: { id },
      data: { createdAt: new Date(Date.now() - PENDING_PAYMENT_TTL_MS - 60_000) },
    });

    // الدفع يجري ببطء بينما تلغي مهمة الانتهاء الطلب (نبدأ الطلب فورًا عبر end)
    const payPromise = new Promise<request.Response>((resolve, reject) => {
      request(app)
        .post(`/orders/${id}/pay`)
        .set(auth)
        .send({ cardNumber: "4999999999999999" })
        .end((err, res) => (err ? reject(err) : resolve(res)));
    });
    await new Promise((resolve) => setTimeout(resolve, 60));
    const expired = await cancelExpiredOrders();
    assert.deepEqual(expired, [id]);

    const payResponse = await payPromise;
    assert.equal(payResponse.status, 409);
    assert.match(payResponse.body.error.message, /refunded/i);
    assert.equal(paymentStub.refundAttempts.get("SIM-TEST-REF"), 1);

    const row = await prisma.order.findUniqueOrThrow({ where: { id } });
    assert.equal(row.status, "CANCELLED");

    // المطابقة ترى الدفعة مسترجعة: تختم الطلب دون استرجاع إضافي
    const summary = await reconcileOrders();
    assert.equal(summary.refunded, 0);
    assert.equal(paymentStub.refundAttempts.get("SIM-TEST-REF"), 1);
    assert.ok((await prisma.order.findUniqueOrThrow({ where: { id } })).reconciledAt);
  });

  it("cancels and refunds a pending order whose reservation is no longer valid", async () => {
    const token = await signToken("USER");
    const auth = { Authorization: `Bearer ${token}` };
    const created = await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 1 }]);
    const id = created.body.order.id;

    await request(app)
      .post(`/orders/${id}/pay`)
      .set(auth)
      .send({ cardNumber: "4888888888888888" });
    paymentStub.reservationValid.set(id, false);
    await prisma.order.update({
      where: { id },
      data: { createdAt: new Date(Date.now() - 3 * 60 * 1000) },
    });

    const summary = await reconcileOrders();
    assert.equal(summary.finalized, 0);
    assert.equal(summary.cancelled, 1);
    assert.equal(summary.refunded, 1);

    const row = await prisma.order.findUniqueOrThrow({ where: { id } });
    assert.equal(row.status, "CANCELLED");
    assert.ok(row.reconciledAt);
    assert.equal(paymentStub.refundAttempts.get("SIM-TEST-REF"), 1);
  });

  it("retries a reconciliation whose refund failed, without a second refund", async () => {
    const token = await signToken("USER");
    const auth = { Authorization: `Bearer ${token}` };
    const created = await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 1 }]);
    const id = created.body.order.id;

    await request(app)
      .post(`/orders/${id}/pay`)
      .set(auth)
      .send({ cardNumber: "4888888888888888" });
    paymentStub.reservationValid.set(id, false);
    paymentStub.failNextRefunds = 1;
    await prisma.order.update({
      where: { id },
      data: { createdAt: new Date(Date.now() - 3 * 60 * 1000) },
    });

    const first = await reconcileOrders();
    assert.equal(first.failed, 1);
    let row = await prisma.order.findUniqueOrThrow({ where: { id } });
    assert.equal(row.status, "CANCELLED");
    assert.equal(row.reconciledAt, null);

    const second = await reconcileOrders();
    assert.equal(second.refunded, 1);
    row = await prisma.order.findUniqueOrThrow({ where: { id } });
    assert.ok(row.reconciledAt);
    assert.equal(paymentStub.refundAttempts.get("SIM-TEST-REF"), 1);
  });

  it("counts orders beyond the reconciliation horizon as backlog", async () => {
    const token = await signToken("USER");
    const oldCutoff = new Date(Date.now() - RECONCILE_HORIZON_MS - 60_000);

    const stalePending = await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 1 }]);
    await prisma.order.update({
      where: { id: stalePending.body.order.id },
      data: { createdAt: oldCutoff },
    });

    await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 1 }]);

    const staleCancelled = await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 1 }]);
    await request(app)
      .post(`/orders/${staleCancelled.body.order.id}/cancel`)
      .set("Authorization", `Bearer ${token}`);
    await prisma.order.update({
      where: { id: staleCancelled.body.order.id },
      data: { createdAt: oldCutoff },
    });

    const reconciled = await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 1 }]);
    await request(app)
      .post(`/orders/${reconciled.body.order.id}/cancel`)
      .set("Authorization", `Bearer ${token}`);
    await prisma.order.update({
      where: { id: reconciled.body.order.id },
      data: { createdAt: oldCutoff, reconciledAt: new Date() },
    });

    assert.deepEqual(await countReconciliationBacklog(), { pending: 1, cancelled: 1 });
  });

  it("concurrent checkouts on the same cart create exactly one order", async () => {
    const token = await signToken("USER");
    const auth = { Authorization: `Bearer ${token}` };

    await request(app).post("/cart/items").set(auth).send({ productId: PRODUCT_ID });

    const [first, second] = await Promise.all([
      request(app).post("/cart/checkout").set(auth).send({}),
      request(app).post("/cart/checkout").set(auth).send({}),
    ]);

    assert.deepEqual(
      [first.status, second.status].sort(),
      [201, 409],
    );
    assert.equal(await prisma.order.count(), 1);
  });

  it("replays the same response for a repeated Idempotency-Key", async () => {
    const token = await signToken("USER");
    const auth = { Authorization: `Bearer ${token}` };
    const key = "9b2f6b1e-6d3f-4c39-9e54-3a3a6f3f9a01";

    await request(app).post("/cart/items").set(auth).send({ productId: PRODUCT_ID });

    const first = await request(app).post("/cart/checkout").set(auth).set("Idempotency-Key", key).send({});
    assert.equal(first.status, 201);

    const second = await request(app).post("/cart/checkout").set(auth).set("Idempotency-Key", key).send({});
    assert.equal(second.status, 201);
    assert.equal(second.body.order.id, first.body.order.id);
    assert.equal(await prisma.order.count(), 1);

    const otherKey = await request(app)
      .post("/cart/checkout")
      .set(auth)
      .set("Idempotency-Key", "5f1d2c3b-4a59-4e8d-9b7a-2c6f8e0d1a3b")
      .send({});
    assert.equal(otherKey.status, 409);
  });

  it("rejects a malformed Idempotency-Key header", async () => {
    const token = await signToken("USER");
    const res = await request(app)
      .post("/cart/checkout")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", "not-a-uuid")
      .send({});
    assert.equal(res.status, 400);
    assert.equal(res.body.error.message, "Invalid Idempotency-Key header");
  });

  it("pay endpoint declines cards ending in 0000 and can pay later without a card", async () => {
    const token = await signToken("USER");
    const auth = { Authorization: `Bearer ${token}` };

    await request(app).post("/cart/items").set(auth).send({ productId: PRODUCT_ID });
    const out = await request(app).post("/cart/checkout").set(auth).send({});
    const id = out.body.order.id;

    const declined = await request(app)
      .post(`/orders/${id}/pay`)
      .set(auth)
      .send({ cardNumber: "4000000000000000" });
    assert.equal(declined.status, 402);

    const still = await request(app).get(`/orders/${id}`).set(auth);
    assert.equal(still.body.order.status, "PENDING");

    const paid = await request(app).post(`/orders/${id}/pay`).set(auth).send({});
    assert.equal(paid.status, 200);
    assert.equal(paid.body.order.status, "PAID");
    assert.match(paid.body.payment.reference, /^SIM-/);
  });

  it("POST /orders/:id/pay is idempotent after success", async () => {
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
    assert.equal(again.status, 200);
    assert.equal(again.body.order.id, id);
    assert.equal(again.body.order.paymentRef, paid.body.order.paymentRef);
    assert.equal(
      await prisma.outboxEvent.count({ where: { type: "order.paid" } }),
      1,
    );

    const fetched = await request(app)
      .get(`/orders/${id}`)
      .set("Authorization", `Bearer ${token}`);
    assert.equal(fetched.body.order.status, "PAID");
  });

  it("concurrent payment attempts on one order settle on a single paid order", async () => {
    const token = await signToken("USER");
    const created = await createOrderWith(token, [{ productId: PRODUCT_ID, quantity: 1 }]);
    const id = created.body.order.id;
    const auth = { Authorization: `Bearer ${token}` };

    const [first, second] = await Promise.all([
      request(app).post(`/orders/${id}/pay`).set(auth),
      request(app).post(`/orders/${id}/pay`).set(auth),
    ]);

    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.equal(first.body.order.paymentRef, second.body.order.paymentRef);
    assert.equal(
      await prisma.outboxEvent.count({ where: { type: "order.paid" } }),
      1,
    );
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
