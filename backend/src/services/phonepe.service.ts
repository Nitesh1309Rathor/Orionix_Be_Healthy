import { Env, ResourceNotFound, StandardCheckoutClient, StandardCheckoutPayRequest } from "@phonepe-pg/pg-sdk-node";
import { Prisma } from "@prisma/client";
import prisma from "../lib/prisma.js";
import { config } from "../config/env.js";
import { CartError } from "./cart.service.js";

const initiationWindowMs = 15 * 60_000;
const reviewAfterMs = 30 * 60_000;
const reviewCheckMs = 5 * 60_000;

export function phonepeEnabled() {
  return process.env.PHONEPE_ENABLED === "true" && Boolean(process.env.PHONEPE_CLIENT_ID?.trim()
    && process.env.PHONEPE_CLIENT_SECRET?.trim() && /^[1-9]\d*$/.test(process.env.PHONEPE_CLIENT_VERSION ?? "")
    && ["SANDBOX", "PRODUCTION"].includes(process.env.PHONEPE_ENV ?? ""));
}

function client() {
  if (!phonepeEnabled()) throw new CartError(503, "Online payments are currently unavailable.");
  const env = process.env.PHONEPE_ENV === "PRODUCTION" ? Env.PRODUCTION : Env.SANDBOX;
  return StandardCheckoutClient.getInstance(process.env.PHONEPE_CLIENT_ID!.trim(),
    process.env.PHONEPE_CLIENT_SECRET!.trim(), Number(process.env.PHONEPE_CLIENT_VERSION), env);
}

export async function initiatePhonepe(merchantOrderId: string, amount: number) {
  const redirect = new URL("/payment/phonepe/return", config.FRONTEND_URL);
  redirect.searchParams.set("order", "ORX-" + merchantOrderId.toUpperCase());
  const request = StandardCheckoutPayRequest.builder().merchantOrderId(merchantOrderId)
    .amount(amount).redirectUrl(redirect.toString()).build();
  return client().pay(request);
}

export function isPhonepeNotFound(error: unknown) {
  return error instanceof ResourceNotFound && error.httpStatusCode === 404;
}

// Serialize initiation across requests and server instances. A failed request may
// have reached the gateway, so keep the lease until it expires and reuse the ID.
export async function getPhonepeCheckoutUrl(paymentId: bigint, merchantOrderId: string, amount: number) {
  const now = new Date();
  const claimed = await prisma.payment.updateMany({ where: { id: paymentId, status: "PENDING", checkoutUrl: null,
    createdAt: { gt: new Date(now.getTime() - initiationWindowMs) },
    OR: [{ initiationLeaseUntil: null }, { initiationLeaseUntil: { lt: now } }] },
    data: { initiationLeaseUntil: new Date(now.getTime() + 120_000) } });
  if (!claimed.count) throw new CartError(409, "This payment is already being started or its start window has expired. Check My orders before retrying.");
  const response = await initiatePhonepe(merchantOrderId, amount);
  const url = new URL(response.redirectUrl);
  if (url.protocol !== "https:") throw new Error("Invalid payment URL");
  const saved = await prisma.payment.updateMany({ where: { id: paymentId, status: "PENDING" },
    data: { checkoutUrl: url.toString(), initiationLeaseUntil: null } });
  if (!saved.count) throw new CartError(409, "Payment status changed. Check My orders.");
  return url.toString();
}

export function validatePhonepeCallback(authorization: string, body: string) {
  const username = process.env.PHONEPE_WEBHOOK_USERNAME?.trim();
  const password = process.env.PHONEPE_WEBHOOK_PASSWORD?.trim();
  if (!username || !password) throw new Error("Webhook is not configured");
  return client().validateCallback(username, password, authorization, body);
}

