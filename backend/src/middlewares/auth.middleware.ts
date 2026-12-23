import type { NextFunction, Request, Response } from 'express';
import { getSession } from '../services/Auth/session.service.js';

export function readSessionCookie(req: Request) {
  const cookie = req.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith('session='));
  return cookie?.slice('session='.length);
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const token = readSessionCookie(req);
    const session = token ? await getSession(token) : null;
    if (!session) return res.status(401).json({ message: 'Authentication required' });
    res.locals.user = session.user;
    return next();
  } catch (error) { return next(error); }
}

export function requireAdmin(_req: Request, res: Response, next: NextFunction) {
  if (res.locals.user?.role !== 'ADMIN') return res.status(403).json({ message: 'Admin access required' });
  return next();
}

export function requireCustomer(_req: Request, res: Response, next: NextFunction) {
  if (res.locals.user?.role !== 'CUSTOMER') return res.status(403).json({ message: 'Customer account required' });
  return next();
}

export function requireVerifiedEmail(_req: Request, res: Response, next: NextFunction) {
  if (!res.locals.user?.emailVerifiedAt) return res.status(403).json({ message: 'Verify your email before placing an order' });
  return next();
}
