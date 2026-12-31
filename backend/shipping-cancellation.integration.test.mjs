import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const db = new URL(process.env.DATABASE_URL || 'postgresql://invalid/invalid');
if (!['127.0.0.1', 'localhost'].includes(db.hostname) || db.pathname !== '/orionix_cancel_sync_test') throw new Error('Use the dedicated local cancellation test database.');
process.env.SHIPROCKET_ENABLED = 'false';
process.env.SHIPROCKET_EMAIL = 'test@example.test';
process.env.SHIPROCKET_PASSWORD = 'test-password';
process.env.SHIPROCKET_PICKUP_LOCATION = 'test';
process.env.FRONTEND_URL = 'http://127.0.0.1:5173';
const { default: prisma } = await import('./dist/lib/prisma.js');
const { reconcileCancelledOrder } = await import('./dist/services/shipping-cancellation.js');
let status = 'NEW';
let channelOrderId = '';
const originalFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  const path = String(url);
  if (path.endsWith('/auth/login')) return Response.json({ token: 'test-token' });
  assert.match(path, /\/orders\?/);
  assert.equal(options.method, 'GET');
  assert.equal(new URL(path).searchParams.get('filter'), channelOrderId);
  assert.equal(new URL(path).searchParams.get('filter_by'), 'channel_order_id');
  return Response.json({ data: [{ id: 12345, channel_order_id: channelOrderId, status }] });
};

test('reconciliation restores stock exactly once only for a verified cancelled order', async () => {
  const suffix = randomUUID();
  channelOrderId = `TEST-${suffix}`;
  const product = await prisma.product.create({ data: { name: 'Cancellation test', slug: `test-${suffix}`, pricePaise: 100, stock: 3 } });
  const order = await prisma.order.create({ data: {
    orderNumber: channelOrderId, customerName: 'Test', phone: '9999999999', shippingLine1: 'Test', shippingCity: 'Delhi', shippingState: 'Delhi', shippingPostalCode: '110059', shippingCountry: 'India', status: 'CONFIRMED', paymentMethod: 'COD', subtotalPaise: 200, totalPaise: 200,
    items: { create: { productId: product.id, productName: 'Cancellation test', unitPricePaise: 100, quantity: 2 } },
    payments: { create: { method: 'COD', amountPaise: 200, status: 'PENDING' } },
    shippingJob: { create: { state: 'PICKUP', providerOrderId: '12345', shipmentId: '6789', awb: `T${suffix.replaceAll('-', '')}`, weightKg: 0.5, lengthCm: 10, breadthCm: 10, heightCm: 5 } },
  } });
  await assert.rejects(reconcileCancelledOrder(channelOrderId), /has not confirmed/);
  assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock, 3);
  status = 'CANCELED';
  await prisma.payment.updateMany({ where: { orderId: order.id }, data: { status: 'PAID' } });
  await assert.rejects(reconcileCancelledOrder(channelOrderId), /refund review/);
  assert.equal((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status, 'CONFIRMED');
  const review = await prisma.shippingJob.findUniqueOrThrow({ where: { orderId: order.id } });
  assert.equal(review.state, 'REVIEW');
  assert.equal(review.failedStep, 'REFUND_REVIEW');
  assert.equal(review.nextCheckAt, null);
  assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock, 3);
  await prisma.payment.updateMany({ where: { orderId: order.id }, data: { status: 'PENDING' } });
  const calls = await Promise.allSettled([reconcileCancelledOrder(channelOrderId), reconcileCancelledOrder(channelOrderId)]);
  assert.ok(calls.some(result => result.status === 'fulfilled'));
  await reconcileCancelledOrder(channelOrderId);
  assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock, 5);
  const updated = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { shippingJob: true, payments: true } });
  assert.equal(updated.status, 'CANCELLED');
  assert.equal(updated.shippingJob.state, 'CANCELLED');
  assert.equal(updated.payments[0].status, 'CANCELLED');
});

