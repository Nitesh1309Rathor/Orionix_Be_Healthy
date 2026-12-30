import type { NextFunction, Request, Response } from "express";
import { checkoutPreviewSchema } from "../lib/checkout.schema.js";
import type { CartOwner } from "../services/cart.service.js";
import { previewCheckout } from "../services/checkout.service.js";

export async function preview(req: Request, res: Response, next: NextFunction) {
  const input = checkoutPreviewSchema.safeParse(req.body);
  if (!input.success) {
    return res.status(400).json({
      message: input.error.issues[0]?.message || "Invalid checkout details",
      errors: input.error.flatten(),
    });
  }

  try {
    const owner = res.locals.cartOwner as CartOwner;
    const result = await previewCheckout(owner, input.data.paymentMethod, input.data.buyNowProductId);
    res.set("Cache-Control", "no-store");
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}
