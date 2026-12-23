import assert from "node:assert/strict";
import test from "node:test";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/test";
const prisma = (await import("./dist/lib/prisma.js")).default;
const { addressSchema } = await import("./dist/lib/address.schema.js");
const { listAddresses, createAddress } = await import("./dist/services/address.service.js");
const { default: addressRouter } = await import("./dist/routes/address.route.js");
const { default: checkoutRouter } = await import("./dist/routes/checkout.route.js");

const address = { fullName: "Test User", phone: "9999999999", line1: "Test street", city: "Delhi", state: "Delhi", postalCode: "110001", country: "India" };

test("addresses and checkout require a signed-in user", async () => {
  for (const router of [addressRouter, checkoutRouter]) {
    assert.equal(router.stack[0].handle.name, "requireAuth");
    let status;
    const response = { status(value) { status = value; return this; }, json(value) { return value; } };
    await router.stack[0].handle({ headers: {} }, response, () => { throw new Error("Unauthenticated request continued"); });
    assert.equal(status, 401);
  }
});

test("address input cannot include another user ID", () => {
  assert.equal(addressSchema.safeParse(address).success, true);
  assert.equal(addressSchema.safeParse({ ...address, userId: "2" }).success, false);
  assert.equal(addressSchema.safeParse({ ...address, line1: "" }).success, false);
});

test("address reads and writes are scoped to the signed-in user", async () => {
  const originalFind = prisma.address.findMany;
  const originalCreate = prisma.address.create;
  let query;
  prisma.address.findMany = async (input) => { query = input; return []; };
  prisma.address.create = async (input) => { query = input; return input.data; };
  try {
    await listAddresses(42n);
    assert.deepEqual(query.where, { userId: 42n });
    await createAddress(42n, address);
    assert.equal(query.data.userId, 42n);
    assert.equal(query.data.line1, address.line1);
  } finally { prisma.address.findMany = originalFind; prisma.address.create = originalCreate; }
});
