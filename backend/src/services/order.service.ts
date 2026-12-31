import { Prisma } from "@prisma/client";
import prisma from "../lib/prisma.js";
import { CartError } from "./cart.service.js";
import type { z } from "zod";
import type { placeOrderSchema } from "../lib/order.schema.js";
import { validateDeliveryAddress } from "../lib/address.schema.js";
import { shippingEnabled } from "./shiprocket-client.js";
import type { Parcel } from "../lib/shipping.schema.js";
import { welcomeDiscountPaise } from "./welcome-offer.js";
import { canShipOrder } from "./shipping.service.js";

type PlaceOrder = z.infer<typeof placeOrderSchema>;
const orderDetails = {
  items: { include: { product: { select: { images: { take: 1, orderBy: { position: "asc" }, select: { url: true } } } } } },
  payments: { select: { id: true, method: true, status: true, amountPaise: true, currency: true,
    provider: true, providerOrderId: true, providerPaymentId: true, recoveryReason: true, createdAt: true, updatedAt: true } },
  shipments: true,
  shippingJob: true,
} as const;
const customerOrderDetails = {
  ...orderDetails,
  payments: { select: { id: true, method: true, status: true, amountPaise: true, currency: true,
    provider: true, providerOrderId: true, providerPaymentId: true, createdAt: true, updatedAt: true } },
  shippingJob: { select: { state: true, awb: true, courier: true, trackingStatus: true } },
} as const;

async function transaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try { return await prisma.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }); }
    catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || !["P2034", "P2002"].includes(error.code) || attempt === 2) throw error;
    }
  }
  throw new Error("Order transaction failed");
}

export async function placeOrder(userId: bigint, email: string, input: PlaceOrder, method: "COD" | "ONLINE") {
  const orderNumber = `ORX-${input.requestId.toUpperCase()}`;
  return transaction(async (tx) => {
    const existing = await tx.order.findUnique({ where: { orderNumber }, include: orderDetails });
    if (existing) {
      if (existing.userId !== userId) throw new CartError(409, "Order request already used");
      if (existing.paymentMethod !== method) throw new CartError(409, "Order request already used for another payment method.");
      return existing;
    }
    const address = await tx.address.findFirst({ where: { id: BigInt(input.addressId), userId } });
    if (!address) throw new CartError(404, "Delivery address not found");
    const addressIssue = validateDeliveryAddress(address);
    if (addressIssue) throw new CartError(400, `${addressIssue} Please add a correct delivery address.`);
    const cart = input.buyNow ? null : await tx.cart.findUnique({ where: { userId }, include: { items: { include: { product: true }, orderBy: { productId: "asc" } } } });
    const directProduct = input.buyNow ? await tx.product.findUnique({ where: { id: BigInt(input.items[0].productId) } }) : null;
    if (input.buyNow && !directProduct) throw new CartError(404, "This product is no longer available.");
    const items = input.buyNow && directProduct ? [{ productId: directProduct.id, product: directProduct, quantity: 1 }] : cart?.items ?? [];
    if (!items.length) throw new CartError(400, "Your bag is empty");
    if (items.length !== input.items.length) throw new CartError(409, "Your bag changed. Please review checkout again.");
    const expected = new Map(input.items.map((item) => [item.productId, item]));
    let subtotal = 0;
    for (const item of items) {
      const requested = expected.get(item.productId.toString());
      if (!requested || requested.quantity !== item.quantity || requested.pricePaise !== item.product.pricePaise) throw new CartError(409, "Your bag or prices changed. Please review checkout again.");
      if (!item.product.isActive || item.product.stock < item.quantity) throw new CartError(409, `Insufficient stock for ${item.product.name}`);
      subtotal += item.quantity * item.product.pricePaise;
      if (!Number.isSafeInteger(subtotal) || subtotal > 2147483647) throw new CartError(400, "Order total is too large");
      const changed = await tx.product.updateMany({ where: { id: item.productId, isActive: true, stock: { gte: item.quantity }, pricePaise: item.product.pricePaise }, data: { stock: { decrement: item.quantity } } });
      if (changed.count !== 1) throw new CartError(409, `Stock or price changed for ${item.product.name}. Please review checkout again.`);
    }
    const discount = welcomeDiscountPaise(subtotal);
    const total = subtotal - discount;
    if (method === "ONLINE" && total < 100) throw new CartError(400, "Online payment requires a total of at least ₹1.");
    const order = await tx.order.create({ data: {
      orderNumber, userId, email, customerName: address.fullName, phone: address.phone,
      shippingLine1: address.line1, shippingLine2: address.line2, shippingCity: address.city,
      shippingState: address.state, shippingPostalCode: address.postalCode, shippingCountry: address.country,
      status: "PENDING", paymentMethod: method, buyNow: Boolean(input.buyNow), subtotalPaise: subtotal, shippingPaise: 0, discountPaise: discount, totalPaise: total,
      items: { create: items.map((item) => ({ productId: item.productId, productName: item.product.name, productSku: item.product.sku, unitPricePaise: item.product.pricePaise, quantity: item.quantity })) },
      payments: { create: { method, status: "PENDING", amountPaise: total, currency: "INR",
        ...(method === "ONLINE" ? { provider: "PHONEPE", providerOrderId: input.requestId, nextCheckAt: new Date(Date.now() + 22_000) } : {}) } },
      ...(method === "COD" ? { adminNotification: { create: {} } } : {}),
    }, include: orderDetails });
    if (cart && method === "COD") await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    return order;
  });
}

