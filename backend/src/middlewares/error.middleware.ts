import { CartError } from "../services/cart.service.js";
import { Prisma } from "@prisma/client";
import type { ErrorRequestHandler } from "express";

export const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error?.type === 'entity.too.large') return res.status(413).json({ message: 'Request body is too large.' });
  if (error instanceof SyntaxError && "status" in error && error.status === 400) {
    return res.status(400).json({ message: "Invalid JSON body" });
  }
  if (error instanceof CartError) return res.status(error.status).json({ message: error.message });
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return res.status(409).json({ message: "A record with that value already exists" });
    if (error.code === "P2025" || error.code === "P2003") return res.status(404).json({ message: "Record or related record not found" });
  }
  console.error("Request failed:", error);
  return res.status(500).json({ message: "Something went wrong" });
};
