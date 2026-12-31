import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const db = new URL(process.env.DATABASE_URL || "postgresql://invalid/invalid");
if (!["127.0.0.1", "localhost"].includes(db.hostname) || db.pathname !== "/orionix_welcome_test") {
  throw new Error("Use the isolated local orionix_welcome_test database.");
}
process.env.PHONEPE_ENABLED = "false";
process.env.SHIPROCKET_ENABLED = "false";
const prisma = (await import("./dist/lib/prisma.js")).default;
const { placeOrder, updateOrderStatus } = await import("./dist/services/order.service.js");
const { reconcilePhonepe, recoverPhonepePayment, releaseReviewedPhonepePayment, phonepeEnabled, phonepeCheckInterval, getPhonepeCheckoutUrl } = await import("./dist/services/phonepe.service.js");
const { ResourceNotFound } = await import("@phonepe-pg/pg-sdk-node");
const { buildPreview } = await import("./dist/services/checkout.service.js");

async function fixture() {
  const key = randomUUID();
  const user = await prisma.user.create({ data: { name: "PhonePe test", email: `phonepe-${key}@example.test`, passwordHash: "unused", emailVerifiedAt: new Date() } });
  const address = await prisma.address.create({ data: { userId: user.id, fullName: "Test", phone: "9999999999", line1: "Test street", city: "Delhi", state: "Delhi", postalCode: "110059", country: "India" } });
  const product = await prisma.product.create({ data: { name: "Test product", slug: `phonepe-${key}`, pricePaise: 44900, stock: 5, isActive: true } });
  const cart = await prisma.cart.create({ data: { userId: user.id, items: { create: { productId: product.id, quantity: 1 } } } });
  const input = { addressId: String(address.id), requestId: randomUUID(), items: [{ productId: String(product.id), quantity: 1, pricePaise: 44900 }] };
  const order = await placeOrder(user.id, user.email, input, "ONLINE");
  return { user, product, cart, input, order };
}

test("online preview includes the same welcome discount and is disabled without credentials", () => {
  const result = buildPreview({ items: [{ product: { id: 1n, isActive: true }, quantity: 1, available: true }], subtotalPaise: 44900 }, "ONLINE");
  assert.equal(phonepeEnabled(), false);
  assert.equal(result.discountPaise, 5000);
  assert.equal(result.totalPaise, 39900);
  assert.equal(result.orderPlacementEnabled, false);
});

test("pending payments use the PhonePe reconciliation intervals", () => {
  assert.deepEqual([22_000, 52_000, 112_000, 172_000, 232_000].map(phonepeCheckInterval), [3000, 6000, 10000, 30000, 60000]);
});

test("verified payment is idempotent and clears only the purchased bag after success", async () => {
  const { user, product, cart, input, order } = await fixture();
  assert.equal(order.totalPaise, 39900);
  assert.equal((await placeOrder(user.id, user.email, input, "ONLINE")).id, order.id);
  assert.equal(await prisma.adminOrderNotification.count({ where: { orderId: order.id } }), 0);
  assert.equal(await prisma.cartItem.count({ where: { cartId: cart.id } }), 1);
  await assert.rejects(updateOrderStatus(order.orderNumber, "CONFIRMED"));
  await assert.rejects(reconcilePhonepe(input.requestId, async () => ({ state: "COMPLETED", amount: 1 })));
  assert.equal(await reconcilePhonepe(input.requestId, async () => ({ state: "PENDING", amount: 39900 })), "PENDING");
  const status = async () => ({ state: "COMPLETED", amount: 39900, merchantOrderId: input.requestId, paymentDetails: [{ transactionId: randomUUID() }] });
  const results = await Promise.all([reconcilePhonepe(input.requestId, status), reconcilePhonepe(input.requestId, status)]);
  assert.deepEqual(results, ["PAID", "PAID"]);
  assert.equal(await prisma.adminOrderNotification.count({ where: { orderId: order.id } }), 1);
  assert.equal(await prisma.cartItem.count({ where: { cartId: cart.id } }), 0);
  assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock, 4);
  assert.equal((await updateOrderStatus(order.orderNumber, "CONFIRMED")).status, "CONFIRMED");
});

test("terminal failure returns stock once and keeps the bag", async () => {
  const { product, cart, input, order } = await fixture();
  const failed = async () => ({ state: "FAILED", amount: 39900 });
  assert.equal(await reconcilePhonepe(input.requestId, failed), "FAILED");
  assert.equal(await reconcilePhonepe(input.requestId, failed), "FAILED");
  assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock, 5);
  assert.equal((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status, "CANCELLED");
  assert.equal(await prisma.cartItem.count({ where: { cartId: cart.id } }), 1);
  assert.equal(await prisma.adminOrderNotification.count({ where: { orderId: order.id } }), 0);
});