export function placeCodOrder(userId: bigint, email: string, input: PlaceOrder) {
  return placeOrder(userId, email, input, "COD");
}

export function listCustomerOrders(userId: bigint) {
  return prisma.order.findMany({ where: { userId }, include: customerOrderDetails, orderBy: { createdAt: "desc" } });
}
export function getCustomerOrder(userId: bigint, orderNumber: string) {
  return prisma.order.findFirst({ where: { userId, orderNumber }, include: customerOrderDetails });
}
export function listAdminOrders() {
  return prisma.order.findMany({ include: orderDetails, orderBy: { createdAt: "desc" } });
}
export function getAdminOrder(orderNumber: string) {
  return prisma.order.findUniqueOrThrow({ where: { orderNumber }, include: orderDetails });
}

const nextStatuses: Record<string, string[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["SHIPPED", "DELIVERED", "CANCELLED"],
  PROCESSING: ["SHIPPED", "DELIVERED", "CANCELLED"],
  SHIPPED: ["DELIVERED"], DELIVERED: [], CANCELLED: [], RETURNED: [],
};

export function updateOrderStatus(orderNumber: string, status: string, customerId?: bigint, parcel?: Parcel) {
  return transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { orderNumber }, include: orderDetails });
    if (!order || (customerId !== undefined && order.userId !== customerId)) throw new CartError(404, "Order not found");
    if (customerId !== undefined && (status !== "CANCELLED" || order.paymentMethod !== "COD")) throw new CartError(409, "This order cannot be cancelled online");
    if (order.status === status) return order;
    if (order.shippingJob?.state === "REVIEW" && ["REFUND_REVIEW", "PAYMENT_REVIEW", "DELIVERY_EXCEPTION"].includes(order.shippingJob.failedStep ?? "")) {
      throw new CartError(409, "Resolve the delivery or payment exception before changing this order.");
    }
    if (!canShipOrder(order)) {
      throw new CartError(409, "Online payment must be verified before changing this order.");
    }
    if (order.paymentMethod === "ONLINE" && status === "CANCELLED") {
      throw new CartError(409, "Paid online orders require a refund before cancellation.");
    }
    if (shippingEnabled() && status !== "CONFIRMED" && order.status === "PENDING" && status !== "CANCELLED") throw new CartError(409, "Confirm the order to book delivery first.");
    if (!nextStatuses[order.status]?.includes(status)) throw new CartError(409, "This order status change is not allowed");
    if (customerId !== undefined && !["PENDING", "CONFIRMED", "PROCESSING"].includes(order.status)) throw new CartError(409, "This order cannot be cancelled online");
    if (status === "CANCELLED") {
      if (order.shippingJob && !["QUEUED", "STOPPED"].includes(order.shippingJob.state)) throw new CartError(409, "Shipment booking has started. Contact support to cancel this order.");
      if (order.shippingJob) await tx.shippingJob.update({ where: { orderId: order.id }, data: { state: "STOPPED" } });
      if (order.payments.some((payment) => payment.status === "PAID")) throw new CartError(409, "A paid order cannot be cancelled here");
      for (const item of order.items) if (item.productId) await tx.product.update({ where: { id: item.productId }, data: { stock: { increment: item.quantity } } });
      await tx.payment.updateMany({ where: { orderId: order.id, status: "PENDING" }, data: { status: "CANCELLED" } });
    }
    if (order.shippingJob && !["CANCELLED", "CONFIRMED"].includes(status)) throw new CartError(409, "Shipment stages are updated by Shiprocket.");
    if (status === "CONFIRMED" && shippingEnabled() && !order.shippingJob) {
      if (!parcel) throw new CartError(400, "Enter the packed parcel weight and dimensions.");
      await tx.shippingJob.create({ data: { orderId: order.id, ...parcel } });
    }
    return tx.order.update({ where: { id: order.id }, data: { status: status as "CONFIRMED" | "PROCESSING" | "SHIPPED" | "DELIVERED" | "CANCELLED" }, include: orderDetails });
  });
}

export async function cancelCustomerOrder(userId: bigint, orderNumber: string) {
  await updateOrderStatus(orderNumber, "CANCELLED", userId);
  return getCustomerOrder(userId, orderNumber);
}

export function markCodPaid(orderNumber: string) {
  return transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { orderNumber }, include: orderDetails });
    if (!order) throw new CartError(404, "Order not found");
    if (order.paymentMethod !== "COD" || order.status !== "DELIVERED") throw new CartError(409, "COD payment can be marked collected after delivery");
    await tx.payment.updateMany({ where: { orderId: order.id, method: "COD", status: "PENDING" }, data: { status: "PAID" } });
    return tx.order.findUniqueOrThrow({ where: { id: order.id }, include: orderDetails });
  });
}