// Only the gateway's authenticated status response can change payment or stock.
type GatewayStatus = { state: string; amount: number; merchantOrderId?: string; paymentDetails?: { transactionId: string; state?: string; amount?: number }[] };
export async function reconcilePhonepe(merchantOrderId: string,
  getStatus: (id: string) => Promise<GatewayStatus> = id => client().getOrderStatus(id, true)) {
  const payment = await prisma.payment.findUnique({
    where: { provider_providerOrderId: { provider: "PHONEPE", providerOrderId: merchantOrderId } },
    include: { order: true },
  });
  if (!payment) throw new CartError(404, "Payment not found.");
  if (payment.status !== "PENDING") return payment.status;
  const result = await getStatus(merchantOrderId);
  if (result.amount !== payment.amountPaise || payment.amountPaise !== payment.order.totalPaise ||
      (result.merchantOrderId && result.merchantOrderId !== merchantOrderId)) {
    throw new Error("PhonePe payment details did not match.");
  }
  if (result.state !== "COMPLETED" && result.state !== "FAILED") return "PENDING";
  const succeeded = result.state === "COMPLETED";
  const completed = result.paymentDetails?.find(detail => detail.state === "COMPLETED" && detail.amount === payment.amountPaise);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await prisma.$transaction(async tx => {
        const claimed = await tx.payment.updateMany({ where: { id: payment.id, status: "PENDING" },
          data: { status: succeeded ? "PAID" : "FAILED", nextCheckAt: null, initiationLeaseUntil: null, recoveryReason: null,
            ...(succeeded && completed?.transactionId ? { providerPaymentId: completed.transactionId } : {}) } });
        if (!claimed.count) return (await tx.payment.findUniqueOrThrow({ where: { id: payment.id } })).status;
        const order = await tx.order.findUniqueOrThrow({ where: { id: payment.orderId }, include: { items: true } });
        if (order.status !== "PENDING" || order.paymentMethod !== "ONLINE") throw new Error("Order requires payment review.");
        if (succeeded) {
          await tx.adminOrderNotification.create({ data: { orderId: order.id } });
          if (!order.buyNow && order.userId) {
            const cart = await tx.cart.findUnique({ where: { userId: order.userId } });
            if (cart) for (const item of order.items) {
              if (item.productId) await tx.cartItem.deleteMany({ where: { cartId: cart.id, productId: item.productId, quantity: item.quantity } });
            }
          }
        } else {
          await tx.order.update({ where: { id: order.id }, data: { status: "CANCELLED" } });
          for (const item of order.items) if (item.productId) await tx.product.update({
            where: { id: item.productId }, data: { stock: { increment: item.quantity } },
          });
        }
        return succeeded ? "PAID" : "FAILED";
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2034" || attempt === 2) throw error;
    }
  }
  throw new Error("Payment reconciliation failed.");
}

