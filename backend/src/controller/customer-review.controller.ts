import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import prisma from "../lib/prisma.js";

const reviewSchema = z.object({
  authorName: z.string().trim().min(2).max(80),
  body: z.string().trim().min(10).max(3000),
  rating: z.number().int().min(1).max(5),
  photoUrl: z.string().max(2000).refine((url) => url.startsWith("https://") && z.string().url().safeParse(url).success || /^\/products\/[a-z0-9-]+\/[0-9]+\.webp$/.test(url) || /^\/review-demo\/[a-z0-9-]+\.webp$/.test(url)).nullable(),
  productName: z.string().trim().max(160).nullable(),
  reviewedAt: z.string().datetime(),
  published: z.boolean(),
}).strict();

const publicFields = {
  id: true, authorName: true, body: true, rating: true,
  photoUrl: true, productName: true, reviewedAt: true, sampleKey: true,
} as const;

export async function listPublic(req: Request, res: Response, next: NextFunction) {
  const page = Number(req.query.page ?? 1);
  const limit = Number(req.query.limit ?? 12);
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000 ||
      !Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
    return res.status(400).json({ message: "Invalid pagination." });
  }
  try {
    const where = { published: true, sampleKey: null };
    const [reviews, total] = await Promise.all([
      prisma.customerReview.findMany({ where, select: publicFields, orderBy: [{ reviewedAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit }),
      prisma.customerReview.count({ where }),
    ]);
    res.set("Cache-Control", "no-store");
    return res.json({ reviews, total, page, limit });
  } catch (error) { return next(error); }
}

export async function listAdmin(_req: Request, res: Response, next: NextFunction) {
  try {
    res.set("Cache-Control", "no-store");
    return res.json(await prisma.customerReview.findMany({ orderBy: [{ reviewedAt: "desc" }, { id: "desc" }] }));
  } catch (error) { return next(error); }
}

export async function save(req: Request, res: Response, next: NextFunction) {
  const input = reviewSchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ message: "Check the review name, text, rating, date and photo URL." });
  const id = req.params.id;
  if (id && !/^[1-9]\d{0,17}$/.test(id)) return res.status(400).json({ message: "Invalid review ID." });
  try {
    const data = { ...input.data, reviewedAt: new Date(input.data.reviewedAt) };
    if (id && !await prisma.customerReview.findUnique({ where: { id: BigInt(id) } })) return res.status(404).json({ message: "Review not found." });
    const review = id
      ? await prisma.customerReview.update({ where: { id: BigInt(id) }, data })
      : await prisma.customerReview.create({ data });
    return res.status(id ? 200 : 201).json(review);
  } catch (error) { return next(error); }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id)) return res.status(400).json({ message: "Invalid review ID." });
  try {
    const result = await prisma.customerReview.deleteMany({ where: { id: BigInt(req.params.id) } });
    if (!result.count) return res.status(404).json({ message: "Review not found." });
    return res.json({ message: "Review deleted." });
  } catch (error) { return next(error); }
}
