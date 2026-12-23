import type { NextFunction, Request, Response } from "express";
import { getSession } from "../services/Auth/session.service.js";
import { readSessionCookie } from "./auth.middleware.js";

export function readGuestCartCookie(req: Request) {
  const cookie = req.headers.cookie
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("guest_cart="));
  return cookie?.slice("guest_cart=".length);
}

export async function resolveCartOwner(req: Request, res: Response, next: NextFunction) {
  try {
    const sessionToken = readSessionCookie(req);

    if (sessionToken) {
      const session = await getSession(sessionToken);
      if (!session) return res.status(401).json({ message: "Invalid or expired session" });
      if (session.user.role !== "CUSTOMER") return res.status(403).json({ message: "Customer account required" });
      res.locals.cartOwner = { userId: session.userId };
    } else {
      res.locals.cartOwner = { guestToken: readGuestCartCookie(req) };
    }

    return next();
  } catch (error) {
    return next(error);
  }
}
