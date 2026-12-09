import { after, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { app } from "./app";
import { config } from "./config";
import { prisma } from "./db";
import { privateKey } from "./keys";
import { signAccessToken } from "./tokens";
import { authenticate, requireRole } from "./middlewares/authenticate";
import { errorHandler } from "./middlewares/error-handler";

const credentials = { email: "test@example.com", password: "Password123" };
const nowSec = () => Math.floor(Date.now() / 1000);

function signCustom(overrides: Record<string, unknown>) {
  return jwt.sign(
    {
      iss: config.JWT_ISSUER,
      aud: config.JWT_AUDIENCE,
      sub: "11111111-1111-1111-1111-111111111111",
      role: "USER",
      exp: nowSec() + 60,
      ...overrides,
    },
    privateKey,
    { algorithm: "RS256" },
  );
}

async function registerAndLogin() {
  await request(app).post("/auth/register").send(credentials);
  const res = await request(app).post("/auth/login").send(credentials);
  return res.body as { accessToken: string; user: { id: string } };
}

describe("GET /auth/me", () => {
  beforeEach(async () => {
    assert.ok(config.DATABASE_URL.includes("_test"), "Refusing to run against a non-test database");
    await prisma.user.deleteMany();
  });

  after(async () => {
    await prisma.$disconnect();
  });

  it("returns the profile for a valid token, without password data", async () => {
    const { accessToken, user } = await registerAndLogin();
    const res = await request(app).get("/auth/me").set("Authorization", `Bearer ${accessToken}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.user.id, user.id);
    assert.equal(res.body.user.email, credentials.email);
    assert.equal("passwordHash" in res.body.user, false);
  });

  it("rejects a missing Authorization header with 401 and WWW-Authenticate", async () => {
    const res = await request(app).get("/auth/me");
    assert.equal(res.status, 401);
    assert.equal(res.headers["www-authenticate"], "Bearer");
  });

  it("rejects a non-Bearer scheme", async () => {
    const res = await request(app).get("/auth/me").set("Authorization", "Basic abc123");
    assert.equal(res.status, 401);
  });

  it("rejects a garbage token", async () => {
    const res = await request(app).get("/auth/me").set("Authorization", "Bearer not.a.jwt");
    assert.equal(res.status, 401);
  });

  it("rejects an expired token", async () => {
    const token = signCustom({ exp: nowSec() - 10 });
    const res = await request(app).get("/auth/me").set("Authorization", `Bearer ${token}`);
    assert.equal(res.status, 401);
  });

  it("rejects a token for another audience", async () => {
    const token = signCustom({ aud: "another-api" });
    const res = await request(app).get("/auth/me").set("Authorization", `Bearer ${token}`);
    assert.equal(res.status, 401);
  });

  it("rejects a valid token whose user was deleted", async () => {
    const { accessToken } = await registerAndLogin();
    await prisma.user.deleteMany();
    const res = await request(app).get("/auth/me").set("Authorization", `Bearer ${accessToken}`);
    assert.equal(res.status, 401);
  });

  it("returns the current role from the database, not from the token", async () => {
    const { accessToken, user } = await registerAndLogin();
    await prisma.user.update({ where: { id: user.id }, data: { role: "ADMIN" } });
    const res = await request(app).get("/auth/me").set("Authorization", `Bearer ${accessToken}`);
    assert.equal(res.body.user.role, "ADMIN");
  });
});

describe("requireRole", () => {
  // تطبيق صغير للاختبار فقط، حتى لا نضيف مسار أدمن وهمي للكود الحقيقي
  const guarded = express();
  guarded.get("/admin", authenticate, requireRole("ADMIN"), (_req, res) => {
    res.json({ ok: true });
  });
  guarded.use(errorHandler);

  const id = "22222222-2222-2222-2222-222222222222";

  it("returns 401 without a token", async () => {
    assert.equal((await request(guarded).get("/admin")).status, 401);
  });

  it("returns 403 for a USER", async () => {
    const token = signAccessToken({ id, role: "USER" });
    const res = await request(guarded).get("/admin").set("Authorization", `Bearer ${token}`);
    assert.equal(res.status, 403);
  });

  it("returns 200 for an ADMIN", async () => {
    const token = signAccessToken({ id, role: "ADMIN" });
    const res = await request(guarded).get("/admin").set("Authorization", `Bearer ${token}`);
    assert.equal(res.status, 200);
  });
});
