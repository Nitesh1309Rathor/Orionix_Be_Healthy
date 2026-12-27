import { z } from "zod";

export const parcelSchema = z.object({
  weightKg: z.number().finite().positive().max(1000),
  lengthCm: z.number().finite().positive().max(1000),
  breadthCm: z.number().finite().positive().max(1000),
  heightCm: z.number().finite().positive().max(1000),
}).strict();
export type Parcel = z.infer<typeof parcelSchema>;