// Only release a reservation automatically when no gateway request was ever
// started. The initiation claim and this cancellation both lock the payment row.
async function expireUnstartedPayment(paymentId: bigint, now: Date) {
  return prisma.$transaction(async tx => {
    const claimed = await tx.payment.updateMany({ where: {
      id: paymentId, provider: "PHONEPE", status: "PENDING", checkoutUrl: null,
      initiationLeaseUntil: null, createdAt: { lte: new Date(now.getTime() - initiationWindowMs) },
    }, data: { status: "CANCELLED", nextCheckAt: null, recoveryReason: null } });
    if (!claimed.count) return false;
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { order: { include: { items: true } } } });
    if (payment.order.status !== "PENDING" || payment.order.paymentMethod !== "ONLINE") {
      throw new Error("Unstarted payment order requires review.");
    }
    await tx.order.update({ where: { id: payment.orderId }, data: { status: "CANCELLED" } });
    for (const item of payment.order.items) if (item.productId) await tx.product.update({
      where: { id: item.productId }, data: { stock: { increment: item.quantity } },
    });
    return true;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

// A timeout or 404 after initiation is ambiguous. Keep polling and surface it
// for review; only an authenticated terminal gateway status can settle it.
export async function recoverPhonepePayment(paymentId: bigint, check = reconcilePhonepe) {
  const payment = await prisma.payment.findFirst({ where: { id: paymentId, provider: "PHONEPE" } });
  if (!payment || payment.status !== "PENDING") return { status: payment?.status ?? "NOT_FOUND", needsReview: false };
  const now = new Date();
  const age = now.getTime() - payment.createdAt.getTime();
  if (!payment.checkoutUrl && !payment.initiationLeaseUntil) {
    if (age >= initiationWindowMs && await expireUnstartedPayment(payment.id, now)) return { status: "CANCELLED", needsReview: false };
    return { status: "PENDING", needsReview: false };
  }
  let reason = "GATEWAY_PENDING_TOO_LONG";
  let checkError = false;
  try {
    if (!payment.providerOrderId) throw new Error("Missing gateway order ID");
    const status = await check(payment.providerOrderId);
    if (status !== "PENDING") return { status, needsReview: false };
  } catch (error) {
    checkError = true;
    reason = isPhonepeNotFound(error) ? "GATEWAY_ORDER_NOT_FOUND" : "GATEWAY_STATUS_UNAVAILABLE";
  }
  const needsReview = age >= reviewAfterMs;
  if (needsReview) await prisma.payment.updateMany({ where: { id: payment.id, status: "PENDING" },
    data: { recoveryReason: reason } });
  return { status: "PENDING", needsReview, checkError };
}

// For an initiation whose response was lost, an HTTP 404 alone is not proof
// that no payment occurred. Require an operator's dashboard verification,
// an elapsed gateway expiry window, and a fresh authenticated 404.
export async function releaseReviewedPhonepePayment(paymentId: bigint, adminId: bigint, check = reconcilePhonepe) {
  const payment = await prisma.payment.findFirst({ where: { id: paymentId, provider: "PHONEPE", status: "PENDING" } });
  if (!payment || payment.checkoutUrl || !payment.initiationLeaseUntil || !payment.providerOrderId ||
      Date.now() - payment.initiationLeaseUntil.getTime() < 2 * 60 * 60_000) {
    throw new CartError(409, "Only an old, unconfirmed initiation without a saved checkout URL can be released after review.");
  }
  let missing = false;
  try { await check(payment.providerOrderId); }
  catch (error) { if (isPhonepeNotFound(error)) missing = true; else throw new CartError(503, "Could not verify the payment with PhonePe. Stock was not released."); }
  if (!missing) throw new CartError(409, "PhonePe recognizes this order. Check its payment status; stock was not released.");
  return prisma.$transaction(async tx => {
    const claimed = await tx.payment.updateMany({ where: { id: payment.id, status: "PENDING", checkoutUrl: null,
      initiationLeaseUntil: payment.initiationLeaseUntil }, data: { status: "CANCELLED", nextCheckAt: null,
      recoveryReason: `MANUAL_RELEASE_BY_ADMIN_${adminId}_${new Date().toISOString()}`, initiationLeaseUntil: null } });
    if (!claimed.count) throw new CartError(409, "Payment changed. Refresh the order.");
    const order = await tx.order.findUniqueOrThrow({ where: { id: payment.orderId }, include: { items: true } });
    if (order.status !== "PENDING" || order.paymentMethod !== "ONLINE") throw new CartError(409, "Order requires review.");
    await tx.order.update({ where: { id: order.id }, data: { status: "CANCELLED" } });
    for (const item of order.items) if (item.productId) await tx.product.update({
      where: { id: item.productId }, data: { stock: { increment: item.quantity } },
    });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

// PhonePe UAT reconciliation intervals, measured from payment initiation.
export function phonepeCheckInterval(ageMs: number) {
  if (ageMs < 52_000) return 3_000;
  if (ageMs < 112_000) return 6_000;
  if (ageMs < 172_000) return 10_000;
  if (ageMs < 232_000) return 30_000;
  return 60_000;
}

export function startPhonepeWorker() {
  if (!phonepeEnabled()) return () => {};
  let busy = false;
  async function tick() {
    if (busy) return;
    busy = true;
    try {
      const now = new Date();
      const due = [{ nextCheckAt: { lte: now } }, { nextCheckAt: null }];
      const pending = await prisma.payment.findMany({ where: { provider: "PHONEPE", status: "PENDING", OR: due },
        orderBy: { nextCheckAt: "asc" }, take: 25 });
      await Promise.all(pending.map(async payment => {
        const claimed = await prisma.payment.updateMany({ where: { id: payment.id, status: "PENDING", OR: due },
          data: { nextCheckAt: new Date(Date.now() + 60_000) } });
        if (!claimed.count) return;
        let needsReview = false;
        try { needsReview = (await recoverPhonepePayment(payment.id)).needsReview; }
        catch { console.warn("PhonePe payment reconciliation needs retry or review."); }
        const delay = needsReview ? reviewCheckMs : phonepeCheckInterval(Date.now() - payment.createdAt.getTime());
        await prisma.payment.updateMany({ where: { id: payment.id, status: "PENDING" }, data: { nextCheckAt: new Date(Date.now() + delay) } });
      }));
    } catch { console.error("PhonePe reconciliation cycle failed."); }
    finally { busy = false; }
  }
  const timer = setInterval(() => void tick(), 1_000);
  timer.unref();
  void tick();
  return () => clearInterval(timer);
}
