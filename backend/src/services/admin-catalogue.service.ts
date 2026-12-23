import { Prisma } from '@prisma/client';
import type { z } from 'zod';
import prisma from '../lib/prisma.js';
import { categorySchema, productSchema } from '../lib/catalogue.schema.js';

type CategoryInput = z.infer<typeof categorySchema>;
type ProductInput = z.infer<typeof productSchema>;

export function createCategory(data: CategoryInput) { return prisma.category.create({ data }); }
export function updateCategory(slug: string, data: Partial<CategoryInput>) { return prisma.category.update({ where: { slug }, data }); }
export function listProducts() {
  return prisma.product.findMany({ include: { category: true, images: { orderBy: { position: 'asc' } } }, orderBy: { createdAt: 'desc' } });
}

function productData(data: Partial<ProductInput>) {
  const { categoryId, images, ...fields } = data;
  const category = categoryId === undefined ? {} : { category: categoryId === null ? { disconnect: true } : { connect: { id: BigInt(categoryId) } } };
  const imageChanges = images === undefined ? {} : { images: { deleteMany: {}, create: images } };
  return { ...fields, ...category, ...imageChanges };
}

export function createProduct(data: ProductInput) {
  const { categoryId, images, ...fields } = data;
  const product: Prisma.ProductCreateInput = {
    ...fields,
    ...(categoryId ? { category: { connect: { id: BigInt(categoryId) } } } : {}),
    ...(images ? { images: { create: images } } : {}),
  };
  return prisma.product.create({ data: product, include: { category: true, images: true } });
}

export function updateProduct(slug: string, data: Partial<ProductInput>) {
  return prisma.product.update({ where: { slug }, data: productData(data), include: { category: true, images: true } });
}
