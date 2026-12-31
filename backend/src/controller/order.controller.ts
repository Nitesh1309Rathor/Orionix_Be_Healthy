import type { NextFunction, Request, Response } from "express";
import { placeOrderSchema, statusSchema, paymentSchema } from "../lib/order.schema.js";
import * as orders from "../services/order.service.js";
import { readGuestCartCookie } from "../middlewares/cart.middleware.js";
import { processAdminOrderNotifications, notificationEmailConfigured } from "../services/admin-order-notification.service.js";
import prisma from "../lib/prisma.js";

export async function place(req: Request, res: Response, next: NextFunction) {
  const input = placeOrderSchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ message: "Invalid order details" });
  if (!input.data.buyNow && readGuestCartCookie(req)) return res.status(409).json({ message: "Please merge your guest bag from your account before ordering." });
  try {
    const user = res.locals.user;
    const order = await orders.placeCodOrder(user.id, user.email, input.data);
    void processAdminOrderNotifications();
    res.set("Cache-Control", "no-store");
    return res.status(201).json(order);
  } catch (error) {
    return next(error);
  }
}
export async function adminNotificationSummary(_req: Request, res: Response, next: NextFunction) {
  try {
    const [pendingOrders, emailNeedsReview, emailRetrying] = await Promise.all([
      prisma.order.count({ where: { status: "PENDING", OR: [
        { paymentMethod: "COD" }, { paymentMethod: "ONLINE", payments: { some: { status: "PAID" } } },
      ] } }),
      prisma.adminOrderNotification.count({ where: { status: "REVIEW" } }),
      prisma.adminOrderNotification.count({ where: { status: "PENDING", lastError: { not: null } } }),
    ]);
    return res.set("Cache-Control", "no-store").json({ pendingOrders, emailConfigured: notificationEmailConfigured(), emailNeedsReview, emailRetrying });
  } catch (error) { return next(error); }
}
export async function listMine(_req: Request, res: Response, next: NextFunction) {
  try {
    res.set("Cache-Control", "no-store");
    return res.json(await orders.listCustomerOrders(res.locals.user.id));
  } catch (error) {
    return next(error);
  }
}
export async function getMine(req: Request, res: Response, next: NextFunction) {
  try {
    const order = await orders.getCustomerOrder(res.locals.user.id, req.params.orderNumber);
    if (!order) return res.status(404).json({ message: "Order not found" });
    res.set("Cache-Control", "no-store");
    return res.json(order);
  } catch (error) {
    return next(error);
  }
}
export async function listAdmin(_req: Request, res: Response, next: NextFunction) {
  try {
    res.set("Cache-Control", "no-store");
    return res.json(await orders.listAdminOrders());
  } catch (error) {
    return next(error);
  }
}
export async function cancelMine(req: Request, res: Response, next: NextFunction) {
  try {
    res.set("Cache-Control", "no-store");
    return res.json(await orders.cancelCustomerOrder(res.locals.user.id, req.params.orderNumber));
  } catch (error) {
    return next(error);
  }
}
export async function changeStatus(req: Request, res: Response, next: NextFunction) {
  const input = statusSchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ message: "Invalid order status" });
  try {
    res.set("Cache-Control", "no-store");
    return res.json(await orders.updateOrderStatus(req.params.orderNumber, input.data.status, undefined, input.data.parcel));
  } catch (error) {
    return next(error);
  }
}
export async function collectPayment(req: Request, res: Response, next: NextFunction) {
  const input = paymentSchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ message: "Invalid payment status" });
  try {
    res.set("Cache-Control", "no-store");
    return res.json(await orders.markCodPaid(req.params.orderNumber));
  } catch (error) {
    return next(error);
  }
}
