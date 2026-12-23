import assert from "node:assert/strict";
import test from "node:test";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/test";
const prisma = (await import("./dist/lib/prisma.js")).default;
const { verifyEmail, verifyEmailOtp, sendVerificationEmail } = await import("./dist/services/Auth/email-verification.service.js");
const { requireVerifiedEmail } = await import("./dist/middlewares/auth.middleware.js");
process.env.EMAIL_OTP_SECRET = "test-secret-for-email-otp-1234567890";

test("checkout requires a verified email", () => {
  let allowed = false;
  const res = {
    locals: { user: { emailVerifiedAt: null } },
    status(code) {
      this.code = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  requireVerifiedEmail({}, res, () => {
    allowed = true;
  });
  assert.equal(res.code, 403);
  assert.equal(allowed, false);
  res.locals.user.emailVerifiedAt = new Date();
  requireVerifiedEmail({}, res, () => {
    allowed = true;
  });
  assert.equal(allowed, true);
});

test("a verification link can be used once and updates its owner", async () => {
  const original = prisma.$transaction;
  let record = { userId: 5n, expiresAt: new Date(Date.now() + 60000) };
  let verifiedId;
  prisma.$transaction = async (work) =>
    work({
      emailVerification: {
        findUnique: async () => record,
        deleteMany: async () => {
          if (!record) return { count: 0 };
          record = null;
          return { count: 1 };
        },
      },
      user: {
        update: async ({ where }) => {
          verifiedId = where.id;
        },
      },
    });
  try {
    await verifyEmail("a".repeat(64));
    assert.equal(verifiedId, 5n);
    await assert.rejects(verifyEmail("a".repeat(64)));
    await assert.rejects(verifyEmail("bad-token"));
  } finally {
    prisma.$transaction = original;
  }
});

test("an expired verification link is rejected", async () => {
  const original = prisma.$transaction;
  prisma.$transaction = async (work) => work({ emailVerification: { findUnique: async () => ({ userId: 5n, expiresAt: new Date(0) }) } });
  try {
    await assert.rejects(verifyEmail("b".repeat(64)));
  } finally {
    prisma.$transaction = original;
  }
});

test("missing email configuration fails without claiming that a message was sent", async () => {
  const previous = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  try {
    await assert.rejects(sendVerificationEmail({ id: 1n, email: "person@example.com", emailVerifiedAt: null }), (error) => error.status === 503);
  } finally {
    if (previous !== undefined) process.env.RESEND_API_KEY = previous;
  }
});

test("verification mail goes to the account email and stores only an OTP hash", async () => {
  const originalFetch = globalThis.fetch;
  const originalFind = prisma.emailVerification.findUnique;
  const originalUpsert = prisma.emailVerification.upsert;
  const originalUpdate = prisma.emailVerification.updateMany;
  const previousKey = process.env.RESEND_API_KEY;
  const previousFrom = process.env.RESEND_FROM;
  let stored;
  let email;
  process.env.RESEND_API_KEY = "test-key";
  process.env.RESEND_FROM = "Orionix <onboarding@resend.dev>";
  prisma.emailVerification.findUnique = async () => null;
  prisma.emailVerification.upsert = async (query) => {
    return query.create;
  };
  prisma.emailVerification.updateMany = async (query) => { if (query.data.otpHash) stored = { userId: query.where.userId, ...query.data }; return { count: 1 }; };
  globalThis.fetch = async (_url, options) => {
    email = JSON.parse(options.body);
    return { ok: true };
  };
  try {
    await sendVerificationEmail({ id: 8n, email: "customer@example.test", emailVerifiedAt: null });
    assert.deepEqual(email.to, ["customer@example.test"]);
    const otp = email.text.match(/code is: (\d{6})/)?.[1];
    assert.ok(otp);
    assert.notEqual(stored.otpHash, otp);
    assert.equal(stored.userId, 8n);
  } finally {
    globalThis.fetch = originalFetch;
    prisma.emailVerification.findUnique = originalFind;
    prisma.emailVerification.upsert = originalUpsert;
    prisma.emailVerification.updateMany = originalUpdate;
    if (previousKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previousKey;
    if (previousFrom === undefined) delete process.env.RESEND_FROM;
    else process.env.RESEND_FROM = previousFrom;
  }
});

test("an OTP is bound to the user, limited to five guesses and accepted only once", async () => {
  const { createHmac } = await import("node:crypto");
  const original = prisma.$transaction;
  const code = "123456";
  let record = { userId: 8n, tokenHash: "old-token-hash", otpHash: createHmac("sha256", process.env.EMAIL_OTP_SECRET).update(`8:${code}`).digest("hex"), otpAttempts: 0, expiresAt: new Date(Date.now() + 60000) };
  let verified = false;
  prisma.$transaction = async (work) => work({
    emailVerification: {
      findUnique: async ({ where }) => where.userId === 8n ? record : null,
      updateMany: async () => { if (!record || record.otpAttempts >= 5) return { count: 0 }; record.otpAttempts++; return { count: 1 }; },
      deleteMany: async ({ where }) => { if (!record || record.otpHash !== where.otpHash || record.otpAttempts >= 5) return { count: 0 }; record = null; return { count: 1 }; },
    },
    user: { update: async ({ where }) => { assert.equal(where.id, 8n); verified = true; } },
  });
  try {
    await assert.rejects(verifyEmailOtp(9n, code));
    for (let i = 0; i < 5; i++) await assert.rejects(verifyEmailOtp(8n, "000000"));
    await assert.rejects(verifyEmailOtp(8n, code), (error) => error.status === 429);
    record.otpAttempts = 0;
    await verifyEmailOtp(8n, code);
    assert.equal(verified, true);
    await assert.rejects(verifyEmailOtp(8n, code));
  } finally { prisma.$transaction = original; }
});

test("a rejected Resend request explains the restriction and releases the send lock", async () => {
  const originalFetch = globalThis.fetch;
  const originalFind = prisma.emailVerification.findUnique;
  const originalUpsert = prisma.emailVerification.upsert;
  const originalUpdate = prisma.emailVerification.updateMany;
  const previousKey = process.env.RESEND_API_KEY;
  const previousFrom = process.env.RESEND_FROM;
  let removed = false;
  process.env.RESEND_API_KEY = "test-key";
  process.env.RESEND_FROM = "Orionix <onboarding@resend.dev>";
  prisma.emailVerification.findUnique = async () => null;
  prisma.emailVerification.upsert = async () => ({});
  prisma.emailVerification.updateMany = async (query) => {
    if (query.data.sendingAt === null) removed = true;
    return { count: 1 };
  };
  globalThis.fetch = async () => ({ ok: false, status: 403 });
  try {
    await assert.rejects(
      sendVerificationEmail({ id: 8n, email: "customer@example.test", emailVerifiedAt: null }),
      (error) => error.status === 503 && error.message.includes("Resend account email"),
    );
    assert.equal(removed, true);
  } finally {
    globalThis.fetch = originalFetch;
    prisma.emailVerification.findUnique = originalFind;
    prisma.emailVerification.upsert = originalUpsert;
    prisma.emailVerification.updateMany = originalUpdate;
    if (previousKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previousKey;
    if (previousFrom === undefined) delete process.env.RESEND_FROM;
    else process.env.RESEND_FROM = previousFrom;
  }
});
