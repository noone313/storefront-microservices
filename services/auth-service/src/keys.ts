import { createHash, createPrivateKey, createPublicKey } from "node:crypto";
import { config } from "./config";

function loadPrivateKey() {
  const pem = Buffer.from(config.JWT_PRIVATE_KEY_BASE64, "base64").toString("utf8");
  try {
    return createPrivateKey(pem);
  } catch {
    throw new Error("JWT_PRIVATE_KEY_BASE64 is not a valid base64-encoded PEM private key");
  }
}

export const privateKey = loadPrivateKey();
export const publicKey = createPublicKey(privateKey);

if (
  privateKey.asymmetricKeyType !== "rsa" ||
  (privateKey.asymmetricKeyDetails?.modulusLength ?? 0) < 2048
) {
  throw new Error("JWT_PRIVATE_KEY_BASE64 must be an RSA private key of at least 2048 bits");
}

const jwk = publicKey.export({ format: "jwk" });

// معرّف المفتاح = بصمة المفتاح العام (RFC 7638)
export const keyId = createHash("sha256")
  .update(JSON.stringify({ e: jwk.e, kty: jwk.kty, n: jwk.n }))
  .digest("base64url");

export const publicJwk = { ...jwk, kid: keyId, use: "sig", alg: "RS256" };