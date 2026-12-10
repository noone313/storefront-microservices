import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { SignJWT, importPKCS8 } from "jose";
import { app } from "./app";
import { config } from "./config";
import { prisma } from "./db";
import { applyOrderCancelled, applyOrderCreated } from "./services/product.service";
import { handleOrderCancelled, handleOrderCreated } from "./consumers/order-events";

const userId = "11111111-1111-1111-1111-111111111111";
let privateKeyPromise: ReturnType<typeof importPKCS8> | undefined;

function privateKey() {
  privateKeyPromise ??= importPKCS8(
    Buffer.from(process.env.JWT_PRIVATE_KEY_BASE64!, "base64").toString("utf8"),
    "RS256",
  );
  return privateKeyPromise;
}

async function signToken(role: string, overrides: { aud?: string; exp?: string } = {}) {
  const jwt = new SignJWT({ role })
    .setProtectedHeader({ alg: "RS256", kid: "test-key" })
    .setIssuer(config.JWT_ISSUER)
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(overrides.exp ?? "5m");
  if (overrides.aud !== undefined) jwt.setAudience(overrides.aud);
  else jwt.setAudience(config.JWT_AUDIENCE);
  return jwt.sign(await privateKey());
}

const newProduct = {
  name: "Smart Lamp",
  description: "Wi-Fi lamp",
  priceCents: 25000,
  stock: 5,
};

