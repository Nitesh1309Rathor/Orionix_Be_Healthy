import { z } from "zod";
import { validateDeliveryAddress } from "./address.schema.js";
import { productIdSchema } from "./cart.schema.js";

const requiredText = (max: number) => z.string().trim().min(1).max(max);

export const checkoutPreviewSchema = z.object({
  paymentMethod: z.enum(["COD", "ONLINE"]),
  buyNowProductId: productIdSchema.optional(),
  customer: z.object({
    name: requiredText(100),
    email: z.string().trim().email().max(254).optional(),
    phone: requiredText(20),
  }).strict(),
  address: z.object({
    line1: requiredText(200),
    line2: z.string().trim().max(200).optional(),
    city: requiredText(100),
    state: requiredText(100),
    postalCode: requiredText(12),
    country: requiredText(100),
  }).strict(),
}).strict().superRefine((value, context) => {
  const message = validateDeliveryAddress({ phone: value.customer.phone, postalCode: value.address.postalCode, country: value.address.country });
  if (message) context.addIssue({ code: z.ZodIssueCode.custom, message, path: ["address"] });
});
