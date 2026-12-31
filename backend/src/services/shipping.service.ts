import prisma from "../lib/prisma.js";
import { CartError } from "./cart.service.js";
import { shiprocketCall, shippingEnabled, shippingSettings } from "./shiprocket-client.js";
import type { Parcel } from "../lib/shipping.schema.js";
import { Prisma } from "@prisma/client";
import { reconcileCancelledOrder, RefundReviewError } from "./shipping-cancellation.js";

const minute = 60_000;
const running = ["CREATING", "ASSIGNING", "PICKING"];
// These statuses need operational review. Never restock or refund from a shipment scan alone.
const deliveryExceptions = new Set([8, 9, 10, 12, 14, 23, 24, 25, 40, 41, 44, 45, 46, 47]);

export function canShipOrder(order: { paymentMethod: string; totalPaise: number; payments: { method: string; status: string; provider: string | null; currency: string; amountPaise: number }[] }) {
  return order.paymentMethod === "COD" || (order.paymentMethod === "ONLINE" && order.payments.some(payment =>
    payment.method === "ONLINE" && payment.provider === "PHONEPE" && payment.status === "PAID" &&
    payment.currency === "INR" && payment.amountPaise === order.totalPaise));
}

export function shippingAvailable() { return shippingEnabled(); }

export async function queueExistingOrder(number: string, parcel: Parcel) {
  if (!shippingEnabled()) throw new CartError(409, "Shiprocket is disabled.");
  try { return await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { orderNumber: number }, include: { shippingJob: true, payments: true } });
    if (!order || order.status !== "CONFIRMED") throw new CartError(409, "Only confirmed orders can be booked.");
    if (!canShipOrder(order)) throw new CartError(409, "Online payment must be verified before booking delivery.");
    if (order.shippingJob) throw new CartError(409, "A shipment already exists for this order.");
    await tx.shippingJob.create({ data: { orderId: order.id, ...parcel } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }); }
  catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2034", "P2002"].includes(error.code)) throw new CartError(409, "Order changed. Refresh before booking.");
    throw error;
  }
}

export async function retryBooking(number: string) {
  if (!shippingEnabled()) throw new CartError(409, "Shiprocket is disabled.");
  const job = await prisma.shippingJob.findFirst({ where: { order: { orderNumber: number, status: "CONFIRMED" }, state: "REVIEW", OR: [
    { failedStep: { in: ["CONFIG", "CREATE", "ASSIGN_REJECTED"] } },
    { failedStep: "INTERRUPTED", shipmentId: null },
  ] } });
  if (!job) throw new CartError(409, "Check the shipment in Shiprocket before resolving this booking.");
  const result = await prisma.shippingJob.updateMany({ where: { id: job.id, state: "REVIEW", failedStep: job.failedStep }, data: { state: job.failedStep === "ASSIGN_REJECTED" || (job.failedStep === "CONFIG" && job.shipmentId) ? (job.awb ? "ASSIGNED" : "CREATED") : "QUEUED", failedStep: null, error: null } });
  if (!result.count) throw new CartError(409, "Booking changed. Refresh and try again.");
}

// Recover a booking whose provider response was lost. Verify the AWB against
// the saved provider IDs before resuming any side effects.
export async function reconcileBooking(number: string, awb: string, pickupRequested: boolean) {
  if (!shippingEnabled()) throw new CartError(409, "Shiprocket is disabled.");
  const job = await prisma.shippingJob.findFirst({ where: { order: { orderNumber: number, status: "CONFIRMED" }, state: "REVIEW", failedStep: { not: "REFUND_REVIEW" } } });
  if (!job?.shipmentId || !job.providerOrderId) throw new CartError(409, "No saved provider shipment to reconcile. Check Shiprocket first.");
  const result = await shiprocketCall("/courier/track/awb/" + encodeURIComponent(awb));
  const data = (Array.isArray(result) ? result[0] : result).tracking_data;
  const track = data?.shipment_track?.[0];
  if (Number(data?.track_status) !== 1 || String(track?.awb_code) !== awb ||
      String(track?.shipment_id) !== job.shipmentId || String(track?.order_id) !== job.providerOrderId) {
    throw new CartError(409, "This AWB could not be verified against the saved shipment.");
  }
  const code = Number(data.shipment_status);
  if (!Number.isInteger(code) || deliveryExceptions.has(code)) throw new CartError(409, "This shipment requires manual review in Shiprocket.");
  const resultUpdate = await prisma.shippingJob.updateMany({ where: { id: job.id, state: "REVIEW" }, data: {
    awb, courier: typeof track.courier_name === "string" ? track.courier_name : null,
    state: code <= 2 && !pickupRequested ? "ASSIGNED" : "PICKUP",
    failedStep: null, error: null, nextCheckAt: new Date(),
  } });
  if (!resultUpdate.count) throw new CartError(409, "Booking changed. Refresh and try again.");
}

