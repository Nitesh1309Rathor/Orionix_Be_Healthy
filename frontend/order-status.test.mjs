import assert from "node:assert/strict";
import test from "node:test";
import { displayStatus, statusLabels } from "./components/orders/OrderTimeline.tsx";

test("older processing orders are displayed as confirmed", () => {
  assert.equal(displayStatus("PROCESSING"), "CONFIRMED");
  assert.equal(statusLabels.PROCESSING, "Confirmed");
});

test("active order stages are named consistently", () => {
  assert.deepEqual(["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED"].map((status) => statusLabels[status]), ["Pending", "Confirmed", "Shipped", "Delivered"]);
});
