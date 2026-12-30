import assert from "node:assert/strict";
import test from "node:test";
process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/test";
const prisma = (await import("./dist/lib/prisma.js")).default;
const { placeCodOrder, getCustomerOrder, updateOrderStatus, cancelCustomerOrder } = await import("./dist/services/order.service.js");
const { placeOrderSchema } = await import("./dist/lib/order.schema.js");
const { default: orderRouter } = await import("./dist/routes/order.route.js");

const requestId = "123e4567-e89b-42d3-a456-426614174000";
const input = { addressId: "3", requestId, items: [{ productId: "7", quantity: 2, pricePaise: 34900 }] };
const address = { id: 3n, userId: 1n, fullName: "Test", phone: "1234567890", line1: "Street", line2: null, city: "Delhi", state: "Delhi", postalCode: "110001", country: "India" };

function fakeDb() {
  let state = { stock: 5, cart: [{ productId: 7n, quantity: 2, product: { id: 7n, name: "Patch", sku: null, pricePaise: 34900, isActive: true, stock: 5 } }], order: null };
  const transaction = async (work) => {
    const local = structuredClone(state);
    const tx = {
      address: { findFirst: async ({ where }) => where.id === address.id && where.userId === address.userId ? address : null },
      cart: { findUnique: async ({ where }) => where.userId === 1n ? { id: 4n, items: local.cart } : null },
      product: { updateMany: async ({ where, data }) => { if (local.stock < where.stock.gte) return { count: 0 }; local.stock -= data.stock.decrement; return { count: 1 }; }, update: async ({ data }) => { local.stock += data.stock.increment; } },
      cartItem: { deleteMany: async () => { local.cart = []; } },
      payment: { updateMany: async () => ({ count: 1 }) },
      order: {
        findUnique: async () => local.order,
        create: async ({ data }) => { local.order = { id: 10n, ...data, items: data.items.create, payments: [data.payments.create], shipments: [] }; return local.order; },
        update: async ({ data }) => { local.order = { ...local.order, ...data }; return local.order; },
      },
    };
    const result = await work(tx);
    state = local;
    return result;
  };
  return { transaction, get state() { return state; } };
}

test("orders require authentication and reject duplicate cart inputs", () => {
  assert.equal(orderRouter.stack[0].handle.name, "requireAuth");
  assert.equal(placeOrderSchema.safeParse(input).success, true);
  assert.equal(placeOrderSchema.safeParse({ ...input, items: [...input.items, ...input.items] }).success, false);
});

test("COD order uses free delivery, consumes cart once and retries return the same order", async () => {
  const original = prisma.$transaction; const db = fakeDb(); prisma.$transaction = db.transaction;
  try {
    const first = await placeCodOrder(1n, "test@example.test", input);
    assert.equal(first.subtotalPaise, 69800); assert.equal(first.discountPaise, 5000); assert.equal(first.totalPaise, 64800); assert.equal(first.payments[0].amountPaise, 64800); assert.equal(first.shippingPaise, 0); assert.equal(first.paymentMethod, "COD");
    assert.equal(db.state.stock, 3); assert.equal(db.state.cart.length, 0);
    const retry = await placeCodOrder(1n, "test@example.test", input);
    assert.equal(retry.orderNumber, first.orderNumber); assert.equal(db.state.stock, 3);
    await assert.rejects(placeCodOrder(2n, "other@example.test", input));
  } finally { prisma.$transaction = original; }
});

test("rejects a changed price or someone else's address without changing stock", async () => {
  const original = prisma.$transaction; const db = fakeDb(); prisma.$transaction = db.transaction;
  try {
    await assert.rejects(placeCodOrder(1n, "test@example.test", { ...input, items: [{ ...input.items[0], pricePaise: 1 }] }));
    await assert.rejects(placeCodOrder(2n, "other@example.test", input));
    assert.equal(db.state.stock, 5); assert.equal(db.state.cart.length, 1); assert.equal(db.state.order, null);
  } finally { prisma.$transaction = original; }
});

test("cancelling once returns stock; repeated cancellation does not return it twice", async () => {
  const original = prisma.$transaction; const db = fakeDb(); prisma.$transaction = db.transaction;
  try {
    const order = await placeCodOrder(1n, "test@example.test", input);
    await updateOrderStatus(order.orderNumber, "CANCELLED");
    assert.equal(db.state.stock, 5);
    await updateOrderStatus(order.orderNumber, "CANCELLED");
    assert.equal(db.state.stock, 5);
    await assert.rejects(updateOrderStatus(order.orderNumber, "SHIPPED"));
  } finally { prisma.$transaction = original; }
});

