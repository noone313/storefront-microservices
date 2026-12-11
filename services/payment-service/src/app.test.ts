import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { SignJWT, importPKCS8 } from "jose";
import { app } from "./app";
import { config } from "./config";
import { prisma } from "./db";

const userId = "11111111-1111-1111-1111-111111111111";
let privateKeyPromise: ReturnType<typeof importPKCS8> | undefined;

function privateKey() {
  privateKeyPromise ??= importPKCS8(
    Buffer.from(process.env.JWT_PRIVATE_KEY_BASE64!, "base64").toString("utf8"),
    "RS256",
  );
  return privateKeyPromise;
}

async function token(role = "USER") {
  return new SignJWT({ role })
    .setProtectedHeader({ alg: "RS256", kid: "test-key" })
    .setIssuer(config.JWT_ISSUER)
    .setAudience(config.JWT_AUDIENCE)
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(await privateKey());
}

describe("payment-service", () => {
  before(() => {
    assert.ok(
      config.DATABASE_URL.includes("_test"),
      "Refusing to run tests against a non-test database",
    );
  });

  beforeEach(async () => {
    await prisma.payment.deleteMany();
  });

  after(async () => {
    await prisma.$disconnect();
  });

  it("GET /health returns ok", async () => {
    const res = await request(app).get("/health");
    assert.equal(res.status, 200);
    assert.equal(res.body.service, "payment-service");
  });

  it("POST /payments requires a token", async () => {
    const res = await request(app).post("/payments").send({ amountCents: 1000 });
    assert.equal(res.status, 401);
  });

  it("POST /payments approves a payment and stores card last4", async () => {
    const res = await request(app)
      .post("/payments")
      .set("Authorization", `Bearer ${await token()}`)
      .send({
        amountCents: 50000,
        orderId: "22222222-2222-4222-8222-222222222222",
        cardNumber: "4111111111111111",
        cardName: "Test User",
        expiry: "12/30",
        cvv: "123",
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.payment.status, "APPROVED");
    assert.match(res.body.payment.reference, /^SIM-/);
    assert.equal(res.body.payment.cardLast4, "1111");
    assert.equal(res.body.payment.amountCents, 50000);
  });

  it("POST /payments declines a card ending in 0000", async () => {
    const res = await request(app)
      .post("/payments")
      .set("Authorization", `Bearer ${await token()}`)
      .send({ amountCents: 50000, cardNumber: "4000000000000000" });

    assert.equal(res.status, 201);
    assert.equal(res.body.payment.status, "DECLINED");
  });

  it("POST /payments validates the amount", async () => {
    const res = await request(app)
      .post("/payments")
      .set("Authorization", `Bearer ${await token()}`)
      .send({ amountCents: -1 });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.message, "Validation failed");
  });

  it("approving the same order twice returns the existing payment", async () => {
    const orderId = "44444444-4444-4444-8444-444444444444";
    const body = { amountCents: 5000, orderId, cardNumber: "4111111111111111" };

    const first = await request(app)
      .post("/payments")
      .set("Authorization", `Bearer ${await token()}`)
      .send(body);
    const second = await request(app)
      .post("/payments")
      .set("Authorization", `Bearer ${await token()}`)
      .send(body);

    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.equal(second.body.payment.id, first.body.payment.id);
    assert.equal(second.body.payment.reference, first.body.payment.reference);
    assert.equal(await prisma.payment.count(), 1);
  });

  it("concurrent approvals for one order yield a single payment", async () => {
    const orderId = "55555555-5555-4555-8555-555555555555";
    const body = { amountCents: 7000, orderId, cardNumber: "4111111111111111" };

    const auth = { Authorization: `Bearer ${await token()}` };
    const [a, b] = await Promise.all([
      request(app).post("/payments").set(auth).send(body),
      request(app).post("/payments").set(auth).send(body),
    ]);

    assert.equal(a.status, 201);
    assert.equal(b.status, 201);
    assert.equal(a.body.payment.reference, b.body.payment.reference);
    assert.equal(await prisma.payment.count(), 1);
  });

  it("declined attempts are all recorded even for the same order", async () => {
    const orderId = "66666666-6666-4666-8666-666666666666";
    const body = { amountCents: 9000, orderId, cardNumber: "4000000000000000" };

    const auth = { Authorization: `Bearer ${await token()}` };
    await request(app).post("/payments").set(auth).send(body);
    await request(app).post("/payments").set(auth).send(body);
    assert.equal(await prisma.payment.count(), 2);
  });

  it("refunds an approved payment exactly once and rejects unknown or declined ones", async () => {
    const auth = { Authorization: `Bearer ${await token()}` };
    const approved = await request(app)
      .post("/payments")
      .set(auth)
      .send({ amountCents: 4000, cardNumber: "4111111111111111" });
    const reference = approved.body.payment.reference;

    const refunded = await request(app).post("/payments/refund").set(auth).send({ reference });
    assert.equal(refunded.status, 200);
    assert.equal(refunded.body.payment.status, "REFUNDED");

    const again = await request(app).post("/payments/refund").set(auth).send({ reference });
    assert.equal(again.status, 200);
    assert.equal(again.body.payment.status, "REFUNDED");
    assert.equal(await prisma.payment.count(), 1);

    const declined = await request(app)
      .post("/payments")
      .set(auth)
      .send({ amountCents: 4000, cardNumber: "4000000000000000" });
    const declinedRefund = await request(app)
      .post("/payments/refund")
      .set(auth)
      .send({ reference: declined.body.payment.reference });
    assert.equal(declinedRefund.status, 409);

    const unknown = await request(app)
      .post("/payments/refund")
      .set(auth)
      .send({ reference: "SIM-UNKNOWN" });
    assert.equal(unknown.status, 404);
  });

  it("internal lookup and refund require the service token", async () => {
    const auth = { Authorization: `Bearer ${await token()}` };
    const orderId = "77777777-7777-4777-8777-777777777777";
    const created = await request(app)
      .post("/payments")
      .set(auth)
      .send({ amountCents: 1000, orderId, cardNumber: "4111111111111111" });

    const unauthorized = await request(app).get(`/internal/payments/by-order/${orderId}`);
    assert.equal(unauthorized.status, 401);

    const internal = { "x-internal-token": "test-internal-token" };
    const found = await request(app)
      .get(`/internal/payments/by-order/${orderId}`)
      .set(internal);
    assert.equal(found.status, 200);
    assert.equal(found.body.payment.status, "APPROVED");

    const refunded = await request(app)
      .post("/internal/payments/refund")
      .set(internal)
      .send({ reference: created.body.payment.reference });
    assert.equal(refunded.status, 200);
    assert.equal(refunded.body.payment.status, "REFUNDED");

    const after = await request(app).get(`/internal/payments/by-order/${orderId}`).set(internal);
    assert.equal(after.body.payment.status, "REFUNDED");
  });

  it("GET /payments/:id returns the payment and 404 for unknown ids", async () => {
    const created = await request(app)
      .post("/payments")
      .set("Authorization", `Bearer ${await token()}`)
      .send({ amountCents: 1000 });

    const found = await request(app)
      .get(`/payments/${created.body.payment.id}`)
      .set("Authorization", `Bearer ${await token()}`);
    assert.equal(found.status, 200);
    assert.equal(found.body.payment.id, created.body.payment.id);

    const unknown = await request(app)
      .get("/payments/33333333-3333-4333-8333-333333333333")
      .set("Authorization", `Bearer ${await token()}`);
    assert.equal(unknown.status, 404);
  });
});
