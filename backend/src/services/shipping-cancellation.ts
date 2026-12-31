import { Prisma } from "@prisma/client";
import prisma from "../lib/prisma.js";
import { CartError } from "./cart.service.js";
import { lookupShiprocketOrder } from "./shiprocket-client.js";

export class RefundReviewError extends CartError {
  constructor() { super(409, "Shiprocket cancelled this order. The collected payment requires refund review."); }
}

export function providerOrderIsCancelled(response: unknown, providerOrderId: string, channelOrderId: string): boolean {
  if (!response || typeof response !== "object") return false;
  const data = (response as { data?: unknown }).data;
  if (!Array.isArray(data)) return false;
  const matching = data.filter((item: unknown) => {
    if (!item || typeof item !== "object") return false;
    const row = item as Record<string, unknown>;
    return String(row.id) === providerOrderId && row.channel_order_id === channelOrderId;
  });
  if (matching.length !== 1) return false;
  const status = matching[0].status;
  return typeof status === "string" && ["CANCELED", "CANCELLED"].includes(status.trim().toUpperCase());
}

export async function reconcileCancelledOrder(orderNumber: string) {
  const order = await prisma.order.findUnique({ where: { orderNumber }, include: { shippingJob: true } });
  if (!order?.shippingJob?.providerOrderId) throw new CartError(409, "No Shiprocket order is available to verify.");
  const providerId = order.shippingJob.providerOrderId;
  let response: Record<string, unknown>;
  try { response = await lookupShiprocketOrder(orderNumber); }
  catch { throw new CartError(502, "Could not verify this order with Shiprocket. Check the API user permissions and backend settings, then try again."); }
  if (!providerOrderIsCancelled(response, providerId, orderNumber)) throw new CartError(409, "Shiprocket has not confirmed that this order is cancelled. A cancelled shipment alone does not cancel the order.");
  const outcome = await prisma.$transaction(async (tx) => {
    const current = await tx.order.findUnique({ where: { orderNumber }, include: { items: true, payments: true, shippingJob: true } });
    if (!current || current.shippingJob?.providerOrderId !== providerId) throw new CartError(409, "Order changed. Refresh and try again.");
    if (current.status === "CANCELLED") return "CANCELLED";
    if (!["PENDING", "CONFIRMED", "PROCESSING"].includes(current.status)) throw new CartError(409, "This order requires manual review before cancellation.");
    if (current.paymentMethod === "ONLINE" || current.payments.some(payment => payment.status === "PAID")) {
      await tx.shippingJob.update({ where: { orderId: current.id }, data: {
        state: "REVIEW", failedStep: "REFUND_REVIEW", nextCheckAt: null,
        trackingStatus: "Cancelled by Shiprocket", error: "Verify the online payment and any required refund before closing this order.",
      } });
      return "REFUND_REVIEW";
    }
    const changed = await tx.order.updateMany({ where: { id: current.id, status: current.status }, data: { status: "CANCELLED" } });
    if (!changed.count) throw new CartError(409, "Order changed. Refresh and try again.");
    for (const item of current.items) if (item.productId) await tx.product.update({ where: { id: item.productId }, data: { stock: { increment: item.quantity } } });
    await tx.payment.updateMany({ where: { orderId: current.id, status: "PENDING" }, data: { status: "CANCELLED" } });
    await tx.shippingJob.update({ where: { orderId: current.id }, data: { state: "CANCELLED", trackingStatus: "Order cancelled", error: null, nextCheckAt: null } });
    return "CANCELLED";
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  if (outcome === "REFUND_REVIEW") throw new RefundReviewError();
}
