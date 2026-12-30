import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const db = new URL(process.env.DATABASE_URL || 'postgresql://invalid/invalid');
if (!['127.0.0.1', 'localhost'].includes(db.hostname) || !['/orionix_notification_test', '/orionix_notification_test_v2', '/orionix_notification_test_v3', '/orionix_welcome_test'].includes(db.pathname)) throw new Error('Use the dedicated local notification test database.');
process.env.SHIPROCKET_ENABLED = 'false';
process.env.RESEND_API_KEY = 'test-key';
process.env.RESEND_FROM = 'Orionix <orders@example.test>';
process.env.ADMIN_ORDER_EMAIL = 'admin@example.test';
process.env.FRONTEND_URL = 'http://127.0.0.1:5173';
const { default: prisma } = await import('./dist/lib/prisma.js');
const { placeCodOrder } = await import('./dist/services/order.service.js');
const { processAdminOrderNotifications } = await import('./dist/services/admin-order-notification.service.js');
const originalFetch = globalThis.fetch;
let calls = [];
let lastOrderNumber = '';
globalThis.fetch = async (url, options) => {
  assert.equal(String(url), 'https://api.resend.com/emails');
  calls.push({ headers: options.headers, body: options.body });
  return calls.length === 1 ? new Response('', { status: 503 }) : Response.json({ id: 'test-email' });
};

test('new orders create one durable notification; failed emails retry without blocking or duplicating the order', async () => {
  const suffix = randomUUID();
  const user = await prisma.user.create({ data: { name: 'Test', email: `test-${suffix}@example.test`, passwordHash: 'unused', emailVerifiedAt: new Date() } });
  const product = await prisma.product.create({ data: { name: 'Test product', slug: `test-${suffix}`, pricePaise: 34900, stock: 5, isActive: true } });
  const address = await prisma.address.create({ data: { userId: user.id, fullName: 'Test', phone: '9999999999', line1: 'Test', city: 'Delhi', state: 'Delhi', postalCode: '110059', country: 'India' } });
  await prisma.cart.create({ data: { userId: user.id, items: { create: { productId: product.id, quantity: 1 } } } });
  const input = { addressId: String(address.id), requestId: randomUUID(), items: [{ productId: String(product.id), quantity: 1, pricePaise: 34900 }] };
  const order = await placeCodOrder(user.id, user.email, input);
  lastOrderNumber = order.orderNumber;
  const repeated = await placeCodOrder(user.id, user.email, input);
  assert.equal(order.id, repeated.id);
  assert.equal(await prisma.adminOrderNotification.count({ where: { orderId: order.id } }), 1);
  delete process.env.ADMIN_ORDER_EMAIL;
  await processAdminOrderNotifications();
  assert.equal(calls.length, 0);
  assert.equal((await prisma.adminOrderNotification.findUniqueOrThrow({ where: { orderId: order.id } })).status, 'PENDING');
  process.env.ADMIN_ORDER_EMAIL = 'admin@example.test';
  await processAdminOrderNotifications();
  let notification = await prisma.adminOrderNotification.findUniqueOrThrow({ where: { orderId: order.id } });
  assert.equal(notification.status, 'PENDING');
  assert.equal(notification.attempts, 1);
  assert.match(notification.lastError, /503/);
  assert.equal((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status, 'PENDING');
  process.env.ADMIN_ORDER_EMAIL = 'different@example.test';
  await prisma.order.update({ where: { id: order.id }, data: { subtotalPaise: 35900, totalPaise: 30900 } });
  await prisma.adminOrderNotification.update({ where: { id: notification.id }, data: { nextAttemptAt: new Date(0) } });
  await Promise.all([processAdminOrderNotifications(), processAdminOrderNotifications()]);
  notification = await prisma.adminOrderNotification.findUniqueOrThrow({ where: { orderId: order.id } });
  assert.equal(notification.status, 'SENT');
  assert.equal(notification.attempts, 2);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].headers['Idempotency-Key'], calls[1].headers['Idempotency-Key']);
  assert.equal(calls[0].body, calls[1].body);
  assert.match(JSON.parse(calls[1].body).html, /A customer has placed an order/);
  assert.match(JSON.parse(calls[1].body).html, /Review order/);
  assert.deepEqual(JSON.parse(calls[1].body).to, ['admin@example.test']);
  assert.ok(!calls[1].body.includes(user.email));
  await processAdminOrderNotifications();
  assert.equal(calls.length, 2);
});

test('notification summary is available only to admins', async () => {
  const { default: app } = await import('./dist/app.js');
  const { createSession } = await import('./dist/services/Auth/session.service.js');
  const suffix = randomUUID();
  const admin = await prisma.user.create({ data: { name: 'Admin', email: `admin-${suffix}@example.test`, passwordHash: 'unused', role: 'ADMIN' } });
  const customer = await prisma.user.create({ data: { name: 'Customer', email: `customer-${suffix}@example.test`, passwordHash: 'unused', role: 'CUSTOMER' } });
  const adminToken = await createSession(admin.id);
  const customerToken = await createSession(customer.id);
  const server = await new Promise(resolve => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)); });
  try {
    const endpoint = `http://127.0.0.1:${server.address().port}/api/admin/order-notifications/summary`;
    assert.equal((await originalFetch(endpoint)).status, 401);
    assert.equal((await originalFetch(endpoint, { headers: { cookie: `session=${customerToken}` } })).status, 403);
    const response = await originalFetch(endpoint, { headers: { cookie: `session=${adminToken}` } });
    assert.equal(response.status, 200);
    const summary = await response.json();
    assert.equal(summary.pendingOrders >= 1, true);
    assert.equal(summary.emailConfigured, true);
    const update = await originalFetch(`http://127.0.0.1:${server.address().port}/api/admin/orders/${encodeURIComponent(lastOrderNumber)}/status`, { method: 'PATCH', headers: { cookie: `session=${adminToken}`, origin: 'http://127.0.0.1:5173', 'content-type': 'application/json' }, body: JSON.stringify({ status: 'CONFIRMED' }) });
    assert.equal(update.status, 200);
    const after = await originalFetch(endpoint, { headers: { cookie: `session=${adminToken}` } });
    assert.equal((await after.json()).pendingOrders, summary.pendingOrders - 1);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('an old uncertain email is marked for review instead of being sent again', async () => {
  const order = await prisma.order.create({ data: {
    orderNumber: `TEST-${randomUUID()}`, customerName: 'Test', phone: '9999999999', shippingLine1: 'Test', shippingCity: 'Delhi', shippingState: 'Delhi', shippingPostalCode: '110059', shippingCountry: 'India', status: 'PENDING', paymentMethod: 'COD', subtotalPaise: 100, totalPaise: 100,
    adminNotification: { create: { firstAttemptAt: new Date(Date.now() - 24 * 60 * 60 * 1000), recipient: 'admin@example.test', sender: 'Orionix <orders@example.test>', attempts: 1 } },
  }, include: { adminNotification: true } });
  const before = calls.length;
  await processAdminOrderNotifications();
  assert.equal(calls.length, before);
  assert.equal((await prisma.adminOrderNotification.findUniqueOrThrow({ where: { orderId: order.id } })).status, 'REVIEW');
});

test.after(async () => { globalThis.fetch = originalFetch; await prisma.$disconnect(); });
