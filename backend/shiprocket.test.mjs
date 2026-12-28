import test from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_URL ||= "postgresql://test:test@localhost:5432/test";
process.env.SHIPROCKET_ENABLED = "true";
process.env.SHIPROCKET_EMAIL = "api@example.com";
process.env.SHIPROCKET_PASSWORD = "test-password";
process.env.SHIPROCKET_PICKUP_LOCATION = "Test";

const { parcelSchema } = await import("./dist/lib/shipping.schema.js");
const { orderStageForShipment } = await import("./dist/services/shipping.service.js");
const { shiprocketCall } = await import("./dist/services/shiprocket-client.js");
const { webhookAuthResult } = await import("./dist/lib/webhook-auth.js");
const { providerOrderIsCancelled } = await import("./dist/services/shipping-cancellation.js");

test("cancellation requires the exact cancelled provider order, not merely a cancelled shipment", () => {
  const item = { id: 123, channel_order_id: "ORX-1", status: "CANCELED" };
  assert.equal(providerOrderIsCancelled({ data: [item] }, "123", "ORX-1"), true);
  assert.equal(providerOrderIsCancelled({ data: [{ ...item, status: "NEW", shipments: [{ status: "CANCELLED" }] }] }, "123", "ORX-1"), false);
  assert.equal(providerOrderIsCancelled({ data: [{ ...item, status: "CANCELLATION REQUESTED" }] }, "123", "ORX-1"), false);
  assert.equal(providerOrderIsCancelled({ data: [item] }, "124", "ORX-1"), false);
  assert.equal(providerOrderIsCancelled({ data: [item] }, "123", "ORX-2"), false);
  assert.equal(providerOrderIsCancelled({ data: [item, item] }, "123", "ORX-1"), false);
});

test("webhook authentication distinguishes configuration problems without exposing secrets", () => {
  assert.equal(webhookAuthResult(undefined, "example"), "secret_missing");
  assert.equal(webhookAuthResult("example", undefined), "header_missing");
  assert.equal(webhookAuthResult("example", "different"), "token_mismatch");
  assert.equal(webhookAuthResult("example", "example"), "accepted");
});

test("parcel requires positive packed measurements", () => {
  assert.equal(parcelSchema.safeParse({ weightKg: 0.5, lengthCm: 10, breadthCm: 8, heightCm: 4 }).success, true);
  assert.equal(parcelSchema.safeParse({ weightKg: 0, lengthCm: 10, breadthCm: 8, heightCm: 4 }).success, false);
});

test("only actual transit and delivery advance the order", () => {
  assert.equal(orderStageForShipment(3), null);
  assert.equal(orderStageForShipment(42), "SHIPPED");
  assert.equal(orderStageForShipment(17), "SHIPPED");
  assert.equal(orderStageForShipment(7), "DELIVERED");
  assert.equal(orderStageForShipment(9), null);
});

test("client authenticates and reuses the token without live requests", async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return Response.json(url.endsWith("/auth/login") ? { token: "test-token" } : { tracking_data: { track_status: 1 } });
  };
  try {
    await shiprocketCall("/courier/track/awb/12345");
    await shiprocketCall("/courier/track/awb/12346");
    assert.equal(calls.length, 3);
    assert.equal(calls[1].options.headers.Authorization, "Bearer test-token");
  } finally { globalThis.fetch = original; }
});
