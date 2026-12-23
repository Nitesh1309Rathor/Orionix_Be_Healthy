import assert from "node:assert/strict";
import test from "node:test";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/test";
const prisma = (await import("./dist/lib/prisma.js")).default;
const { requireCustomer } = await import("./dist/middlewares/auth.middleware.js");
const { resolveCartOwner } = await import("./dist/middlewares/cart.middleware.js");

function response(user) {
  return { locals: { user }, code: null, status(code) { this.code = code; return this; }, json(value) { this.body = value; return this; } };
}

test("customer routes allow customer accounts and reject admin accounts", () => {
  let continued = false;
  const admin = response({ role: "ADMIN" });
  requireCustomer({}, admin, () => { continued = true; });
  assert.equal(admin.code, 403);
  assert.equal(continued, false);
  const customer = response({ role: "CUSTOMER" });
  requireCustomer({}, customer, () => { continued = true; });
  assert.equal(continued, true);
});

test("admin sessions cannot use a personal cart, while guest carts remain available", async () => {
  const original = prisma.session.findUnique;
  prisma.session.findUnique = async () => ({ userId: 1n, user: { role: "ADMIN" }, expiresAt: new Date(Date.now() + 60000) });
  try {
    let continued = false;
    const admin = response();
    await resolveCartOwner({ headers: { cookie: `session=${"a".repeat(64)}` } }, admin, () => { continued = true; });
    assert.equal(admin.code, 403);
    assert.equal(continued, false);
    const guest = response();
    await resolveCartOwner({ headers: { cookie: "guest_cart=guest-token" } }, guest, () => { continued = true; });
    assert.equal(continued, true);
    assert.equal(guest.locals.cartOwner.guestToken, "guest-token");
  } finally { prisma.session.findUnique = original; }
});
