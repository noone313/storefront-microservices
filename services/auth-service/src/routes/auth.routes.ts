import { Router } from "express";
import { loginSchema, refreshSchema, registerSchema } from "../schemas/auth.schema";
import * as authService from "../services/auth.service";
import * as refreshTokens from "../services/refresh-token.service";

export const authRouter = Router();

authRouter.post("/register", async (req, res, next) => {
  try {
    const { email, password } = registerSchema.parse(req.body);
    const user = await authService.register(email, password);
    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/login", async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const result = await authService.login(email, password);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post("/refresh", async (req, res, next) => {
  try {
    const { refreshToken } = refreshSchema.parse(req.body);
    res.json(await refreshTokens.rotateRefreshToken(refreshToken));
  } catch (err) {
    next(err);
  }
});

authRouter.post("/logout", async (req, res, next) => {
  try {
    const { refreshToken } = refreshSchema.parse(req.body);
    await refreshTokens.logout(refreshToken);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});