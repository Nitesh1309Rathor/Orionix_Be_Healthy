import type { NextFunction, Request, Response } from 'express';
import { categorySchema, productSchema } from '../lib/catalogue.schema.js';
import * as admin from '../services/admin-catalogue.service.js';

export async function listProducts(_req: Request, res: Response, next: NextFunction) {
  try { return res.json(await admin.listProducts()); } catch (error) { return next(error); }
}

export async function createCategory(req: Request, res: Response, next: NextFunction) {
  const input = categorySchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ message: 'Invalid category', errors: input.error.flatten() });
  try { return res.status(201).json(await admin.createCategory(input.data)); } catch (error) { return next(error); }
}

export async function updateCategory(req: Request, res: Response, next: NextFunction) {
  const input = categorySchema.partial().safeParse(req.body);
  if (!input.success || !Object.keys(input.data ?? {}).length) return res.status(400).json({ message: 'Invalid category update' });
  try { return res.json(await admin.updateCategory(req.params.slug, input.data)); } catch (error) { return next(error); }
}

export async function createProduct(req: Request, res: Response, next: NextFunction) {
  const input = productSchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ message: 'Invalid product', errors: input.error.flatten() });
  try { return res.status(201).json(await admin.createProduct(input.data)); } catch (error) { return next(error); }
}

export async function updateProduct(req: Request, res: Response, next: NextFunction) {
  const input = productSchema.partial().safeParse(req.body);
  if (!input.success || !Object.keys(input.data ?? {}).length) return res.status(400).json({ message: 'Invalid product update' });
  try { return res.json(await admin.updateProduct(req.params.slug, input.data)); } catch (error) { return next(error); }
}
