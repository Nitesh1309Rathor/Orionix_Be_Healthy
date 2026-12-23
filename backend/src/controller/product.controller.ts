import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import * as productService from '../services/product.service.js';

const querySchema = z.object({
  category: z.string().trim().min(1).max(100).optional(),
  search: z.string().trim().min(1).max(100).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export async function list(req: Request, res: Response, next: NextFunction) {
  const query = querySchema.safeParse(req.query);
  if (!query.success) return res.status(400).json({ message: 'Invalid product filters', errors: query.error.flatten() });
  try {
    return res.json(await productService.listProducts(query.data));
  } catch (error) {
    return next(error);
  }
}

export async function get(req: Request, res: Response, next: NextFunction) {
  try {
    const product = await productService.getProduct(req.params.slug);
    if (!product) return res.status(404).json({ message: 'Product not found' });
    return res.json(product);
  } catch (error) {
    return next(error);
  }
}
