import { createHash, randomBytes, randomUUID } from "node:crypto";
import { prisma } from "../db";
import { config } from "../config";
import { AppError } from "../errors";
import { signAccessToken } from "../tokens";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const generateToken = () => randomBytes(32).toString("base64url");
const expiryDate = () => new Date(Date.now() + config.REFRESH_TOKEN_TTL_SECONDS * 1000);
const invalid = () => new AppError(401, "Invalid refresh token");

async function revokeFamily(familyId: string) {
  await prisma.refreshToken.updateMany({
    where: { familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

// تسجيل دخول جديد = عائلة جديدة
export async function issueRefreshToken(userId: string): Promise<string> {
  const token = generateToken();
  await prisma.refreshToken.create({
    data: { tokenHash: hashToken(token), familyId: randomUUID(), userId, expiresAt: expiryDate() },
  });
  return token;
}

export async function rotateRefreshToken(presented: string) {
  const record = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(presented) },
    include: { user: true },
  });
  if (!record) throw invalid();

  if (record.revokedAt) {
    // توكن مُلغى انستخدم مرة ثانية: نلغي العائلة كلها
    await revokeFamily(record.familyId);
    throw invalid();
  }
  if (record.expiresAt <= new Date()) throw invalid();

  const newToken = generateToken();

  // نلغي القديم ونصدر الجديد بعملية وحدة. الشرط (revokedAt: null) يضمن
  // إن طلبين متزامنين بنفس التوكن ما ينجحون الاثنين.
  const claimed = await prisma.$transaction(async (tx) => {
    const { count } = await tx.refreshToken.updateMany({
      where: { id: record.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count === 0) return false;
    await tx.refreshToken.create({
      data: {
        tokenHash: hashToken(newToken),
        familyId: record.familyId,
        userId: record.userId,
        expiresAt: expiryDate(),
      },
    });
    return true;
  });

  if (!claimed) {
    await revokeFamily(record.familyId);
    throw invalid();
  }

  return {
    accessToken: signAccessToken(record.user),
    refreshToken: newToken,
    tokenType: "Bearer" as const,
    expiresIn: config.JWT_EXPIRES_IN_SECONDS,
  };
}

// idempotent: ما نكشف إذا التوكن كان صالح أو لا
export async function logout(presented: string) {
  const record = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(presented) },
  });
  if (record) await revokeFamily(record.familyId);
}

// حذف المنتهي، والملغى القديم فقط: التوكن الملغى حديثًا يبقى لكشف إعادة الاستخدام
export async function cleanupRefreshTokens() {
  const now = new Date();
  const revokedCutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const { count } = await prisma.refreshToken.deleteMany({
    where: {
      OR: [{ expiresAt: { lt: now } }, { revokedAt: { lt: revokedCutoff } }],
    },
  });
  return count;
}