async function review(id: bigint, step: string, message: string) {
  await prisma.shippingJob.update({ where: { id }, data: { state: "REVIEW", failedStep: step, error: message } });
}

function identifier(value: unknown) {
  if ((typeof value !== "string" && typeof value !== "number") || !/^\w+$/.test(String(value))) throw new Error("Missing Shiprocket identifier.");
  return String(value);
}

export async function advanceShippingJob(id: bigint) {
  const job = await prisma.shippingJob.findUnique({ where: { id }, include: { order: { include: { items: true, payments: true } } } });
  if (!job) return;
  const phase = job.state;
  if (!canShipOrder(job.order)) {
    await prisma.shippingJob.updateMany({ where: { id, state: phase }, data: { state: "REVIEW", failedStep: "PAYMENT_REVIEW", error: "Verify payment before booking delivery." } });
    return;
  }
  const transitions: Record<string, string> = { QUEUED: "CREATING", CREATED: "ASSIGNING", ASSIGNED: "PICKING" };
  if (!transitions[phase]) return;
  const claimed = await prisma.shippingJob.updateMany({ where: { id, state: phase, order: { status: "CONFIRMED" } }, data: { state: transitions[phase] } });
  if (!claimed.count) return;
  try {
    let settings: ReturnType<typeof shippingSettings>;
    try { settings = shippingSettings(); }
    catch { await review(id, "CONFIG", "Configure Shiprocket server credentials and pickup location."); return; }
    const order = job.order;
    if (phase === "QUEUED") {
      const result = await shiprocketCall("/orders/create/adhoc", {
        order_id: order.orderNumber,
        order_date: new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "medium", hour12: false }).format(order.createdAt),
        pickup_location: settings.pickup,
        billing_customer_name: order.customerName, billing_last_name: "",
        billing_address: [order.shippingLine1, order.shippingLine2].filter(Boolean).join(", "),
        billing_city: order.shippingCity, billing_state: order.shippingState,
        billing_country: order.shippingCountry, billing_pincode: order.shippingPostalCode,
        billing_email: order.email ?? "", billing_phone: order.phone.replace(/\D/g, "").slice(-10),
        shipping_is_billing: 1, payment_method: order.paymentMethod === "COD" ? "COD" : "Prepaid",
        sub_total: order.totalPaise / 100,
        total_discount: order.discountPaise / 100,
        order_items: order.items.map(item => ({ name: item.productName, sku: item.productSku || "ITEM-" + item.id, units: item.quantity, selling_price: item.unitPricePaise / 100 })),
        length: job.lengthCm, breadth: job.breadthCm, height: job.heightCm, weight: job.weightKg,
      });
      if (Number(result.status_code) !== 1 || String(result.status).toUpperCase() !== "NEW") throw new Error("Shiprocket did not confirm a new order. Check its current status.");
      // Shiprocket can assign an AWB during creation. Never assign a second one.
      const awb = result.awb_code ? identifier(result.awb_code) : null;
      await prisma.shippingJob.update({ where: { id }, data: { state: awb ? "ASSIGNED" : "CREATED", providerOrderId: identifier(result.order_id), shipmentId: identifier(result.shipment_id), awb, courier: result.courier_name || null } });
    } else if (phase === "CREATED") {
      const result = await shiprocketCall("/courier/assign/awb", { shipment_id: Number(identifier(job.shipmentId)) });
      if (Number(result.awb_assign_status) === 0) {
        await review(id, "ASSIGN_REJECTED", "Courier assignment was rejected. Check serviceability and wallet balance.");
        return;
      }
      if (Number(result.awb_assign_status) !== 1) throw new Error("Courier assignment was not confirmed.");
      const data = result.response?.data ?? result.data ?? {};
      await prisma.shippingJob.update({ where: { id }, data: { state: "ASSIGNED", awb: identifier(data.awb_code ?? result.awb_code), courier: typeof data.courier_name === "string" ? data.courier_name : null } });
    } else {
      const result = await shiprocketCall("/courier/generate/pickup", { shipment_id: [Number(identifier(job.shipmentId))] });
      if (Number(result.pickup_status) !== 1) throw new Error("Pickup was not confirmed.");
      await prisma.shippingJob.update({ where: { id }, data: { state: "PICKUP", pickupDate: result.response?.pickup_scheduled_date ? String(result.response.pickup_scheduled_date) : null, trackingStatus: "Pickup scheduled", nextCheckAt: new Date() } });
    }
  } catch (error) {
    // A timeout can occur after a charge or booking. Never repeat an uncertain write automatically.
    const step = phase === "QUEUED" ? "CREATE" : phase === "CREATED" ? "ASSIGN" : "PICKUP";
    await review(id, step, error instanceof Error ? error.message.slice(0, 200) : "Shiprocket booking failed.");
  }
}

