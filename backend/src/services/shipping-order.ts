import prisma from "../lib/prisma.js";

export function getAdminOrder(orderNumber: string) {
  return prisma.order.findUniqueOrThrow({ where: { orderNumber }, include: {
    items: { include: { product: { select: { images: { take: 1, orderBy: { position: "asc" }, select: { url: true } } } } } },
    payments: true, shipments: true, shippingJob: true,
  } });
}
