import { z } from "zod";
import { productIdSchema, quantitySchema } from "./cart.schema.js";
import { parcelSchema } from "./shipping.schema.js";

export const placeOrderSchema = z.object({
  addressId: productIdSchema,
  requestId: z.string().uuid(),
  items: z.array(z.object({ productId: productIdSchema, quantity: quantitySchema, pricePaise: z.number().int().min(0).max(2147483647) }).strict()).min(1).max(100),
}).strict().refine((data) => new Set(data.items.map((item) => item.productId)).size === data.items.length, "Duplicate cart items");

export const statusSchema = z.object({ status: z.enum(["CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"]), parcel: parcelSchema.optional() }).strict();
export const paymentSchema = z.object({ status: z.literal("PAID") }).strict();
