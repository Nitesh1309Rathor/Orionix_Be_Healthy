import { z } from "zod";

export const productIdSchema = z
  .string()
  .regex(/^[1-9][0-9]{0,18}$/, "Invalid product ID")
  .refine((value) => !/^[1-9][0-9]{0,18}$/.test(value) || BigInt(value) <= 9223372036854775807n, "Invalid product ID");

export const quantitySchema = z.number().int().min(1).max(100);

export const addItemSchema = z
  .object({ productId: productIdSchema, quantity: quantitySchema })
  .strict();

export const updateItemSchema = z.object({ quantity: quantitySchema }).strict();
