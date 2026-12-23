import assert from "node:assert/strict";
import test from "node:test";
import { api, ApiError } from "./lib/api.ts";

test("authentication requests use the same-origin API and session cookies", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return new Response(JSON.stringify({ user: { id: "1", name: "Adi", email: "a@example.test", role: "CUSTOMER" } }), { status: 200 });
  };
  try {
    await api.login("a@example.test", "example-password");
    await api.me();
    await api.logout();
    assert.deepEqual(
      calls.map((call) => call.url),
      ["/api/auth/login", "/api/auth/me", "/api/auth/logout"],
    );
    assert.ok(calls.every((call) => call.options.credentials === "same-origin"));
    assert.equal(calls[0].options.method, "POST");
    assert.deepEqual(JSON.parse(calls[0].options.body), { email: "a@example.test", password: "example-password" });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("authentication failures expose their status", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ message: "Authentication required" }), { status: 401 });
  try {
    await assert.rejects(api.me(), (error) => error instanceof ApiError && error.status === 401);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("COD checkout preview sends the selected address without an invented delivery charge", async () => {
  const originalFetch = globalThis.fetch;
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({ items: [], subtotalPaise: 0, shippingPaise: null, totalPaise: null, orderPlacementEnabled: false, issues: [] }), { status: 200 });
  };
  try {
    await api.previewCheckout({ id: "9", fullName: "Test User", phone: "9999999999", line1: "Test street", line2: null, city: "Delhi", state: "Delhi", postalCode: "110001", country: "India" }, "test@example.test");
    assert.equal(request.url, "/api/checkout/preview");
    const body = JSON.parse(request.options.body);
    assert.equal(body.paymentMethod, "COD");
    assert.equal(body.customer.email, "test@example.test");
    assert.equal(body.address.line1, "Test street");
    assert.equal("shippingPaise" in body, false);
    assert.equal("id" in body.address, false);
  } finally { globalThis.fetch = originalFetch; }
});

test("COD order submission sends the reviewed items and idempotency key", async () => {
  const originalFetch = globalThis.fetch;
  let sent;
  globalThis.fetch = async (url, options) => {
    sent = { url, options };
    return new Response(JSON.stringify({ orderNumber: "ORX-TEST" }), { status: 201 });
  };
  try {
    await api.placeCodOrder("1", "123e4567-e89b-42d3-a456-426614174000", [{ productId: "2", quantity: 1, pricePaise: 34900 }]);
    assert.equal(sent.url, "/api/orders");
    assert.equal(sent.options.credentials, "same-origin");
    assert.deepEqual(JSON.parse(sent.options.body), { addressId: "1", requestId: "123e4567-e89b-42d3-a456-426614174000", items: [{ productId: "2", quantity: 1, pricePaise: 34900 }] });
  } finally { globalThis.fetch = originalFetch; }
});
