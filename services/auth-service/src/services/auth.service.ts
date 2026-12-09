import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "../db";
import { config } from "../config";
import { AppError } from "../errors";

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
    throw new AppError(401, "Invalid email or password");
  }

  const token = jwt.sign({ role: user.role }, config.JWT_SECRET, {
    algorithm: "HS256",
    subject: user.id,
    expiresIn: config.JWT_EXPIRES_IN_SECONDS,
  });

  return { token, user: toPublicUser(user) };
}