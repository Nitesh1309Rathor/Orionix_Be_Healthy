import type { NextFunction, Request, Response } from "express";
import { webhookAuthResult } from "../lib/webhook-auth.js";
import { parcelSchema } from "../lib/shipping.schema.js";
import { z } from "zod";
import { queueExistingOrder, retryBooking, reconcileBooking, shippingAvailable, wakeTracking } from "../services/shipping.service.js";
import { getAdminOrder } from "../services/shipping-order.js";
import { reconcileCancelledOrder } from "../services/shipping-cancellation.js";

export function shippingConfig(_req: Request, res: Response) {
  return res.set("Cache-Control", "no-store").json({ enabled: shippingAvailable() });
}

export async function book(req: Request, res: Response, next: NextFunction) {
  const parcel = parcelSchema.safeParse(req.body);
  if (!parcel.success) return res.status(400).json({ message: "Enter valid packed parcel dimensions and weight." });
  try {
    await queueExistingOrder(req.params.orderNumber, parcel.data);
    return res.status(202).json(await getAdminOrder(req.params.orderNumber));
  } catch (error) { return next(error); }
}

export async function retry(req: Request, res: Response, next: NextFunction) {
  try {
    await retryBooking(req.params.orderNumber);
    return res.status(202).json(await getAdminOrder(req.params.orderNumber));
  } catch (error) { return next(error); }
}

export async function syncCancellation(req: Request, res: Response, next: NextFunction) {
  try {
    await reconcileCancelledOrder(req.params.orderNumber);
    return res.set("Cache-Control", "no-store").json(await getAdminOrder(req.params.orderNumber));
  } catch (error) { return next(error); }
}

export async function reconcile(req: Request, res: Response, next: NextFunction) {
  const input = z.object({ awb: z.string().regex(/^[a-zA-Z0-9]{5,40}$/), pickupRequested: z.boolean() }).strict().safeParse(req.body);
  if (!input.success) return res.status(400).json({ message: "Enter a valid AWB and pickup confirmation." });
  try {
    await reconcileBooking(req.params.orderNumber, input.data.awb, input.data.pickupRequested);
    return res.status(202).json(await getAdminOrder(req.params.orderNumber));
  } catch (error) { return next(error); }
}

const lastWebhookWarning = new Map<string, number>();

export async function webhook(req: Request, res: Response, next: NextFunction) {
  const auth = webhookAuthResult(process.env.SHIPROCKET_WEBHOOK_SECRET, req.get("x-api-key"));
  if (auth !== "accepted") {
    const now = Date.now();
    if (now - (lastWebhookWarning.get(auth) ?? 0) > 60_000) {
      console.warn("Delivery webhook authentication rejected: " + auth);
      lastWebhookWarning.set(auth, now);
    }
    return res.sendStatus(401);
  }
  const awb = String(req.body?.awb ?? "");
  // Shiprocket sends this dummy AWB when saving the webhook configuration.
  if (awb === "123456" || !/^[a-zA-Z0-9]{5,40}$/.test(awb)) return res.sendStatus(200);
  try {
    // The webhook only wakes polling. Status is read from the authenticated API.
    await wakeTracking(awb);
    return res.sendStatus(200);
  } catch (error) { return next(error); }
}
