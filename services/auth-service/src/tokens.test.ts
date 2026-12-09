import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createPublicKey, generateKeyPairSync } from "node:crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import { app } from "./app";
import { config } from "./config";
import { keyId, privateKey } from "./keys";
import { signAccessToken, verifyAccessToken } from "./tokens";

const user = { id: "11111111-1111-1111-1111-111111111111", role: "USER" };
const claims = { iss: config.JWT_ISSUER, aud: config.JWT_AUDIENCE, sub: user.id };
const inOneMinute = () => Math.floor(Date.now() / 1000) + 60;

describe("access tokens (RS256)", () => {
  it("signs with RS256 and includes kid, iss and aud", () => {
    const decoded = jwt.decode(signAccessToken(user), { complete: true })!;
    const payload = decoded.payload as jwt.JwtPayload;
    assert.equal(decoded.header.alg, "RS256");
    assert.equal(decoded.header.kid, keyId);
    assert.equal(payload.iss, config.JWT_ISSUER);
    assert.equal(payload.aud, config.JWT_AUDIENCE);
    assert.equal(payload.sub, user.id);
  });

  it("accepts a token it issued", () => {
    assert.equal(verifyAccessToken(signAccessToken(user)).sub, user.id);
  });

  it("rejects a token signed with a different key", () => {
    const other = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
    const forged = jwt.sign({ ...claims, role: "ADMIN", exp: inOneMinute() }, other, {
      algorithm: "RS256",
    });
    assert.throws(() => verifyAccessToken(forged));
  });

  it("rejects the wrong audience", () => {
    const token = jwt.sign({ ...claims, aud: "another-api", exp: inOneMinute() }, privateKey, {
      algorithm: "RS256",
    });
    assert.throws(() => verifyAccessToken(token));
  });

  it("rejects the wrong issuer", () => {
    const token = jwt.sign({ ...claims, iss: "someone-else", exp: inOneMinute() }, privateKey, {
      algorithm: "RS256",
    });
    assert.throws(() => verifyAccessToken(token));
  });

  it("rejects an expired token", () => {
    const token = jwt.sign({ ...claims, exp: Math.floor(Date.now() / 1000) - 10 }, privateKey, {
      algorithm: "RS256",
    });
    assert.throws(() => verifyAccessToken(token));
  });

  it("rejects an unsigned token (alg: none)", () => {
    const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const token = `${enc({ alg: "none", typ: "JWT" })}.${enc({
      ...claims,
      role: "ADMIN",
      exp: inOneMinute(),
    })}.`;
    assert.throws(() => verifyAccessToken(token));
  });
});

describe("GET /.well-known/jwks.json", () => {
  it("publishes a public key that verifies issued tokens, without private material", async () => {
    const res = await request(app).get("/.well-known/jwks.json");
    assert.equal(res.status, 200);

    const jwk = res.body.keys[0];
    assert.equal(jwk.kid, keyId);
    assert.equal(jwk.alg, "RS256");
    assert.equal(jwk.use, "sig");
    for (const field of ["d", "p", "q", "dp", "dq", "qi"]) {
      assert.equal(field in jwk, false, `private field "${field}" must not be published`);
    }

    const publicKey = createPublicKey({ key: jwk, format: "jwk" });
    assert.doesNotThrow(() =>
      jwt.verify(signAccessToken(user), publicKey, {
        algorithms: ["RS256"],
        issuer: config.JWT_ISSUER,
        audience: config.JWT_AUDIENCE,
      }),
    );
  });
});
