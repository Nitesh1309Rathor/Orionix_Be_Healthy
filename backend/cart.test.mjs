import assert from "node:assert/strict";
import test from "node:test";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/test";

const { addItemSchema, productIdSchema, updateItemSchema } = await import("./dist/lib/cart.schema.js");
const { checkOrigin } = await import("./dist/middlewares/origin.middleware.js");
const prisma = (await import("./dist/lib/prisma.js")).default;
const { addItem, getCart, CartError } = await import("./dist/services/cart.service.js");

test("validates product IDs and quantities without losing integer precision", () => {
  assert.equal(addItemSchema.safeParse({ productId: "1", quantity: 2 }).success, true);
  assert.equal(addItemSchema.safeParse({ productId: 1, quantity: 2 }).success, false);
  assert.equal(productIdSchema.safeParse("9223372036854775808").success, false);
  assert.equal(productIdSchema.safeParse("abc").success, false);
  assert.equal(updateItemSchema.safeParse({ quantity: 0 }).success, false);
  assert.equal(updateItemSchema.safeParse({ quantity: 101 }).success, false);
});

test("requires an allowed origin when a guest cart cookie is sent", () => {
  let responseStatus;
  let continued = false;
  const req = { method: "POST", headers: { cookie: "guest_cart=example" }, get: () => undefined };
  const res = { status(code) { responseStatus = code; return this; }, json() { return this; } };
  checkOrigin(req, res, () => { continued = true; });
  assert.equal(responseStatus, 403);
  assert.equal(continued, false);
});

test("rejects an unavailable product and insufficient stock before writing cart items", async () => {
  const original = prisma.$transaction;
  let product = { id: 1n, isActive: false, stock: 10 };
  let wroteItem = false;
  const tx = {
    product: { findUnique: async () => product },
    cart: { findFirst: async () => ({ id: 2n }) },
    cartItem: {
      findUnique: async () => null,
      upsert: async () => { wroteItem = true; },
    },
  };
  prisma.$transaction = async (work) => work(tx);
  try {
    await assert.rejects(addItem({ userId: 1n }, 1n, 1), (error) => error instanceof CartError && error.status === 404);
    product = { id: 1n, isActive: true, stock: 1 };
    await assert.rejects(addItem({ userId: 1n }, 1n, 2), (error) => error instanceof CartError && error.status === 409);
    assert.equal(wroteItem, false);
  } finally {
    prisma.$transaction = original;
  }
});



test("returns the first product image and pack details in the cart", async () => {
  const original = prisma.cart.findFirst;
  const image = { url: "/products/nasal-strips/1.webp", altText: "Nasal strips" };
  prisma.cart.findFirst = async (query) => {
    assert.equal(query.include.items.include.product.select.compareAtPaise, true);
    assert.deepEqual(query.include.items.include.product.select.images, {
      orderBy: { position: "asc" }, take: 1, select: { url: true, altText: true },
    });
    return { items: [{ quantity: 2, product: { id: 1n, name: "Nasal strips", slug: "nasal-strips", pricePaise: 34900, stock: 5, isActive: true, packDetails: "6 strips", images: [image] } }] };
  };
  try {
    const cart = await getCart({ userId: 1n });
    assert.deepEqual(cart.items[0].product.images, [image]);
    assert.equal(cart.items[0].product.packDetails, "6 strips");
    assert.equal(cart.subtotalPaise, 69800);
  } finally {
    prisma.cart.findFirst = original;
  }
});