export function orderStageForShipment(code: number): "SHIPPED" | "DELIVERED" | null {
  if (code === 7) return "DELIVERED";
  return [6, 17, 18, 38, 42, 50, 51].includes(code) ? "SHIPPED" : null;
}

export async function syncShippingTracking(id: bigint) {
  const job = await prisma.shippingJob.findUnique({ where: { id } });
  if (!job?.awb || job.state !== "PICKUP") return;
  // Claim the next polling window across all server instances.
  const claim = await prisma.shippingJob.updateMany({ where: { id, state: "PICKUP", nextCheckAt: { lte: new Date() } }, data: { nextCheckAt: new Date(Date.now() + 15 * minute) } });
  if (!claim.count) return;
  try {
    const order = await prisma.order.findUnique({ where: { id: job.orderId }, select: { orderNumber: true } });
    if (order) {
      try {
        await reconcileCancelledOrder(order.orderNumber);
        return;
      } catch (error) {
        if (error instanceof RefundReviewError) return;
        if (!(error instanceof CartError) || error.status !== 409) console.warn("Shiprocket order cancellation verification failed; tracking will continue.");
      }
    }
    const result = await shiprocketCall("/courier/track/awb/" + encodeURIComponent(job.awb));
    const data = (Array.isArray(result) ? result[0] : result).tracking_data;
    const track = data?.shipment_track?.[0];
    const code = Number(data?.shipment_status);
    if (Number(data?.track_status) !== 1 || !Number.isInteger(code) || !track || String(track.awb_code) !== job.awb ||
        (job.shipmentId && String(track.shipment_id) !== job.shipmentId) ||
        (job.providerOrderId && String(track.order_id) !== job.providerOrderId)) throw new Error("Tracking could not be verified.");
    const stage = orderStageForShipment(code);
    await prisma.$transaction(async tx => {
      const updated = await tx.shippingJob.updateMany({ where: { id, state: "PICKUP" }, data: {
        state: deliveryExceptions.has(code) ? "REVIEW" : code === 7 ? "DELIVERED" : "PICKUP",
        failedStep: deliveryExceptions.has(code) ? "DELIVERY_EXCEPTION" : null,
        trackingCode: code, trackingStatus: String(track.current_status || "Tracking updated").slice(0, 100),
        courier: typeof track.courier_name === "string" ? track.courier_name : job.courier,
        error: deliveryExceptions.has(code) ? "Delivery exception. Review the shipment, payment and returned stock before taking action." : null,
        nextCheckAt: code === 7 || deliveryExceptions.has(code) ? null : new Date(Date.now() + 15 * minute),
      } });
      if (!updated.count) return;
      if (stage === "SHIPPED") await tx.order.updateMany({ where: { id: job.orderId, status: { in: ["CONFIRMED", "PROCESSING"] } }, data: { status: "SHIPPED" } });
      if (stage === "DELIVERED") await tx.order.updateMany({ where: { id: job.orderId, status: { in: ["CONFIRMED", "PROCESSING", "SHIPPED"] } }, data: { status: "DELIVERED" } });
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const code = /^Shiprocket request failed \(HTTP (\d{3})\)\.$/.exec(message)?.[1];
    const detail = code ? `Shiprocket tracking request failed (HTTP ${code}).` : "Shiprocket tracking data could not be verified.";
    await prisma.shippingJob.updateMany({ where: { id, state: "PICKUP" }, data: { error: `${detail} The system will retry automatically.` } });
  }
}

export async function wakeTracking(awb: string) {
  await prisma.shippingJob.updateMany({ where: { awb, state: "PICKUP", nextCheckAt: { not: null } }, data: { nextCheckAt: new Date() } });
}

export function startShippingWorker() {
  if (!shippingEnabled()) return () => {};
  let busy = false;
  async function tick() {
    if (busy) return;
    busy = true;
    try {
      // Interrupted writes require reconciliation before another attempt.
      await prisma.shippingJob.updateMany({ where: { state: { in: running }, updatedAt: { lt: new Date(Date.now() - 5 * minute) } }, data: { state: "REVIEW", failedStep: "INTERRUPTED", error: "Booking was interrupted. Check Shiprocket before taking further action." } });
      const jobs = await prisma.shippingJob.findMany({ where: { state: { in: ["QUEUED", "CREATED", "ASSIGNED"] } }, select: { id: true }, take: 10 });
      for (const job of jobs) await advanceShippingJob(job.id);
      const due = await prisma.shippingJob.findMany({ where: { state: "PICKUP", nextCheckAt: { lte: new Date() } }, select: { id: true }, take: 30 });
      for (const job of due) await syncShippingTracking(job.id);
    } catch { console.error("Shiprocket worker could not complete its cycle."); }
    finally { busy = false; }
  }
  const timer = setInterval(() => void tick(), 30_000);
  timer.unref();
  void tick();
  return () => clearInterval(timer);
}
