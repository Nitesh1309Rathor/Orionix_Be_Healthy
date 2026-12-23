import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import prisma from '../../lib/prisma.js';
import { CartError } from '../cart.service.js';

const scrypt = promisify(scryptCallback);

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const hash = await scrypt(password, salt, 64) as Buffer;
  return `${salt}:${hash.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [salt, value] = stored.split(':');
  if (!salt || !value || !/^[a-f0-9]{128}$/.test(value)) return false;
  const expected = Buffer.from(value, 'hex');
  const actual = await scrypt(password, salt, 64) as Buffer;
  return timingSafeEqual(actual, expected);
}

export const publicUser = { id: true, name: true, email: true, emailVerifiedAt: true, phone: true, role: true, createdAt: true } as const;

export async function signup(name: string, email: string, password: string) {
  return prisma.user.create({
    data: { name, email: email.toLowerCase(), passwordHash: await hashPassword(password) },
    select: publicUser,
  });
}

export async function login(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user || !(await verifyPassword(password, user.passwordHash))) return null;
  const { passwordHash: _passwordHash, ...safeUser } = user;
  return safeUser;
}

export async function changeUnverifiedEmail(userId: bigint, email: string, password: string) {
  const current = await prisma.user.findUnique({ where: { id: userId } });
  if (!current || !(await verifyPassword(password, current.passwordHash))) throw new CartError(400, 'Incorrect password');
  if (current.role !== 'CUSTOMER' || current.emailVerifiedAt) throw new CartError(409, 'Only unverified customer emails can be changed here');
  const nextEmail = email.trim().toLowerCase();
  if (current.email === nextEmail) throw new CartError(400, 'Enter a different email address');

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.updateMany({ where: { id: userId, emailVerifiedAt: null, email: current.email, passwordHash: current.passwordHash }, data: { email: nextEmail } });
    if (updated.count !== 1) throw new CartError(409, 'Your account changed. Please refresh and try again');
    await tx.emailVerification.deleteMany({ where: { userId } });
    await tx.passwordReset.deleteMany({ where: { userId } });
    return tx.user.findUniqueOrThrow({ where: { id: userId }, select: publicUser });
  });
}
