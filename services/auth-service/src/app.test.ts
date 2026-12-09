import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import jwt from "jsonwebtoken";
import { app } from "./app";
import { config } from "./config";
import { prisma } from "./db";

const credentials = { email: "test@example.com", password: "Password123" };

describe("auth-service", () => {
  before(() => {
    // حماية: ما نمسح بيانات إلا من قاعدة اختبار
    assert.ok(
      config.DATABASE_URL.includes("_test"),
      "Refusing to run tests against a non-test database",
    );
  });

  beforeEach(async () => {
    await prisma.user.deleteMany();
  });

  after(async () => {
    await prisma.$disconnect();
  });

  describe("GET /health", () => {
    it("returns ok", async () => {
      const res = await request(app).get("/health");
      assert.equal(res.status, 200);
      assert.equal(res.body.status, "ok");
    });
  });

  describe("POST /auth/register", () => {
    it("creates a user without leaking password data", async () => {
      const res = await request(app).post("/auth/register").send(credentials);
      assert.equal(res.status, 201);
      assert.equal(res.body.user.email, credentials.email);
      assert.equal(res.body.user.role, "USER");
      assert.equal("passwordHash" in res.body.user, false);
      assert.equal("password" in res.body.user, false);
    });

    it("stores a bcrypt hash, not the plain password", async () => {
      await request(app).post("/auth/register").send(credentials);
      const user = await prisma.user.findUniqueOrThrow({
        where: { email: credentials.email },
      });
      assert.notEqual(user.passwordHash, credentials.password);
      assert.match(user.passwordHash, /^\$2[aby]\$12\$/);
    });

    it("normalizes the email to lowercase", async () => {
      const res = await request(app)
        .post("/auth/register")
        .send({ email: "Test@Example.COM", password: credentials.password });
      assert.equal(res.status, 201);
      assert.equal(res.body.user.email, "test@example.com");
    });

    it("rejects a duplicate email (any casing) with 409", async () => {
      await request(app).post("/auth/register").send(credentials);
      const res = await request(app)
        .post("/auth/register")
        .send({ email: "TEST@example.com", password: credentials.password });
      assert.equal(res.status, 409);
      assert.equal(res.body.error.message, "Email already registered");
    });

    it("rejects invalid input with 400 and details", async () => {
      const res = await request(app)
        .post("/auth/register")
        .send({ email: "abc", password: "123" });
      assert.equal(res.status, 400);
      assert.equal(res.body.error.message, "Validation failed");
      assert.ok(res.body.error.details.length >= 2);
    });

    it("rejects malformed JSON with 400", async () => {
      const res = await request(app)
        .post("/auth/register")
        .set("Content-Type", "application/json")
        .send("{bad json");
      assert.equal(res.status, 400);
      assert.equal(res.body.error.message, "Invalid JSON body");
    });
  });

  describe("POST /auth/login", () => {
    beforeEach(async () => {
      await request(app).post("/auth/register").send(credentials);
    });

    it("returns a signed JWT for valid credentials", async () => {
      const res = await request(app).post("/auth/login").send(credentials);
      assert.equal(res.status, 200);

      const payload = jwt.verify(res.body.token, config.JWT_SECRET) as jwt.JwtPayload;
      assert.equal(payload.sub, res.body.user.id);
      assert.equal(payload.role, "USER");
      assert.equal(payload.exp! - payload.iat!, config.JWT_EXPIRES_IN_SECONDS);
    });

    it("rejects a wrong password with 401", async () => {
      const res = await request(app)
        .post("/auth/login")
        .send({ email: credentials.email, password: "WrongPass123" });
      assert.equal(res.status, 401);
    });

    it("returns the same 401 body for an unknown email", async () => {
      const wrongPassword = await request(app)
        .post("/auth/login")
        .send({ email: credentials.email, password: "WrongPass123" });
      const unknownEmail = await request(app)
        .post("/auth/login")
        .send({ email: "nobody@example.com", password: "WrongPass123" });
      assert.equal(unknownEmail.status, 401);
      assert.deepEqual(unknownEmail.body, wrongPassword.body);
    });
  });

  describe("unknown routes", () => {
    it("returns 404 in the standard error format", async () => {
      const res = await request(app).get("/does-not-exist");
      assert.equal(res.status, 404);
      assert.equal(res.body.error.message, "Route not found");
    });
  });
});