test('admin endpoint checks access and syncs an already cancelled order while booking is disabled', async () => {
  const { default: app } = await import('./dist/app.js');
  const { createSession } = await import('./dist/services/Auth/session.service.js');
  const suffix = randomUUID();
  const admin = await prisma.user.create({ data: { name: 'Admin', email: `admin-${suffix}@example.test`, passwordHash: 'unused', role: 'ADMIN' } });
  const customer = await prisma.user.create({ data: { name: 'Customer', email: `customer-${suffix}@example.test`, passwordHash: 'unused', role: 'CUSTOMER', emailVerifiedAt: new Date() } });
  const adminToken = await createSession(admin.id);
  const customerToken = await createSession(customer.id);
  channelOrderId = `TEST-${suffix}`;
  status = 'CANCELLED';
  const order = await prisma.order.create({ data: {
    orderNumber: channelOrderId, userId: customer.id, customerName: 'Test', phone: '9999999999', shippingLine1: 'Test', shippingCity: 'Delhi', shippingState: 'Delhi', shippingPostalCode: '110059', shippingCountry: 'India', status: 'CONFIRMED', paymentMethod: 'COD', subtotalPaise: 200, totalPaise: 200,
    payments: { create: { method: 'COD', amountPaise: 200, status: 'PENDING' } },
    shippingJob: { create: { state: 'PICKUP', providerOrderId: '12345', shipmentId: '6789', awb: `T${suffix.replaceAll('-', '')}`, weightKg: 0.5, lengthCm: 10, breadthCm: 10, heightCm: 5 } },
  } });
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  try {
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const endpoint = `${base}/admin/orders/${encodeURIComponent(channelOrderId)}/shipping/sync-cancellation`;
    const headers = { origin: 'http://127.0.0.1:5173' };
    assert.equal((await originalFetch(endpoint, { method: 'POST', headers })).status, 401);
    assert.equal((await originalFetch(endpoint, { method: 'POST', headers: { ...headers, cookie: `session=${customerToken}` } })).status, 403);
    const result = await originalFetch(endpoint, { method: 'POST', headers: { ...headers, cookie: `session=${adminToken}` } });
    assert.equal(result.status, 200);
    assert.equal((await result.json()).status, 'CANCELLED');
    const visible = await originalFetch(`${base}/orders/${encodeURIComponent(channelOrderId)}`, { headers: { cookie: `session=${customerToken}` } });
    assert.equal((await visible.json()).status, 'CANCELLED');
    assert.equal((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status, 'CANCELLED');
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('worker detects a cancelled provider order and stops polling', async () => {
  const { startShippingWorker } = await import('./dist/services/shipping.service.js');
  const suffix = randomUUID();
  channelOrderId = `TEST-${suffix}`;
  status = 'CANCELED';
  const order = await prisma.order.create({ data: {
    orderNumber: channelOrderId, customerName: 'Test', phone: '9999999999', shippingLine1: 'Test', shippingCity: 'Delhi', shippingState: 'Delhi', shippingPostalCode: '110059', shippingCountry: 'India', status: 'CONFIRMED', paymentMethod: 'COD', subtotalPaise: 200, totalPaise: 200,
    shippingJob: { create: { state: 'PICKUP', providerOrderId: '12345', shipmentId: '6789', awb: `T${suffix.replaceAll('-', '')}`, weightKg: 0.5, lengthCm: 10, breadthCm: 10, heightCm: 5, nextCheckAt: new Date(0) } },
  } });
  process.env.SHIPROCKET_ENABLED = 'true';
  const stop = startShippingWorker();
  try {
    let updated;
    for (let i = 0; i < 50; i++) {
      await new Promise(resolve => setTimeout(resolve, 100));
      updated = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { shippingJob: true } });
      if (updated.status === 'CANCELLED') break;
    }
    assert.equal(updated.status, 'CANCELLED');
    assert.equal(updated.shippingJob.state, 'CANCELLED');
    assert.equal(updated.shippingJob.nextCheckAt, null);
  } finally { stop(); process.env.SHIPROCKET_ENABLED = 'false'; }
});

test.after(async () => { globalThis.fetch = originalFetch; await prisma.$disconnect(); });
