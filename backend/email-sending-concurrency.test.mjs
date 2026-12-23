import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import test from "node:test";
import "dotenv/config";

test("OTP sends serialize and a failed resend preserves the previous code", { skip: process.env.RUN_DB_INTEGRATION !== "1" }, async () => {
  if (!new URL(process.env.DATABASE_URL).pathname.toLowerCase().includes("test")) throw new Error("Integration tests require a test database.");
  const prisma = (await import("./dist/lib/prisma.js")).default;
  const { sendVerificationEmail, verifyEmailOtp } = await import("./dist/services/Auth/email-verification.service.js");
  const oldFetch = globalThis.fetch;
  const oldKey = process.env.RESEND_API_KEY;
  const oldFrom = process.env.RESEND_FROM;
  let user;
  try {
    process.env.RESEND_API_KEY = "test-only";
    process.env.RESEND_FROM = "Orionix <onboarding@resend.dev>";
    user = await prisma.user.create({ data: { name: "OTP integration test", email: `otp-test-${randomBytes(8).toString("hex")}@example.invalid`, passwordHash: "test-only" } });
    const oldCode = "123456";
    await prisma.emailVerification.create({ data: {
      userId: user.id, tokenHash: randomBytes(32).toString("hex"),
      otpHash: createHmac("sha256", process.env.EMAIL_OTP_SECRET).update(`${user.id}:${oldCode}`).digest("hex"),
      createdAt: new Date(Date.now() - 120000), expiresAt: new Date(Date.now() + 300000),
    } });
    let startSend;
    const started = new Promise((resolve) => { startSend = resolve; });
    let releaseSend;
    const release = new Promise((resolve) => { releaseSend = resolve; });
    globalThis.fetch = async () => { startSend(); await release; return { ok: false, status: 503 }; };
    const first = sendVerificationEmail(user).then(() => null, (error) => error);
    await started;
    await assert.rejects(sendVerificationEmail(user), (error) => error.status === 429);
    releaseSend();
    assert.ok(await first);
    await verifyEmailOtp(user.id, oldCode);
    assert.ok((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).emailVerifiedAt);
    await prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: null } });
    let sentCode;
    globalThis.fetch = async (_url, options) => {
      sentCode = JSON.parse(options.body).text.match(/code is: (\d{6})/)?.[1];
      return { ok: true };
    };
    await sendVerificationEmail(user);
    assert.ok(sentCode);
    await verifyEmailOtp(user.id, sentCode);
    assert.ok((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).emailVerifiedAt);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = oldKey;
    if (oldFrom === undefined) delete process.env.RESEND_FROM; else process.env.RESEND_FROM = oldFrom;
    if (user) await prisma.user.delete({ where: { id: user.id } });
    await prisma.$disconnect();
  }
});
