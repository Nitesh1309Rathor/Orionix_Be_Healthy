import prisma from "../lib/prisma.js";
import type { z } from "zod";
import type { addressSchema } from "../lib/address.schema.js";

type AddressInput = z.infer<typeof addressSchema>;

export function listAddresses(userId: bigint) {
  return prisma.address.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });
}

export function createAddress(userId: bigint, data: AddressInput) {
  return prisma.address.create({ data: { ...data, userId } });
}
