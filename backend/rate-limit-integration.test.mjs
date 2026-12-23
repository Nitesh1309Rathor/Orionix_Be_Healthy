import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test from "node:test";
import "dotenv/config";

test("authentication limits are shared and atomic across simultaneous requests", { skip: process.env.RUN_DB_INTEGRATION !== "1" }, async () => {
  if (!new URL(process.env.DATABASE_URL).pathname.toLowerCase().includes("test")) throw new Error("Integration tests require a test database.");
  const prisma = (await import("./dist/lib/prisma.js")).default;
  const { limitAuthRequests } = await import("./dist/middlewares/rate-limit.middleware.js");
  const id = `test-${randomUUID()}`;
  const key = createHash("sha256").update(`user:${id}`).digest("hex");
  try {
    const results = await Promise.all(Array.from({ length: 25 }, async () => {
      const res = { locals: { user: { id } }, status(code) { this.code = code; return this; }, json() { return this; } };
      let nextCalled = false;
      await limitAuthRequests({ ip: "127.0.0.1" }, res, (error) => { if (error) throw error; nextCalled = true; });
      return nextCalled ? 200 : res.code;
    }));
    assert.equal(results.filter((status) => status === 200).length, 20);
    assert.equal(results.filter((status) => status === 429).length, 5);
  } finally {
    await prisma.$executeRaw`DELETE FROM "auth_rate_limits" WHERE "key" = ${key}`;
    await prisma.$disconnect();
  }
});
