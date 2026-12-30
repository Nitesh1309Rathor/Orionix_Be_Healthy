import assert from "node:assert/strict";
import test from "node:test";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/test";

const { checkoutPreviewSchema } = await import("./dist/lib/checkout.schema.js");
const { buildPreview } = await import("./dist/services/checkout.service.js");
const { addressSchema } = await import("./dist/lib/address.schema.js");

const details = {
  paymentMethod: "COD",
  customer: { name: "Adi", phone: "1234567890" },
  address: { line1: "123 Main Road", city: "Ranchi", state: "Jharkhand", postalCode: "834001", country: "India" },
};

const item = {
  product: { id: 1n, name: "Knee Patch", slug: "knee-patch", pricePaise: 34900, stock: 2, isActive: true },
  quantity: 1,
  lineTotalPaise: 34900,
  available: true,
};

test("validates checkout details and rejects invalid or unexpected fields", () => {
  assert.equal(checkoutPreviewSchema.safeParse(details).success, true);
  assert.equal(checkoutPreviewSchema.safeParse({ ...details, paymentMethod: "CASH" }).success, false);
  assert.equal(checkoutPreviewSchema.safeParse({ ...details, totalPaise: 1 }).success, false);
  assert.equal(checkoutPreviewSchema.safeParse({ ...details, address: { ...details.address, city: " " } }).success, false);
});

test("validates Indian phone and PIN format while allowing +91", () => {
  const address = { fullName: "Test", phone: "+91 98765 43210", line1: "Street", city: "Delhi", state: "Delhi", postalCode: "110001", country: "India" };
  assert.equal(addressSchema.safeParse(address).success, true);
  assert.equal(addressSchema.safeParse({ ...address, phone: "abc" }).success, false);
  assert.equal(addressSchema.safeParse({ ...address, postalCode: "123" }).success, false);
  assert.equal(checkoutPreviewSchema.safeParse({ ...details, address: { ...details.address, postalCode: "123" } }).success, false);
});

test("uses free delivery for valid COD orders", () => {
  const result = buildPreview({ items: [item], subtotalPaise: 34900 }, "COD");
  assert.equal(result.subtotalPaise, 34900);
  assert.equal(result.orderPlacementEnabled, true);
  assert.equal(result.shippingPaise, 0);
  assert.equal(result.discountPaise, 5000);
  assert.equal(result.totalPaise, 29900);
});

test("applies the welcome offer once per order without making the total negative", () => {
  assert.equal(buildPreview({ items: [item], subtotalPaise: 69800 }, "COD").totalPaise, 64800);
  assert.equal(buildPreview({ items: [item], subtotalPaise: 1000 }, "COD").totalPaise, 0);
  assert.equal(buildPreview({ items: [], subtotalPaise: 0 }, "COD").discountPaise, 0);
});

test("identifies empty, unavailable, and online-payment cases", () => {
  const empty = buildPreview({ items: [], subtotalPaise: 0 }, "COD");
  assert.ok(empty.issues.includes("CART_EMPTY"));
  const unavailable = { ...item, available: false, product: { ...item.product, stock: 0 } };
  const result = buildPreview({ items: [unavailable], subtotalPaise: 34900 }, "ONLINE");
  assert.ok(result.issues.includes("CART_ITEMS_UNAVAILABLE"));
  assert.ok(result.issues.includes("ONLINE_PAYMENT_NOT_CONFIGURED"));
  assert.equal(result.unavailableItems[0].reason, "INSUFFICIENT_STOCK");
});
