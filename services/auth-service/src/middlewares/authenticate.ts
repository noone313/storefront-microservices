import { RequestHandler } from "express";
import { AppError } from "../errors";
import { verifyAccessToken } from "../tokens";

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

export const authenticate: RequestHandler = (req, res, next) => {
  const [scheme, token] = req.headers.authorization?.split(" ") ?? [];

  if (scheme?.toLowerCase() !== "bearer" || !token) {
    res.set("WWW-Authenticate", "Bearer");
    next(new AppError(401, "Missing or malformed Authorization header"));
    return;
  }

  try {
    const payload = verifyAccessToken(token);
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
