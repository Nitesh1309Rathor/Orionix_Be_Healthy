import type { NextFunction, Request, Response } from "express";
import { addItemSchema, productIdSchema, updateItemSchema } from "../lib/cart.schema.js";
import { readGuestCartCookie } from "../middlewares/cart.middleware.js";
import * as cartService from "../services/cart.service.js";
import type { CartOwner } from "../services/cart.service.js";

const guestCookieOptions = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: cartService.GUEST_CART_MS,
};

function owner(res: Response): CartOwner {
  return res.locals.cartOwner as CartOwner;
}

export async function get(_req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await cartService.getCart(owner(res)));
  } catch (error) {
    return next(error);
  }
}

export async function add(req: Request, res: Response, next: NextFunction) {
  const input = addItemSchema.safeParse(req.body);
  if (!input.success) {
    return res.status(400).json({ message: "Invalid cart item", errors: input.error.flatten() });
  }

  try {
    const result = await cartService.addItem(owner(res), BigInt(input.data.productId), input.data.quantity);
    if (result.guestToken) res.cookie("guest_cart", result.guestToken, guestCookieOptions);
    return res.json(result.cart);
  } catch (error) {
    return next(error);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  const productId = productIdSchema.safeParse(req.params.productId);
  const input = updateItemSchema.safeParse(req.body);
  if (!productId.success || !input.success) {
    return res.status(400).json({ message: "Invalid product ID or quantity" });
  }

  try {
    return res.json(await cartService.updateItem(owner(res), BigInt(productId.data), input.data.quantity));
  } catch (error) {
    return next(error);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  const productId = productIdSchema.safeParse(req.params.productId);
  if (!productId.success) return res.status(400).json({ message: "Invalid product ID" });

  try {
    return res.json(await cartService.removeItem(owner(res), BigInt(productId.data)));
  } catch (error) {
    return next(error);
  }
}

export async function clear(_req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await cartService.clearCart(owner(res)));
  } catch (error) {
    return next(error);
  }
}

export async function merge(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = res.locals.user.id as bigint;
    const result = await cartService.mergeGuestCart(userId, readGuestCartCookie(req));
    res.clearCookie("guest_cart", {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}
