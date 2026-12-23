import { createHash, randomBytes } from "node:crypto";
import prisma from "../../lib/prisma.js";
import { publicUser } from "./auth.service.js";

export const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(userId: bigint) {
  const token = randomBytes(32).toString("hex");
  await prisma.session.create({ data: { userId, tokenHash: tokenHash(token), expiresAt: new Date(Date.now() + SESSION_MS) } });
  return token;
}

export async function getSession(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const session = await prisma.session.findUnique({ where: { tokenHash: tokenHash(token) }, include: { user: { select: publicUser } } });
  return session && session.expiresAt > new Date() ? session : null;
}

export async function deleteSession(token: string) {
  if (/^[a-f0-9]{64}$/.test(token)) await prisma.session.deleteMany({ where: { tokenHash: tokenHash(token) } });
}
