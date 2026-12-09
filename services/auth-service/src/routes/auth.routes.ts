import { Router } from "express";
import { loginSchema, refreshSchema, registerSchema } from "../schemas/auth.schema";
import * as authService from "../services/auth.service";
import * as refreshTokens from "../services/refresh-token.service";
import { authenticate } from "../middlewares/authenticate";
import { authLimiter } from "../middlewares/rate-limit";

export const authRouter = Router();

authRouter.post("/register", authLimiter, async (req, res, next) => {
  try {
    const { email, password } = registerSchema.parse(req.body);
    const user = await authService.register(email, password);
    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/login", authLimiter, async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    res.json(await authService.login(email, password));
  } catch (err) {
    next(err);
  }
});

authRouter.post("/refresh", authLimiter, async (req, res, next) => {
  try {
    const { refreshToken } = refreshSchema.parse(req.body);
    res.json(await refreshTokens.rotateRefreshToken(refreshToken));
  } catch (err) {
    next(err);
  }
});

authRouter.post("/logout", authLimiter, async (req, res, next) => {
  try {
    const { refreshToken } = refreshSchema.parse(req.body);
    await refreshTokens.logout(refreshToken);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

authRouter.get("/me", authenticate, async (req, res, next) => {
  try {
    res.json({ user: await authService.getProfile(req.user!.id) });
  } catch (err) {
    next(err);
  }
});
