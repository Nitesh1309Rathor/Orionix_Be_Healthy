import { z } from "zod";

const requiredText = (max: number) => z.string().trim().min(1).max(max);

export function validateDeliveryAddress(value: { phone: string; postalCode: string; country: string }) {
  if (!/^[+\d\s()-]+$/.test(value.phone)) return "Enter a valid phone number.";
  const phone = value.phone.replace(/[\s()-]/g, "");
  if (value.country.trim().toLowerCase() === "india") {
    if (!/^(?:\+91|91)?\d{10}$/.test(phone)) return "Enter a 10-digit Indian phone number, with +91 if needed.";
    if (!/^[1-9]\d{5}$/.test(value.postalCode.trim())) return "Enter a valid 6-digit Indian PIN code.";
  } else if (!/^\+?\d{7,15}$/.test(phone)) return "Enter a valid phone number.";
  return null;
}

export const addressSchema = z.object({
  fullName: requiredText(100),
  phone: requiredText(20),
  line1: requiredText(200),
  line2: z.string().trim().max(200).nullable().optional(),
  city: requiredText(100),
  state: requiredText(100),
  postalCode: requiredText(12),
  country: requiredText(100),
}).strict().superRefine((value, context) => {
  const message = validateDeliveryAddress(value);
  if (message) context.addIssue({ code: z.ZodIssueCode.custom, message, path: message.includes("PIN") ? ["postalCode"] : ["phone"] });
});