test("customer order lookup is scoped to the signed-in user", async () => {
  const original = prisma.order.findFirst; let where;
  prisma.order.findFirst = async (query) => { where = query.where; return null; };
  try { await getCustomerOrder(42n, "ORX-TEST"); assert.deepEqual(where, { userId: 42n, orderNumber: "ORX-TEST" }); }
  finally { prisma.order.findFirst = original; }
});

test("only the owner can cancel an unshipped COD order and stock is restored once", async () => {
  const original = prisma.$transaction; const originalFind = prisma.order.findFirst; const db = fakeDb(); prisma.$transaction = db.transaction;
  prisma.order.findFirst = async ({ where }) => db.state.order?.userId === where.userId && db.state.order?.orderNumber === where.orderNumber ? db.state.order : null;
  try {
    const order = await placeCodOrder(1n, "test@example.test", input);
    await updateOrderStatus(order.orderNumber, "CONFIRMED");
    await assert.rejects(cancelCustomerOrder(2n, order.orderNumber), (error) => error.status === 404);
    assert.equal(db.state.stock, 3);
    assert.equal((await cancelCustomerOrder(1n, order.orderNumber)).status, "CANCELLED");
    await cancelCustomerOrder(1n, order.orderNumber);
    assert.equal(db.state.stock, 5);
    await assert.rejects(updateOrderStatus(order.orderNumber, "SHIPPED"));
  } finally { prisma.$transaction = original; prisma.order.findFirst = originalFind; }
});

test("a customer cannot cancel an order after shipment", async () => {
  const original = prisma.$transaction; const db = fakeDb(); prisma.$transaction = db.transaction;
  try {
    const order = await placeCodOrder(1n, "test@example.test", input);
    await updateOrderStatus(order.orderNumber, "CONFIRMED");
    await updateOrderStatus(order.orderNumber, "SHIPPED");
    await assert.rejects(cancelCustomerOrder(1n, order.orderNumber));
    assert.equal(db.state.stock, 3);
  } finally { prisma.$transaction = original; }
});

test("order creation blocks a guest cart that still needs merging", async () => {
  const { place } = await import("./dist/controller/order.controller.js");
  let status;
  const response = { locals: { user: { id: 1n, email: "test@example.test" } }, status(value) { status = value; return this; }, json(value) { return value; } };
  await place({ body: input, headers: { cookie: "guest_cart=example" } }, response, (error) => { throw error; });
  assert.equal(status, 409);
});

test("order placement rejects stock that changed before confirmation", async () => {
  const original = prisma.$transaction; const db = fakeDb(); prisma.$transaction = db.transaction;
  try {
    await assert.rejects(placeCodOrder(1n, "test@example.test", { ...input, items: [{ ...input.items[0], quantity: 3 }] }));
    assert.equal(db.state.stock, 5);
    assert.equal(db.state.order, null);
  } finally { prisma.$transaction = original; }
});

test("orders progress through the four stages and older processing orders remain shippable", async () => {
  const { statusSchema } = await import("./dist/lib/order.schema.js");
  assert.equal(statusSchema.safeParse({ status: "PROCESSING" }).success, false);
  const original = prisma.$transaction; const db = fakeDb(); prisma.$transaction = db.transaction;
  try {
    const order = await placeCodOrder(1n, "test@example.test", input);
    assert.equal(order.status, "PENDING");
    assert.equal((await updateOrderStatus(order.orderNumber, "CONFIRMED")).status, "CONFIRMED");
    assert.equal((await updateOrderStatus(order.orderNumber, "SHIPPED")).status, "SHIPPED");
    assert.equal((await updateOrderStatus(order.orderNumber, "DELIVERED")).status, "DELIVERED");
    db.state.order.status = "PROCESSING";
    assert.equal((await updateOrderStatus(order.orderNumber, "SHIPPED")).status, "SHIPPED");
  } finally { prisma.$transaction = original; }
});

test("admins can select a later stage directly without reopening terminal orders", async () => {
  const original = prisma.$transaction; const db = fakeDb(); prisma.$transaction = db.transaction;
  try {
    const order = await placeCodOrder(1n, "test@example.test", input);
    assert.equal((await updateOrderStatus(order.orderNumber, "DELIVERED")).status, "DELIVERED");
    await assert.rejects(updateOrderStatus(order.orderNumber, "SHIPPED"));
    await assert.rejects(updateOrderStatus(order.orderNumber, "CANCELLED"));
    assert.equal(db.state.stock, 3);
  } finally { prisma.$transaction = original; }
});