describe("product-service", () => {
  before(() => {
    assert.ok(
      config.DATABASE_URL.includes("_test"),
      "Refusing to run tests against a non-test database",
    );
  });

  beforeEach(async () => {
    await prisma.processedEvent.deleteMany();
    await prisma.product.deleteMany();
  });

  after(async () => {
    await prisma.$disconnect();
  });

  it("GET /health returns ok", async () => {
    const res = await request(app).get("/health");
    assert.equal(res.status, 200);
    assert.equal(res.body.status, "ok");
  });

  it("GET /products starts empty", async () => {
    const res = await request(app).get("/products");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.products, []);
  });

  it("POST /products requires a token", async () => {
    const res = await request(app).post("/products").send(newProduct);
    assert.equal(res.status, 401);
    assert.equal(res.headers["www-authenticate"], "Bearer");
  });

  it("POST /products rejects a USER token with 403", async () => {
    const token = await signToken("USER");
    const res = await request(app)
      .post("/products")
      .set("Authorization", `Bearer ${token}`)
      .send(newProduct);
    assert.equal(res.status, 403);
  });

  it("POST /products rejects a token for another audience", async () => {
    const token = await signToken("ADMIN", { aud: "another-api" });
    const res = await request(app)
      .post("/products")
      .set("Authorization", `Bearer ${token}`)
      .send(newProduct);
    assert.equal(res.status, 401);
  });

  it("POST /products lets an ADMIN create a product", async () => {
    const token = await signToken("ADMIN");
    const res = await request(app)
      .post("/products")
      .set("Authorization", `Bearer ${token}`)
      .send(newProduct);
    assert.equal(res.status, 201);
    assert.equal(res.body.product.name, newProduct.name);
    assert.equal(res.body.product.priceCents, newProduct.priceCents);
    assert.equal(res.body.product.currency, "USD");
    assert.equal(res.body.product.active, true);
  });

  it("POST /products rejects invalid input with 400", async () => {
    const token = await signToken("ADMIN");
    const res = await request(app)
      .post("/products")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "", priceCents: -1 });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.message, "Validation failed");
    assert.ok(res.body.error.details.length >= 2);
  });

  it("GET /products lists active products only", async () => {
    const token = await signToken("ADMIN");
    await request(app).post("/products").set("Authorization", `Bearer ${token}`).send(newProduct);
    await request(app)
      .post("/products")
      .set("Authorization", `Bearer ${token}`)
      .send({ ...newProduct, name: "Hidden", active: false });

    const res = await request(app).get("/products");
    assert.equal(res.status, 200);
    assert.equal(res.body.products.length, 1);
    assert.equal(res.body.products[0].name, newProduct.name);
  });

  it("GET /products supports pagination and name search", async () => {
    const token = await signToken("ADMIN");
    for (const name of ["Alpha Lamp", "Beta Lamp", "Gamma Switch"]) {
      await request(app)
        .post("/products")
        .set("Authorization", `Bearer ${token}`)
        .send({ name, priceCents: 1000 });
    }

    const page = await request(app).get("/products?limit=2");
    assert.equal(page.status, 200);
    assert.equal(page.body.products.length, 2);
    assert.equal(page.body.total, 3);

    const secondPage = await request(app).get("/products?limit=2&offset=2");
    assert.equal(secondPage.body.products.length, 1);

    const search = await request(app).get("/products?q=lamp");
    assert.equal(search.body.total, 2);

    const noMatch = await request(app).get("/products?q=chair");
    assert.equal(noMatch.body.total, 0);
  });

  it("GET /products/:id returns a product and 404 for unknown or inactive", async () => {
    const token = await signToken("ADMIN");
    const created = await request(app)
      .post("/products")
      .set("Authorization", `Bearer ${token}`)
      .send(newProduct);

    const found = await request(app).get(`/products/${created.body.product.id}`);
    assert.equal(found.status, 200);
    assert.equal(found.body.product.id, created.body.product.id);

    const unknown = await request(app).get("/products/22222222-2222-2222-2222-222222222222");
    assert.equal(unknown.status, 404);

    const hidden = await request(app)
      .post("/products")
      .set("Authorization", `Bearer ${token}`)
      .send({ ...newProduct, name: "Hidden", active: false });
    const hiddenRes = await request(app).get(`/products/${hidden.body.product.id}`);
    assert.equal(hiddenRes.status, 404);
  });

  it("PATCH /products/:id rejects missing or non-admin tokens", async () => {
    const token = await signToken("USER");
    const res = await request(app)
      .patch("/products/22222222-2222-2222-2222-222222222222")
      .set("Authorization", `Bearer ${token}`)
      .send({ stock: 1 });
    assert.equal(res.status, 403);

    const anonymous = await request(app)
      .patch("/products/22222222-2222-2222-2222-222222222222")
      .send({ stock: 1 });
    assert.equal(anonymous.status, 401);
  });

  it("PATCH /products/:id updates fields and toggles activation", async () => {
    const token = await signToken("ADMIN");
    const created = await request(app)
      .post("/products")
      .set("Authorization", `Bearer ${token}`)
      .send(newProduct);
    const id = created.body.product.id;

    const updated = await request(app)
      .patch(`/products/${id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "New Lamp", priceCents: 30000, active: false });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.product.name, "New Lamp");
    assert.equal(updated.body.product.priceCents, 30000);
    assert.equal(updated.body.product.active, false);

    assert.equal((await request(app).get(`/products/${id}`)).status, 404);
    const list = await request(app).get("/products");
    assert.equal(list.body.products.length, 0);

    const reactivated = await request(app)
      .patch(`/products/${id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ active: true });
    assert.equal(reactivated.body.product.active, true);
    assert.equal((await request(app).get(`/products/${id}`)).status, 200);
  });

  it("PATCH /products/:id rejects empty body and unknown ids", async () => {
    const token = await signToken("ADMIN");
    const empty = await request(app)
      .patch("/products/22222222-2222-2222-2222-222222222222")
      .set("Authorization", `Bearer ${token}`)
      .send({});
    assert.equal(empty.status, 400);

    const unknown = await request(app)
      .patch("/products/22222222-2222-2222-2222-222222222222")
      .set("Authorization", `Bearer ${token}`)
      .send({ stock: 3 });
    assert.equal(unknown.status, 404);
  });

  it("applyOrderCreated decrements stock and skips insufficient stock", async () => {
    const product = await prisma.product.create({
      data: { name: "Stocked", priceCents: 1000, stock: 5 },
    });

    const skipped = await applyOrderCreated([{ productId: product.id, quantity: 2 }]);
    assert.deepEqual(skipped, []);
    const afterFirst = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    assert.equal(afterFirst.stock, 3);

    const insufficient = await applyOrderCreated([
      { productId: product.id, quantity: 2 },
      { productId: product.id, quantity: 99 },
    ]);
    const afterSecond = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    assert.equal(afterSecond.stock, 1);
    assert.deepEqual(insufficient, [product.id]);
  });

  it("applyOrderCancelled restores stock", async () => {
    const product = await prisma.product.create({
      data: { name: "Stocked", priceCents: 1000, stock: 3 },
    });

    await applyOrderCancelled([{ productId: product.id, quantity: 2 }]);
    const row = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    assert.equal(row.stock, 5);
  });

  it("consumers are idempotent per eventId", async () => {
    const product = await prisma.product.create({
      data: { name: "Idem", priceCents: 1000, stock: 5 },
    });
    const created = {
      eventId: randomUUID(),
      orderId: randomUUID(),
      items: [{ productId: product.id, quantity: 2 }],
    };

    await handleOrderCreated(created);
    await handleOrderCreated(created);

    let row = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    assert.equal(row.stock, 3);

    const cancelled = {
      eventId: randomUUID(),
      orderId: created.orderId,
      items: [{ productId: product.id, quantity: 2 }],
    };
    await handleOrderCancelled(cancelled);
    await handleOrderCancelled(cancelled);

    row = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    assert.equal(row.stock, 5);
  });

  it("rejects a garbage token", async () => {
    const res = await request(app)
      .post("/products")
      .set("Authorization", "Bearer not.a.jwt")
      .send(newProduct);
    assert.equal(res.status, 401);
  });
});
