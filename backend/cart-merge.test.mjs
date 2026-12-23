import assert from "node:assert/strict";
import test from "node:test";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/test";
const prisma = (await import("./dist/lib/prisma.js")).default;
const { mergeGuestCart, CartError } = await import("./dist/services/cart.service.js");

function item(cartId, quantity, stock = 5) {
  return {
    id: cartId * 10n,
    cartId,
    productId: 1n,
    quantity,
    product: { id: 1n, name: "Knee Patch", slug: "knee-patch", isActive: true, stock, pricePaise: 34900 },
  };
}

function mockTransaction(guestQuantity, accountQuantity, stock = 5) {
  const state = { guest: { id: 1n, items: [item(1n, guestQuantity, stock)] }, account: { id: 2n, items: [item(2n, accountQuantity, stock)] }, writes: 0 };
  const tx = {
    cart: {
      findFirst: async () => state.guest,
      findUnique: async () => state.account,
      delete: async () => { state.writes++; state.guest = null; },
    },
    cartItem: {
      upsert: async ({ update }) => { state.writes++; state.account.items[0].quantity = update.quantity; },
      findMany: async () => state.account.items,
    },
  };
  return { state, tx };
}

test("merge adds matching quantities and retries do not add them twice", async () => {
  const original = prisma.$transaction;
  const { state, tx } = mockTransaction(2, 1);
  prisma.$transaction = async (work) => work(tx);
  try {
    const first = await mergeGuestCart(5n, "a".repeat(64));
    assert.equal(first.merged, true);
    assert.equal(first.cart.items[0].quantity, 3);
    assert.equal(first.cart.subtotalPaise, 104700);
    const second = await mergeGuestCart(5n, "a".repeat(64));
    assert.equal(second.merged, false);
    assert.equal(second.cart.items[0].quantity, 3);
  } finally { prisma.$transaction = original; }
});

test("insufficient combined stock does not write either cart", async () => {
  const original = prisma.$transaction;
  const { state, tx } = mockTransaction(4, 2, 5);
  prisma.$transaction = async (work) => work(tx);
  try {
    await assert.rejects(mergeGuestCart(5n, "a".repeat(64)), (error) => error instanceof CartError && error.status === 409);
    assert.equal(state.writes, 0);
    assert.equal(state.account.items[0].quantity, 2);
    assert.equal(state.guest.items[0].quantity, 4);
  } finally { prisma.$transaction = original; }
});