test("an active initiation lease prevents another gateway request", async () => {
  const { order } = await fixture();
  const payment = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } });
  await prisma.payment.update({ where: { id: payment.id }, data: { initiationLeaseUntil: new Date(Date.now() + 120000) } });
  await assert.rejects(getPhonepeCheckoutUrl(payment.id, payment.providerOrderId, payment.amountPaise), /already being started/);
  assert.equal((await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).checkoutUrl, null);
});

test("a mismatched order total cannot be reconciled as paid", async () => {
  const { order, input } = await fixture();
  await prisma.order.update({ where: { id: order.id }, data: { subtotalPaise: 44901, totalPaise: 39901 } });
  await assert.rejects(reconcilePhonepe(input.requestId, async () => ({ state: "COMPLETED", amount: 39900 })), /did not match/);
  assert.equal((await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } })).status, "PENDING");
});
test("an expired unstarted payment releases stock once under concurrent recovery", async () => {
  const { order, product, input } = await fixture();
  const payment = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } });
  await prisma.payment.update({ where: { id: payment.id }, data: { createdAt: new Date(Date.now() - 16 * 60_000) } });
  await assert.rejects(getPhonepeCheckoutUrl(payment.id, input.requestId, payment.amountPaise), /start window has expired/);
  const results = await Promise.allSettled([recoverPhonepePayment(payment.id), recoverPhonepePayment(payment.id)]);
  assert.ok(results.some(result => result.status === "fulfilled" && result.value.status === "CANCELLED"));
  await recoverPhonepePayment(payment.id);
  assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock, 5);
  assert.equal((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status, "CANCELLED");
});

test("an uncertain initiation remains reserved on 404 and can settle after a late success", async () => {
  const { order, product, input } = await fixture();
  const payment = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } });
  await prisma.payment.update({ where: { id: payment.id }, data: {
    createdAt: new Date(Date.now() - 31 * 60_000), initiationLeaseUntil: new Date(Date.now() - 20 * 60_000),
  } });
  const result = await recoverPhonepePayment(payment.id, async () => { throw new ResourceNotFound("missing", 404); });
  assert.equal(result.needsReview, true);
  const pending = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
  assert.equal(pending.status, "PENDING");
  assert.equal(pending.recoveryReason, "GATEWAY_ORDER_NOT_FOUND");
  assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock, 4);
  await recoverPhonepePayment(payment.id, id => reconcilePhonepe(id, async () => ({ state: "COMPLETED", amount: 39900, merchantOrderId: input.requestId })));
  const paid = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
  assert.equal(paid.status, "PAID");
  assert.equal(paid.recoveryReason, null);
  assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock, 4);
});

test("gateway outages never release an initiated reservation", async () => {
  const { order, product } = await fixture();
  const payment = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } });
  await prisma.payment.update({ where: { id: payment.id }, data: {
    createdAt: new Date(Date.now() - 31 * 60_000), initiationLeaseUntil: new Date(),
  } });
  await recoverPhonepePayment(payment.id, async () => { throw new Error("timeout"); });
  const pending = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
  assert.equal(pending.status, "PENDING");
  assert.equal(pending.recoveryReason, "GATEWAY_STATUS_UNAVAILABLE");
  assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock, 4);
});

test("reviewed release requires an old initiation and a fresh gateway 404", async () => {
  const { order, product } = await fixture();
  const payment = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } });
  const missing = async () => { throw new ResourceNotFound("missing", 404); };
  await assert.rejects(releaseReviewedPhonepePayment(payment.id, 1n, missing));
  await prisma.payment.update({ where: { id: payment.id }, data: { initiationLeaseUntil: new Date(Date.now() - 3 * 60 * 60_000) } });
  await assert.rejects(releaseReviewedPhonepePayment(payment.id, 1n, async () => "PENDING"));
  await assert.rejects(releaseReviewedPhonepePayment(payment.id, 1n, async () => { throw new Error("timeout"); }));
  assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock, 4);
  await releaseReviewedPhonepePayment(payment.id, 1n, missing);
  await assert.rejects(releaseReviewedPhonepePayment(payment.id, 1n, missing));
  const released = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
  assert.equal(released.status, "CANCELLED");
  assert.match(released.recoveryReason, /^MANUAL_RELEASE_BY_ADMIN_1_/);
  assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock, 5);
});

test.after(async () => prisma.$disconnect());
