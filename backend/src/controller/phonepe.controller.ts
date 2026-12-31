import type { NextFunction, Request, Response } from "express";
import { placeOrderSchema } from "../lib/order.schema.js";
import { readGuestCartCookie } from "../middlewares/cart.middleware.js";
import { getAdminOrder, placeOrder } from "../services/order.service.js";
import { getPhonepeCheckoutUrl, isPhonepeNotFound, phonepeEnabled, reconcilePhonepe, recoverPhonepePayment, releaseReviewedPhonepePayment, validatePhonepeCallback } from "../services/phonepe.service.js";
import { CartError } from "../services/cart.service.js";
import prisma from "../lib/prisma.js";
import { processAdminOrderNotifications } from "../services/admin-order-notification.service.js";

export async function start(req: Request, res: Response, next: NextFunction) {
  if (!phonepeEnabled()) return res.status(503).json({ message: "Online payments are currently unavailable." });
  const input = placeOrderSchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ message: "Invalid order details." });
  if (!input.data.buyNow && readGuestCartCookie(req)) return res.status(409).json({ message: "Please merge your guest bag before ordering." });
  try {
    const user = res.locals.user;
    const order = await placeOrder(user.id, user.email, input.data, "ONLINE");
    const payment = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id, provider: "PHONEPE" } });
    if (payment.status !== "PENDING") return res.json({ orderNumber: order.orderNumber, status: payment.status });
    if (payment.checkoutUrl) return res.json({ orderNumber: order.orderNumber, status: "PENDING", redirectUrl: payment.checkoutUrl });
    try {
      const redirectUrl = await getPhonepeCheckoutUrl(payment.id, payment.providerOrderId!, payment.amountPaise);
      return res.json({ orderNumber: order.orderNumber, status: "PENDING", redirectUrl });
    } catch (error) {
      if (error instanceof CartError) return res.status(error.status).json({ message: error.message });
      // The gateway may have accepted the request. Reuse this order ID on retry.
      return res.status(503).json({ message: "Could not start PhonePe. Retry this payment from checkout or check My orders." });
    }
  } catch (error) { return next(error); }
}

export async function verify(req: Request, res: Response, next: NextFunction) {
  try {
    const order = await prisma.order.findFirst({ where: { orderNumber: req.params.orderNumber, userId: res.locals.user.id, paymentMethod: "ONLINE" },
      include: { payments: { where: { provider: "PHONEPE" } } } });
    const payment = order?.payments[0];
    if (!order || !payment?.providerOrderId) return res.status(404).json({ message: "Payment not found." });
    let status: string;
    try {
      status = !payment.checkoutUrl && !payment.initiationLeaseUntil && payment.status === "PENDING"
        ? (await recoverPhonepePayment(payment.id)).status : await reconcilePhonepe(payment.providerOrderId);
    }
    catch { return res.status(503).json({ message: "Payment verification is temporarily unavailable. Please check again." }); }
    if (status === "PAID") void processAdminOrderNotifications();
    return res.set("Cache-Control", "no-store").json({ orderNumber: order.orderNumber, status });
  } catch (error) { return next(error); }
}

export async function resume(req: Request, res: Response, next: NextFunction) {
  try {
    if (!phonepeEnabled()) return res.status(503).json({ message: "Online payments are currently unavailable." });
    const order = await prisma.order.findFirst({ where: { orderNumber: req.params.orderNumber, userId: res.locals.user.id, paymentMethod: "ONLINE" },
      include: { payments: { where: { provider: "PHONEPE" } } } });
    const payment = order?.payments[0];
    if (!order || !payment?.providerOrderId) return res.status(404).json({ message: "Payment not found." });
    if (payment.status === "PENDING" && !payment.checkoutUrl && !payment.initiationLeaseUntil) {
      const recovery = await recoverPhonepePayment(payment.id);
      if (recovery.status === "CANCELLED") return res.json({ orderNumber: order.orderNumber, status: "CANCELLED" });
    }
    let status: string;
    try { status = await reconcilePhonepe(payment.providerOrderId); }
    catch (error) {
      if (isPhonepeNotFound(error) && !payment.checkoutUrl && payment.status === "PENDING") status = "PENDING";
      else return res.status(503).json({ message: "Payment verification is temporarily unavailable. Please check again." });
    }
    if (status === "PAID") void processAdminOrderNotifications();
    if (status === "PENDING" && !payment.checkoutUrl) {
      try {
        const redirectUrl = await getPhonepeCheckoutUrl(payment.id, payment.providerOrderId, payment.amountPaise);
        return res.json({ orderNumber: order.orderNumber, status, redirectUrl });
      } catch (error) {
        if (error instanceof CartError) return res.status(error.status).json({ message: error.message });
        return res.status(503).json({ message: "Could not resume this payment. Please check again." });
      }
    }
    return res.json({ orderNumber: order.orderNumber, status, ...(status === "PENDING" ? { redirectUrl: payment.checkoutUrl } : {}) });
  } catch (error) { return next(error); }
}

// Admin-only route. This never overrides the gateway's payment status.
export async function adminRecheck(req: Request, res: Response, next: NextFunction) {
  try {
    const payment = await prisma.payment.findFirst({ where: {
      provider: "PHONEPE", order: { orderNumber: req.params.orderNumber, paymentMethod: "ONLINE" },
    } });
    if (!payment) return res.status(404).json({ message: "PhonePe payment not found." });
    const result = await recoverPhonepePayment(payment.id);
    if ("checkError" in result && result.checkError) return res.status(503).json({ message: "PhonePe could not confirm the payment status. Stock remains reserved. Check the PhonePe dashboard." });
    if (result.status === "PAID") void processAdminOrderNotifications();
    return res.set("Cache-Control", "no-store").json(await getAdminOrder(req.params.orderNumber));
  } catch (error) { return next(error); }
}

export async function adminReleaseReviewed(req: Request, res: Response, next: NextFunction) {
  if (req.body?.verifiedNoPayment !== true || req.body?.confirmationOrderNumber !== req.params.orderNumber) {
    return res.status(400).json({ message: "Confirm the exact order number and verify no payment in PhonePe first." });
  }
  try {
    const payment = await prisma.payment.findFirst({ where: {
      provider: "PHONEPE", order: { orderNumber: req.params.orderNumber, paymentMethod: "ONLINE" },
    } });
    if (!payment) return res.status(404).json({ message: "PhonePe payment not found." });
    await releaseReviewedPhonepePayment(payment.id, res.locals.user.id);
    return res.set("Cache-Control", "no-store").json(await getAdminOrder(req.params.orderNumber));
  } catch (error) { return next(error); }
}

// Mounted before JSON parsing so the SDK receives the exact signed body.
export async function webhook(req: Request, res: Response) {
  if (!phonepeEnabled()) return res.sendStatus(503);
  let merchantOrderId: string | undefined;
  try {
    if (!Buffer.isBuffer(req.body)) return res.sendStatus(400);
    const callback = validatePhonepeCallback(req.get("Authorization") ?? "", req.body.toString("utf8"));
    merchantOrderId = callback.payload?.merchantOrderId;
    if (!merchantOrderId || !/^[0-9a-f-]{36}$/i.test(merchantOrderId)) return res.sendStatus(400);
  } catch { return res.sendStatus(401); }
  try {
    const status = await reconcilePhonepe(merchantOrderId);
    if (status === "PAID") void processAdminOrderNotifications();
    return res.sendStatus(200);
  } catch (error) {
    if (error instanceof CartError && error.status === 404) return res.sendStatus(404);
    return res.sendStatus(503);
  }
}
