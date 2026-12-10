import { RequestHandler } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { config } from "../config";
import { AppError } from "../errors";

export interface AuthUser {
  id: string;
  role: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

// التحقق بالمفتاح العام المنشور من خدمة الدخول عبر JWKS — لا حاجة لأي سر هنا
const jwks = createRemoteJWKSet(new URL(config.AUTH_JWKS_URL));

export const authenticate: RequestHandler = async (req, res, next) => {
  const [scheme, token] = req.headers.authorization?.split(" ") ?? [];

  if (scheme?.toLowerCase() !== "bearer" || !token) {
    res.set("WWW-Authenticate", "Bearer");
    next(new AppError(401, "Missing or malformed Authorization header"));
    return;
  }

  try {
    const { payload } = await jwtVerify(token, jwks, {
      algorithms: ["RS256"],
      issuer: config.JWT_ISSUER,
      audience: config.JWT_AUDIENCE,
    });
    if (!payload.sub || typeof payload.role !== "string") {
      throw new Error("missing claims");
    }
    req.user = { id: payload.sub, role: payload.role };
    next();
  } catch {
    res.set("WWW-Authenticate", 'Bearer error="invalid_token"');
    next(new AppError(401, "Invalid or expired token"));
  }
};

export const requireRole =
  (...roles: string[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) {
      next(new AppError(401, "Authentication required"));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new AppError(403, "Forbidden"));
      return;
    }
    next();
  };
