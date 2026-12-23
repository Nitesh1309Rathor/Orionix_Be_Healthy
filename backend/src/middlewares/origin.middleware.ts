import type { RequestHandler } from "express";
import { config } from "../config/env.js";

// Browsers send Origin on state-changing requests. Require it for session and guest cart cookies.
export const checkOrigin: RequestHandler = (req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.get("Origin");
  if (origin && origin !== config.FRONTEND_URL) return res.status(403).json({ message: "Origin not allowed" });
  const cookies = req.headers.cookie?.split(";").map((part) => part.trim()) ?? [];
  const hasIdentityCookie = cookies.some((part) => part.startsWith("session=") || part.startsWith("guest_cart="));
  if (!origin && hasIdentityCookie) return res.status(403).json({ message: "Origin required" });
  return next();
};
