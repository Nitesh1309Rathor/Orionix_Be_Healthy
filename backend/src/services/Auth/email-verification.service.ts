import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import prisma from "../../lib/prisma.js";
import { CartError } from "../cart.service.js";

const expiryMs = 10 * 60 * 1000;
const resendDelayMs = 60 * 1000;
const sendingTimeoutMs = 30 * 1000;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const maxAttempts = 5;

function hashOtp(userId: bigint, otp: string) {
  const secret = process.env.EMAIL_OTP_SECRET;
  if (!secret || secret.length < 32) throw new CartError(503, "Email verification is not configured. Please contact support.");
  return createHmac("sha256", secret).update(`${userId}:${otp}`).digest("hex");
}

function providerError(status: number) {
  if (status === 401) return "Resend rejected the API key. Check RESEND_API_KEY and restart the backend.";
  if (status === 403) return "Resend rejected the sender or recipient. With the test sender, the recipient must match your Resend account email.";
  if (status === 422 || status === 400) return "Resend rejected the email details. Check RESEND_FROM and the recipient address.";
  if (status === 429) return "Resend's sending limit was reached. Please try again later.";
  return `The email provider could not send the message (HTTP ${status}). Please try again later.`;
}

export async function sendVerificationEmail(user: { id: bigint; email: string; emailVerifiedAt: Date | null }) {
  if (user.emailVerifiedAt) return;
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  if (!apiKey || !from) throw new CartError(503, "Email service is not configured. Please try again later.");

  const token = randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const otp = randomInt(0, 1000000).toString().padStart(6, "0");
  const otpHash = hashOtp(user.id, otp);
  const sendingAt = new Date();
  // Create a placeholder for first-time requests. Existing codes remain untouched.
  await prisma.emailVerification.upsert({
    where: { userId: user.id },
    create: { userId: user.id, tokenHash, createdAt: new Date(0), expiresAt: new Date(0) },
    update: {},
  });
  const claimed = await prisma.emailVerification.updateMany({
    where: {
      userId: user.id,
      createdAt: { lte: new Date(sendingAt.getTime() - resendDelayMs) },
      OR: [{ sendingAt: null }, { sendingAt: { lt: new Date(sendingAt.getTime() - sendingTimeoutMs) } }],
    },
    data: { sendingAt },
  });
  if (!claimed.count) throw new CartError(429, "A code was recently sent or is being sent. Please wait a minute and try again.");
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [user.email],
        subject: "Verify your Orionix email",
        text: `Your Orionix verification code is: ${otp}\n\nThis code expires in 10 minutes. If you did not request it, ignore this email.`,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new CartError(503, providerError(response.status));
    const activated = await prisma.emailVerification.updateMany({
      where: { userId: user.id, sendingAt, user: { email: user.email, emailVerifiedAt: null } },
      data: { tokenHash, otpHash, otpAttempts: 0, createdAt: new Date(), expiresAt: new Date(Date.now() + expiryMs), sendingAt: null },
    });
    if (!activated.count) throw new CartError(409, "Your account changed while the code was being sent. Please request another code.");
  } catch (error) {
    await prisma.emailVerification.updateMany({ where: { userId: user.id, sendingAt }, data: { sendingAt: null } });
    if (error instanceof CartError) throw error;
    throw new CartError(503, "Could not send or activate the code. Your previous code remains valid if it has not expired. Please try again.");
  }
}

export async function verifyEmailOtp(userId: bigint, otp: string) {
  if (!/^\d{6}$/.test(otp)) throw new CartError(400, "Enter the 6-digit verification code.");
  const otpHash = hashOtp(userId, otp);
  const result = await prisma.$transaction(async (tx) => {
    const record = await tx.emailVerification.findUnique({ where: { userId } });
    if (!record || !record.otpHash || record.expiresAt <= new Date()) return "expired";
    if (record.otpAttempts >= maxAttempts) return "locked";
    if (record.otpHash !== otpHash) {
      const attempted = await tx.emailVerification.updateMany({
        where: { userId, tokenHash: record.tokenHash, otpAttempts: { lt: maxAttempts }, expiresAt: { gt: new Date() } },
        data: { otpAttempts: { increment: 1 } },
      });
      return attempted.count ? "incorrect" : "expired";
    }
    const consumed = await tx.emailVerification.deleteMany({ where: { userId, otpHash, otpAttempts: { lt: maxAttempts }, expiresAt: { gt: new Date() } } });
    if (consumed.count !== 1) return "expired";
    await tx.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
    return "verified";
  });
  if (result === "locked") throw new CartError(429, "Too many incorrect attempts. Request a new code.");
  if (result === "incorrect") throw new CartError(400, "Incorrect code. Please try again.");
  if (result !== "verified") throw new CartError(400, "This code has expired or was already used. Request a new code.");
}

export async function verifyEmail(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) throw new CartError(400, "This verification link is invalid or expired.");
  const tokenHash = hashToken(token);
  return prisma.$transaction(async (tx) => {
    const record = await tx.emailVerification.findUnique({ where: { tokenHash } });
    if (!record || record.expiresAt <= new Date()) throw new CartError(400, "This verification link is invalid or expired. Sign in to request another one.");
    const consumed = await tx.emailVerification.deleteMany({ where: { tokenHash, expiresAt: { gt: new Date() } } });
    if (consumed.count !== 1) throw new CartError(400, "This verification link is invalid or already used.");
    await tx.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: new Date() } });
  });
}
