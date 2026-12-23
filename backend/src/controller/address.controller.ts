import type { NextFunction, Request, Response } from "express";
import { addressSchema } from "../lib/address.schema.js";
import * as addresses from "../services/address.service.js";

export async function list(_req: Request, res: Response, next: NextFunction) {
  try {
    res.set("Cache-Control", "no-store");
    return res.json(await addresses.listAddresses(res.locals.user.id));
  } catch (error) { return next(error); }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  const input = addressSchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ message: input.error.issues[0]?.message || "Please check your address details.", errors: input.error.flatten() });
  try {
    res.set("Cache-Control", "no-store");
    return res.status(201).json(await addresses.createAddress(res.locals.user.id, input.data));
  } catch (error) { return next(error); }
}
