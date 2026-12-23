import { createHash } from "node:crypto";
import type { RequestHandler } from "express";
import prisma from "../lib/prisma.js";

// PostgreSQL keeps limits consistent across backend processes and restarts.
export const limitAuthRequests: RequestHandler = async (req, res, next) => {
  try {
    const identity = res.locals.user?.id ? `user:${res.locals.user.id}` : `ip:${req.ip || "unknown"}`;
    const key = createHash("sha256").update(identity).digest("hex");
    const rows = await prisma.$queryRaw<{ count: number }[]>`
      INSERT INTO "auth_rate_limits" ("key", "count", "expires_at")
      VALUES (${key}, 1, NOW() + INTERVAL '15 minutes')
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "auth_rate_limits"."expires_at" <= NOW() THEN 1 ELSE "auth_rate_limits"."count" + 1 END,
        "expires_at" = CASE WHEN "auth_rate_limits"."expires_at" <= NOW() THEN NOW() + INTERVAL '15 minutes' ELSE "auth_rate_limits"."expires_at" END
      RETURNING "count"
    `;
    if (rows[0].count > 20) return res.status(429).json({ message: "Too many requests. Please try again later." });
    // Expired entries can be safely removed without affecting active limits.
    if (Math.random() < 0.01) await prisma.$executeRaw`DELETE FROM "auth_rate_limits" WHERE "expires_at" < NOW() - INTERVAL '1 day'`;
    return next();
  } catch (error) { return next(error); }
};
