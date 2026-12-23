import { z } from "zod";

const slug = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const optionalText = z.string().trim().max(5000).nullable().optional();
const image = z
  .object({
    url: z
      .string()
      .max(2048)
      .refine((value) => {
        if (/^\/products\/[a-z0-9-]+\/[a-z0-9-]+\.webp$/i.test(value))
          return true;
        try {
          const url = new URL(value);
          return url.protocol === "http:" || url.protocol === "https:";
        } catch {
          return false;
        }
      }, "Expected an HTTP image URL or a local product image path"),
    altText: z.string().max(200).nullable().optional(),
    position: z.number().int().min(0).max(1000).default(0),
  })
  .strict();

export const categorySchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    slug,
    description: optionalText,
  })
  .strict();
export const productSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    slug,
    description: optionalText,
    pricePaise: z.number().int().min(0).max(2147483647),
    compareAtPaise: z
      .number()
      .int()
      .min(0)
      .max(2147483647)
      .nullable()
      .optional(),
    features: z.array(z.string().trim().min(1).max(300)).max(30).optional(),
    goodFor: z.array(z.string().trim().min(1).max(300)).max(30).optional(),
    safetyNote: z.string().trim().max(5000).nullable().optional(),
    stock: z.number().int().min(0).max(2147483647).default(0),
    isActive: z.boolean().default(false),
    categoryId: z
      .string()
      .regex(/^[1-9][0-9]{0,18}$/)
      .refine(
        (value) =>
          !/^[1-9][0-9]{0,18}$/.test(value) ||
          BigInt(value) <= 9223372036854775807n,
        "Invalid category ID",
      )
      .nullable()
      .optional(),
    sku: z.string().trim().min(1).max(100).nullable().optional(),
    brand: optionalText,
    packDetails: optionalText,
    usage: optionalText,
    ingredients: optionalText,
    countryOfOrigin: optionalText,
    images: z.array(image).max(20).optional(),
  })
  .strict();
