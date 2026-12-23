import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import "dotenv/config";

test("two simultaneous customers cannot buy the last item; cancellation and shipment cannot both win", { skip: process.env.RUN_DB_INTEGRATION !== "1" }, async () => {
  const databaseName = new URL(process.env.DATABASE_URL).pathname.slice(1).toLowerCase();
  if (!databaseName.includes("test")) throw new Error("Integration tests require a database with 'test' in its name.");
  const prisma = (await import("./dist/lib/prisma.js")).default;
  const { placeCodOrder, updateOrderStatus, cancelCustomerOrder } = await import("./dist/services/order.service.js");
  const suffix = randomUUID();
  const users = [];
  let product;
  try {
    product = await prisma.product.create({ data: { name: "Concurrency test product", slug: `concurrency-${suffix}`, pricePaise: 10000, stock: 1, isActive: true } });
    for (let i = 0; i < 2; i++) {
      const user = await prisma.user.create({ data: { name: "Concurrency test", email: `concurrency-${suffix}-${i}@example.invalid`, passwordHash: "test-only", emailVerifiedAt: new Date() } });
      users.push(user);
      await prisma.address.create({ data: { userId: user.id, fullName: "Test Customer", phone: "9876543210", line1: "Test street", city: "Delhi", state: "Delhi", postalCode: "110001", country: "India" } });
      await prisma.cart.create({ data: { userId: user.id, items: { create: { productId: product.id, quantity: 1 } } } });
    }
    const results = await Promise.allSettled(users.map(async (user) => {
      const address = await prisma.address.findFirstOrThrow({ where: { userId: user.id } });
      return placeCodOrder(user.id, user.email, { addressId: address.id.toString(), requestId: randomUUID(), items: [{ productId: product.id.toString(), quantity: 1, pricePaise: 10000 }] });
    }));
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock, 0);
    const winner = results.find((result) => result.status === "fulfilled").value;
    await updateOrderStatus(winner.orderNumber, "CONFIRMED");
    const outcomes = await Promise.allSettled([updateOrderStatus(winner.orderNumber, "SHIPPED"), cancelCustomerOrder(winner.userId, winner.orderNumber)]);
    assert.equal(outcomes.filter((result) => result.status === "fulfilled").length, 1);
    const finalOrder = await prisma.order.findUniqueOrThrow({ where: { id: winner.id } });
    const finalProduct = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    assert.ok(["SHIPPED", "CANCELLED"].includes(finalOrder.status));
    assert.equal(finalProduct.stock, finalOrder.status === "CANCELLED" ? 1 : 0);
  } finally {
    const ids = users.map((user) => user.id);
    if (ids.length) {
      const orders = await prisma.order.findMany({ where: { userId: { in: ids } }, select: { id: true } });
      const orderIds = orders.map((order) => order.id);
      await prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.payment.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
      await prisma.cartItem.deleteMany({ where: { cart: { userId: { in: ids } } } });
      await prisma.cart.deleteMany({ where: { userId: { in: ids } } });
      await prisma.address.deleteMany({ where: { userId: { in: ids } } });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
    if (product) await prisma.product.delete({ where: { id: product.id } });
    await prisma.$disconnect();
  }
});
