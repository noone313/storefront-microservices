import bcrypt from "bcryptjs";
import { prisma } from "../db";
import { signAccessToken } from "../tokens";
import { AppError } from "../errors";
import { issueRefreshToken } from "./refresh-token.service";
import { config } from "../config";
import { authLoginsTotal } from "../metrics";

const BCRYPT_COST = 12;
// hash وهمي حتى يتساوى زمن الرد سواء الإيميل موجود أو لا
const DUMMY_HASH = bcrypt.hashSync("dummy-password", BCRYPT_COST);

function toPublicUser(user: { id: string; email: string; role: string; createdAt: Date }) {
  return { id: user.id, email: user.email, role: user.role, createdAt: user.createdAt };
}

export async function register(email: string, password: string) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  try {
    const user = await prisma.user.create({ data: { email, passwordHash } });
    return toPublicUser(user);
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") {
      throw new AppError(409, "Email already registered");
    }
    throw err;
  }
}

export async function login(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !valid) {
    authLoginsTotal.inc({ result: "failure" });
    throw new AppError(401, "Invalid email or password");
  }

  authLoginsTotal.inc({ result: "success" });
  const accessToken = signAccessToken(user);
  const refreshToken = await issueRefreshToken(user.id);

  return {
    accessToken,
    refreshToken,
    tokenType: "Bearer" as const,
    expiresIn: config.JWT_EXPIRES_IN_SECONDS,
    user: toPublicUser(user),
  };
}

export async function getProfile(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  // توكن صالح لمستخدم انحذف: نعامله كتوكن غير صالح
  if (!user) throw new AppError(401, "Invalid or expired token");
  return toPublicUser(user);
}