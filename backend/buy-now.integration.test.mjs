import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const db = new URL(process.env.DATABASE_URL || 'postgresql://invalid/invalid');
if (!['127.0.0.1', 'localhost'].includes(db.hostname) || db.pathname !== '/orionix_welcome_test') throw new Error('Use the dedicated local welcome test database.');
process.env.SHIPROCKET_ENABLED = 'false';
process.env.ADMIN_ORDER_EMAIL = 'disabled';
process.env.FRONTEND_URL = 'http://127.0.0.1:5173';
const prisma = (await import('./dist/lib/prisma.js')).default;
const { placeCodOrder } = await import('./dist/services/order.service.js');
const { previewCheckout } = await import('./dist/services/checkout.service.js');
const { placeOrderSchema } = await import('./dist/lib/order.schema.js');

test('buy now orders just one product and preserves the entire cart', async () => {
  const suffix = randomUUID();
  const user = await prisma.user.create({ data: { name: 'Buy now test', email: `buy-${suffix}@example.test`, passwordHash: 'unused', emailVerifiedAt: new Date() } });
  const address = await prisma.address.create({ data: { userId: user.id, fullName: 'Test', phone: '9999999999', line1: 'Test', city: 'Delhi', state: 'Delhi', postalCode: '110059', country: 'India' } });
  const first = await prisma.product.create({ data: { name: 'Direct product', slug: `direct-${suffix}`, pricePaise: 44900, stock: 5, isActive: true } });
  const other = await prisma.product.create({ data: { name: 'Cart product', slug: `cart-${suffix}`, pricePaise: 29900, stock: 5, isActive: true } });
  const cart = await prisma.cart.create({ data: { userId: user.id, items: { create: [{ productId: first.id, quantity: 2 }, { productId: other.id, quantity: 1 }] } } });
  const preview = await previewCheckout({ userId: user.id }, 'COD', String(first.id));
  assert.equal(preview.items.length, 1);
  assert.equal(preview.items[0].quantity, 1);
  assert.equal(preview.totalPaise, 39900);
  const input = { addressId: String(address.id), requestId: randomUUID(), buyNow: true, items: [{ productId: String(first.id), quantity: 1, pricePaise: 44900 }] };
  assert.equal(placeOrderSchema.safeParse({ ...input, items: [{ ...input.items[0], quantity: 2 }] }).success, false);
  await assert.rejects(placeCodOrder(user.id, user.email, { ...input, items: [{ ...input.items[0], pricePaise: 1 }] }));
  const order = await placeCodOrder(user.id, user.email, input);
  assert.equal(order.totalPaise, 39900);
  assert.equal(order.discountPaise, 5000);
  assert.equal(order.items.length, 1);
  assert.equal(order.items[0].quantity, 1);
  assert.equal(order.payments[0].amountPaise, 39900);
  assert.equal((await placeCodOrder(user.id, user.email, input)).id, order.id);
  const remaining = await prisma.cartItem.findMany({ where: { cartId: cart.id }, orderBy: { productId: 'asc' } });
  assert.deepEqual(remaining.map(item => [item.productId, item.quantity]), [[first.id, 2], [other.id, 1]]);
  assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: first.id } })).stock, 4);
  await prisma.product.update({ where: { id: first.id }, data: { stock: 0 } });
  assert.equal((await previewCheckout({ userId: user.id }, 'COD', String(first.id))).orderPlacementEnabled, false);
  await assert.rejects(placeCodOrder(user.id, user.email, { ...input, requestId: randomUUID() }));
  assert.equal(await prisma.cartItem.count({ where: { cartId: cart.id } }), 2);
});

test('authenticated checkout API accepts buy now and keeps the saved bag', async () => {
  const suffix = randomUUID();
  const user = await prisma.user.create({ data: { name: 'API test', email: `buy-api-${suffix}@example.test`, passwordHash: 'unused', emailVerifiedAt: new Date() } });
  const address = await prisma.address.create({ data: { userId: user.id, fullName: 'Test', phone: '9999999999', line1: 'Test', city: 'Delhi', state: 'Delhi', postalCode: '110059', country: 'India' } });
  const product = await prisma.product.create({ data: { name: 'Direct product', slug: `api-direct-${suffix}`, pricePaise: 44900, stock: 5, isActive: true } });
  const cart = await prisma.cart.create({ data: { userId: user.id, items: { create: { productId: product.id, quantity: 2 } } } });
  const { default: app } = await import('./dist/app.js');
  const { createSession } = await import('./dist/services/Auth/session.service.js');
  const token = await createSession(user.id);
  const server = await new Promise(resolve => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)); });
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const headers = { cookie: `session=${token}; guest_cart=test`, origin: 'http://127.0.0.1:5173', 'content-type': 'application/json' };
    const body = { addressId: String(address.id), requestId: randomUUID(), buyNow: true, items: [{ productId: String(product.id), quantity: 1, pricePaise: 44900 }] };
    const anonymous = await fetch(`${base}/api/orders`, { method: 'POST', headers: { origin: 'http://127.0.0.1:5173', 'content-type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal(anonymous.status, 401);
    const response = await fetch(`${base}/api/orders`, { method: 'POST', headers, body: JSON.stringify(body) });
    assert.equal(response.status, 201);
    assert.equal((await response.json()).totalPaise, 39900);
    assert.equal((await prisma.cartItem.findFirstOrThrow({ where: { cartId: cart.id } })).quantity, 2);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test.after(async () => { await prisma.$disconnect(); });
