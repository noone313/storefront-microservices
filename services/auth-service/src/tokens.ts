import jwt from "jsonwebtoken";
import { config } from "./config";
import { keyId, privateKey, publicKey } from "./keys";

export function signAccessToken(user: { id: string; role: string }): string {
  return jwt.sign({ role: user.role }, privateKey, {
    algorithm: "RS256",
    keyid: keyId,
    issuer: config.JWT_ISSUER,
    audience: config.JWT_AUDIENCE,
    subject: user.id,
    expiresIn: config.JWT_EXPIRES_IN_SECONDS,
  });
}

export function verifyAccessToken(token: string): jwt.JwtPayload {
  const payload = jwt.verify(token, publicKey, {
    algorithms: ["RS256"], // نثبّت الخوارزمية، ما نترك التوكن يختارها
    issuer: config.JWT_ISSUER,
    audience: config.JWT_AUDIENCE,
  });
  if (typeof payload === "string") {
    throw new jwt.JsonWebTokenError("invalid token payload");
  }
  return payload;
}