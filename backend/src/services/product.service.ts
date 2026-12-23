import { Prisma } from '@prisma/client';
import prisma from '../lib/prisma.js';

const productDetails = {
  category: true,
  images: { orderBy: { position: 'asc' as const } },
};

export async function listProducts(options: {
  category?: string;
  search?: string;
  page: number;
  limit: number;
}) {
  const where: Prisma.ProductWhereInput = {
    isActive: true,
    ...(options.category ? { category: { slug: options.category } } : {}),
    ...(options.search ? { name: { contains: options.search, mode: 'insensitive' } } : {}),
  };

  const [products, total] = await prisma.$transaction([
    prisma.product.findMany({
      where,
      include: productDetails,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (options.page - 1) * options.limit,
      take: options.limit,
    }),
    prisma.product.count({ where }),
  ]);

  return { products, pagination: { page: options.page, limit: options.limit, total } };
}

export function getProduct(slug: string) {
  return prisma.product.findFirst({ where: { slug, isActive: true }, include: productDetails });
}
