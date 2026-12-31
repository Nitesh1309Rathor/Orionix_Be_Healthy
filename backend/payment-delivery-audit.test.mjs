import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const db = new URL(process.env.DATABASE_URL || 'postgresql://invalid/invalid');
if (!['127.0.0.1', 'localhost'].includes(db.hostname) || db.pathname !== '/orionix_welcome_test') {
  throw new Error('Use the isolated local orionix_welcome_test database.');
}
process.env.PHONEPE_ENABLED = 'false';
process.env.SHIPROCKET_ENABLED = 'true';
process.env.SHIPROCKET_EMAIL = 'test@example.test';
process.env.SHIPROCKET_PASSWORD = 'test-password';
process.env.SHIPROCKET_PICKUP_LOCATION = 'Test';
const prisma = (await import('./dist/lib/prisma.js')).default;
const { advanceShippingJob, syncShippingTracking, queueExistingOrder } = await import('./dist/services/shipping.service.js');
const parcel = { weightKg: 0.5, lengthCm: 10, breadthCm: 10, heightCm: 5 };
const originalFetch = globalThis.fetch;

async function fixture(method = 'COD', state = 'QUEUED') {
  return prisma.order.create({ data: {
    orderNumber: `AUDIT-${randomUUID()}`, customerName: 'Test', phone: '9999999999', email: 'test@example.test',
    shippingLine1: 'Test', shippingCity: 'Delhi', shippingState: 'Delhi', shippingPostalCode: '110059', shippingCountry: 'India',
    status: 'CONFIRMED', paymentMethod: method, subtotalPaise: 44900, discountPaise: 5000, totalPaise: 39900,
    payments: { create: { method, status: 'PENDING', amountPaise: 39900 } },
    shippingJob: { create: { ...parcel, state, ...(state === 'PICKUP' ? { providerOrderId: '123', shipmentId: '456', awb: `A${randomUUID().replaceAll('-', '')}`, nextCheckAt: new Date(0) } : {}) } },
  }, include: { shippingJob: true } });
}

test('unpaid online orders cannot be booked or advanced', async () => {
  const order = await fixture('ONLINE');
  await assert.rejects(queueExistingOrder(order.orderNumber, parcel), /payment must be verified/);
  globalThis.fetch = async () => { throw new Error('Unexpected external request'); };
  await advanceShippingJob(order.shippingJob.id);
  const job = await prisma.shippingJob.findUniqueOrThrow({ where: { id: order.shippingJob.id } });
  assert.equal(job.state, 'REVIEW');
  assert.equal(job.failedStep, 'PAYMENT_REVIEW');
});

test('an AWB assigned during creation is not assigned again', async () => {
  const order = await fixture();
  const calls = [];
  const awb = `A${randomUUID().replaceAll('-', '')}`;
  globalThis.fetch = async url => {
    calls.push(String(url));
    if (String(url).endsWith('/auth/login')) return Response.json({ token: 'test-token' });
    if (String(url).endsWith('/orders/create/adhoc')) return Response.json({ status_code: 1, status: 'NEW', order_id: 123, shipment_id: 456, awb_code: awb, courier_name: 'Test' });
    throw new Error('Unexpected external request');
  };
  await advanceShippingJob(order.shippingJob.id);
  const job = await prisma.shippingJob.findUniqueOrThrow({ where: { id: order.shippingJob.id } });
  assert.equal(job.state, 'ASSIGNED');
  assert.equal(job.awb, awb);
  assert.equal(calls.some(url => url.includes('/courier/assign/awb')), false);
});

test('RTO scans require review and do not mark the order delivered', async () => {
  const order = await fixture('COD', 'PICKUP');
  globalThis.fetch = async url => {
    if (String(url).includes('/orders?')) return Response.json({ data: [{ id: 123, channel_order_id: order.orderNumber, status: 'SHIPPED' }] });
    if (String(url).includes('/courier/track/awb/')) return Response.json({ tracking_data: { track_status: 1, shipment_status: 9,
      shipment_track: [{ awb_code: order.shippingJob.awb, shipment_id: 456, order_id: 123, current_status: 'RTO initiated' }] } });
    throw new Error('Unexpected external request');
  };
  await syncShippingTracking(order.shippingJob.id);
  const updated = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { shippingJob: true } });
  assert.equal(updated.status, 'CONFIRMED');
  assert.equal(updated.shippingJob.state, 'REVIEW');
  assert.equal(updated.shippingJob.failedStep, 'DELIVERY_EXCEPTION');
  assert.equal(updated.shippingJob.nextCheckAt, null);
});

test.after(async () => { globalThis.fetch = originalFetch; await prisma.$disconnect(); });
