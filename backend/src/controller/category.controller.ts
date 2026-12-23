import type { NextFunction, Request, Response } from 'express';
import * as categoryService from '../services/category.service.js';

export async function list(_req: Request, res: Response, next: NextFunction) {
  try {
    return res.json(await categoryService.listCategories());
  } catch (error) {
    return next(error);
  }
}

export async function get(req: Request, res: Response, next: NextFunction) {
  try {
    const category = await categoryService.getCategory(req.params.slug);
    if (!category) return res.status(404).json({ message: 'Category not found' });
    return res.json(category);
  } catch (error) {
    return next(error);
  }
}
