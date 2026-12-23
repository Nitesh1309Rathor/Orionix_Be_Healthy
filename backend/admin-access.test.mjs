import assert from "node:assert/strict";
import test from "node:test";
import { requireAdmin } from "./dist/middlewares/auth.middleware.js";
import { productSchema } from "./dist/lib/catalogue.schema.js";

test("admin authorization rejects customers and permits admins", () => {
  let status;
  let nextCalled = false;
  const res = { locals: { user: { role: "CUSTOMER" } }, status(value) { status = value; return this; }, json(value) { return value; } };
  requireAdmin({}, res, () => { nextCalled = true; });
  assert.equal(status, 403);
  assert.equal(nextCalled, false);
  res.locals.user.role = "ADMIN";
  requireAdmin({}, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
});

test("partial inventory updates do not reset visibility or other fields", () => {
  assert.deepEqual(productSchema.partial().parse({ stock: 5 }), { stock: 5 });
  assert.equal(productSchema.partial().safeParse({ stock: -1 }).success, false);
  assert.equal(productSchema.partial().safeParse({ role: "ADMIN" }).success, false);
});
