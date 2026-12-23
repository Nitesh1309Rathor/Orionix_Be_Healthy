import { createHash, randomBytes } from "node:crypto";
import prisma from "../../lib/prisma.js";
import { config } from "../../config/env.js";
import { CartError } from "../cart.service.js";
import { hashPassword } from "./auth.service.js";

const lifetimeMs = 30 * 60 * 1000;
const digest = (token: string) => createHash("sha256").update(token).digest("hex");

export async function requestPasswordReset(email: string) {
  const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() }, select: { id: true, email: true } });
  if (!user) return;
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  if (!apiKey || !from) throw new Error("Password reset email service is not configured");

  const token = randomBytes(32).toString("hex");
  const tokenHash = digest(token);
  const expiresAt = new Date(Date.now() + lifetimeMs);
  // Limit requests per account as well as by IP, without exposing whether the account exists.
  const claimed = await prisma.$queryRaw<{ user_id: bigint }[]>`
    INSERT INTO "password_resets" ("user_id", "email", "token_hash", "expires_at", "created_at")
    VALUES (${user.id}, ${user.email}, ${tokenHash}, ${expiresAt}, NOW())
    ON CONFLICT ("user_id") DO UPDATE SET
      "email" = EXCLUDED."email", "token_hash" = EXCLUDED."token_hash",
      "expires_at" = EXCLUDED."expires_at", "created_at" = NOW()
    WHERE "password_resets"."created_at" <= NOW() - INTERVAL '1 minute'
    RETURNING "user_id"
  `;
  if (!claimed.length) return;

  const link = new URL("/reset-password", config.FRONTEND_URL);
  link.hash = token;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [user.email], subject: "Reset your Orionix password", text: `Open this link to reset your password:\n\n${link.toString()}\n\nThis link expires in 30 minutes and can be used once. If you didn't request a reset, ignore this email.` }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error("Password reset provider rejected the message");
  } catch (error) {
    await prisma.passwordReset.deleteMany({ where: { userId: user.id, tokenHash } });
    throw error;
  }
}

export async function resetPassword(token: string, password: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) throw new CartError(400, "This reset link is invalid or expired. Request a new one.");
  const tokenHash = digest(token);
  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    const record = await tx.passwordReset.findUnique({ where: { tokenHash } });
    if (!record || record.expiresAt <= new Date()) throw new CartError(400, "This reset link is invalid or expired. Request a new one.");
    const consumed = await tx.passwordReset.deleteMany({ where: { tokenHash, expiresAt: { gt: new Date() } } });
    if (consumed.count !== 1) throw new CartError(400, "This reset link is invalid or already used.");
    const updated = await tx.user.updateMany({ where: { id: record.userId, email: record.email }, data: { passwordHash } });
    if (updated.count !== 1) throw new CartError(400, "This reset link is invalid or expired. Request a new one.");
    await tx.session.deleteMany({ where: { userId: record.userId } });
  });
}
