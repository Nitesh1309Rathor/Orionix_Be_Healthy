import assert from "node:assert/strict";
import test from "node:test";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/test";
const prisma = (await import("./dist/lib/prisma.js")).default;
const { hashPassword, changeUnverifiedEmail } = await import("./dist/services/Auth/auth.service.js");

test("correcting an unverified email requires the password and removes old verification links", async () => {
  const oldFind = prisma.user.findUnique;
  const oldTransaction = prisma.$transaction;
  const passwordHash = await hashPassword("correct-password");
  const current = { id: 5n, email: "wrong@example.com", role: "CUSTOMER", emailVerifiedAt: null, passwordHash };
  let savedEmail;
  let removedTokens = false;
  let removedResets = false;
  prisma.user.findUnique = async () => current;
  prisma.$transaction = async (work) => work({
    user: {
      updateMany: async ({ data, where }) => { assert.equal(where.emailVerifiedAt, null); savedEmail = data.email; return { count: 1 }; },
      findUniqueOrThrow: async () => ({ id: 5n, email: savedEmail }),
    },
    emailVerification: { deleteMany: async ({ where }) => { assert.equal(where.userId, 5n); removedTokens = true; } },
    passwordReset: { deleteMany: async ({ where }) => { assert.equal(where.userId, 5n); removedResets = true; } },
  });
  try {
    await assert.rejects(changeUnverifiedEmail(5n, "real@example.com", "wrong-password"));
    assert.equal(savedEmail, undefined);
    const result = await changeUnverifiedEmail(5n, " REAL@example.com ", "correct-password");
    assert.equal(result.email, "real@example.com");
    assert.equal(removedTokens, true);
    assert.equal(removedResets, true);
    current.emailVerifiedAt = new Date();
    await assert.rejects(changeUnverifiedEmail(5n, "other@example.com", "correct-password"));
  } finally { prisma.user.findUnique = oldFind; prisma.$transaction = oldTransaction; }
});
