import { after, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import request from "supertest";
import { app } from "./app";
import { config } from "./config";
import { prisma } from "./db";
import { verifyAccessToken } from "./tokens";
import {
  cleanupRefreshTokens,
  issueRefreshToken,
  logout,
} from "./services/refresh-token.service";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const credentials = { email: "test@example.com", password: "Password123" };

async function login() {
  const res = await request(app).post("/auth/login").send(credentials);
  assert.equal(res.status, 200);
  return res.body as { accessToken: string; refreshToken: string; expiresIn: number };
}

const refresh = (refreshToken: string) =>
  request(app).post("/auth/refresh").send({ refreshToken });

describe("refresh tokens", () => {
  beforeEach(async () => {
    assert.ok(config.DATABASE_URL.includes("_test"), "Refusing to run against a non-test database");
    await prisma.user.deleteMany();
    await request(app).post("/auth/register").send(credentials);
  });

  after(async () => {
    await prisma.$disconnect();
  });

  it("login returns an access token and a refresh token", async () => {
    const body = await login();
    assert.ok(verifyAccessToken(body.accessToken).sub);
    assert.ok(body.refreshToken.length >= 40);
    assert.equal(body.expiresIn, config.JWT_EXPIRES_IN_SECONDS);
  });

  it("stores only a SHA-256 hash, never the token itself", async () => {
    const { refreshToken } = await login();
    const rows = await prisma.refreshToken.findMany();
    assert.equal(rows.length, 1);
    assert.notEqual(rows[0].tokenHash, refreshToken);
    assert.match(rows[0].tokenHash, /^[0-9a-f]{64}$/);
  });

  it("rotates: returns a new pair and the old token stops working", async () => {
    const first = await login();
    const res = await refresh(first.refreshToken);
    assert.equal(res.status, 200);
    assert.notEqual(res.body.refreshToken, first.refreshToken);
    assert.ok(verifyAccessToken(res.body.accessToken).sub);

    const replay = await refresh(first.refreshToken);
    assert.equal(replay.status, 401);
  });

  it("reusing a rotated token revokes the whole family", async () => {
    const first = await login();
    const second = (await refresh(first.refreshToken)).body;

    await refresh(first.refreshToken); // replay = احتمال سرقة

    const res = await refresh(second.refreshToken);
    assert.equal(res.status, 401);
  });

  it("rejects unknown tokens", async () => {
    const res = await refresh("x".repeat(43));
    assert.equal(res.status, 401);
    assert.equal(res.body.error.message, "Invalid refresh token");
  });

  it("rejects expired tokens", async () => {
    const { refreshToken } = await login();
    await prisma.refreshToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    const res = await refresh(refreshToken);
    assert.equal(res.status, 401);
  });

  it("validates the request body", async () => {
    const res = await request(app).post("/auth/refresh").send({});
    assert.equal(res.status, 400);
  });

  it("keeps separate logins independent", async () => {
    const a = await login();
    const b = await login();
    await request(app).post("/auth/logout").send({ refreshToken: a.refreshToken });
    assert.equal((await refresh(a.refreshToken)).status, 401);
    assert.equal((await refresh(b.refreshToken)).status, 200);
  });

  it("logout revokes the token and is idempotent", async () => {
    const { refreshToken } = await login();
    const out = await request(app).post("/auth/logout").send({ refreshToken });
    assert.equal(out.status, 204);
    assert.equal((await refresh(refreshToken)).status, 401);

    const again = await request(app).post("/auth/logout").send({ refreshToken });
    assert.equal(again.status, 204);
    const garbage = await request(app).post("/auth/logout").send({ refreshToken: "garbage" });
    assert.equal(garbage.status, 204);
  });

  it("lets only one of two concurrent refreshes succeed", async () => {
    const { refreshToken } = await login();
    const results = await Promise.all([refresh(refreshToken), refresh(refreshToken)]);
    const statuses = results.map((r) => r.status).sort();
    assert.deepEqual(statuses, [200, 401]);
  });

  it("deletes refresh tokens when the user is deleted", async () => {
    await login();
    await prisma.user.deleteMany();
    assert.equal(await prisma.refreshToken.count(), 0);
  });

  it("cleanup removes expired tokens and long-revoked ones only", async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email: credentials.email } });

    const expired = await issueRefreshToken(user.id);
    await prisma.refreshToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

    const recentlyRevoked = await issueRefreshToken(user.id);
    await logout(recentlyRevoked);

    const stillValid = await issueRefreshToken(user.id);

    assert.equal(await cleanupRefreshTokens(), 1);
    const remaining = await prisma.refreshToken.findMany();
    assert.equal(remaining.length, 2);
    assert.deepEqual(
      remaining.map((row) => row.tokenHash).sort(),
      [recentlyRevoked, stillValid].map(hashToken).sort(),
    );

    await prisma.refreshToken.updateMany({
      where: { tokenHash: hashToken(recentlyRevoked) },
      data: { revokedAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) },
    });
    assert.equal(await cleanupRefreshTokens(), 1);
    assert.equal(await prisma.refreshToken.count(), 1);
    assert.ok(await prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(stillValid) } }));
    assert.ok(expired);
  });
});
