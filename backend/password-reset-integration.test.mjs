import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import "dotenv/config";

test("password reset is account-bound, expires, is single use, and revokes sessions", { skip: process.env.RUN_DB_INTEGRATION !== "1" }, async () => {
  if (!new URL(process.env.DATABASE_URL).pathname.toLowerCase().includes("test")) throw new Error("Integration tests require a test database.");
  const prisma = (await import("./dist/lib/prisma.js")).default;
  const { hashPassword, verifyPassword } = await import("./dist/services/Auth/auth.service.js");
  const { requestPasswordReset, resetPassword } = await import("./dist/services/Auth/password-reset.service.js");
  const oldFetch = globalThis.fetch;
  const oldKey = process.env.RESEND_API_KEY;
  const oldFrom = process.env.RESEND_FROM;
  let user;
  try {
    process.env.RESEND_API_KEY = "test-only";
    process.env.RESEND_FROM = "Orionix <onboarding@resend.dev>";
    user = await prisma.user.create({ data: { name: "Reset test", email: `reset-${randomBytes(8).toString("hex")}@example.invalid`, passwordHash: await hashPassword("previous-password") } });
    await prisma.session.create({ data: { userId: user.id, tokenHash: randomBytes(32).toString("hex"), expiresAt: new Date(Date.now() + 60000) } });
    let token;
    let sends = 0;
    globalThis.fetch = async (_url, options) => {
      sends++;
      const body = JSON.parse(options.body);
      assert.deepEqual(body.to, [user.email]);
      token = body.text.match(/#([a-f0-9]{64})/)?.[1];
      return { ok: true };
    };
    await requestPasswordReset("missing@example.invalid");
    assert.equal(sends, 0);
    await requestPasswordReset(user.email);
    assert.ok(token);
    await requestPasswordReset(user.email);
    assert.equal(sends, 1);
    await resetPassword(token, "my-new-password-123");
    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    assert.equal(await verifyPassword("my-new-password-123", updated.passwordHash), true);
    assert.equal(await prisma.session.count({ where: { userId: user.id } }), 0);
    await assert.rejects(resetPassword(token, "another-password-123"));
    await requestPasswordReset(user.email);
    await prisma.passwordReset.update({ where: { userId: user.id }, data: { expiresAt: new Date(0) } });
    await assert.rejects(resetPassword(token, "another-password-123"));
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = oldKey;
    if (oldFrom === undefined) delete process.env.RESEND_FROM; else process.env.RESEND_FROM = oldFrom;
    if (user) await prisma.user.delete({ where: { id: user.id } });
    await prisma.$disconnect();
  }
});
