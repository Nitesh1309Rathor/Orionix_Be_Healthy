import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { config } from '../config/env.js';
import { adminOrderEmailHtml } from './admin-order-email.js';

const emailSchema = z.string().trim().email().max(254);
const leaseMs = 30_000;
const maxRetryWindowMs = 23 * 60 * 60 * 1000;
let busy = false;

export function notificationEmailConfigured() {
  return !!process.env.RESEND_API_KEY && !!process.env.RESEND_FROM?.trim() && emailSchema.safeParse(process.env.ADMIN_ORDER_EMAIL).success;
}

export async function processAdminOrderNotifications() {
  if (busy || !notificationEmailConfigured()) return;
  busy = true;
  try {
    for (let count = 0; count < 10; count++) {
      const now = new Date();
      const candidate = await prisma.adminOrderNotification.findFirst({
        where: { status: 'PENDING', nextAttemptAt: { lte: now }, OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }] },
        orderBy: { createdAt: 'asc' }, include: { order: { select: { orderNumber: true, totalPaise: true } } },
      });
      if (!candidate) break;
      const lockToken = randomUUID();
      const claim = await prisma.adminOrderNotification.updateMany({
        where: { id: candidate.id, status: 'PENDING', nextAttemptAt: { lte: now }, OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }] },
        data: { lockToken, lockedUntil: new Date(now.getTime() + leaseMs) },
      });
      if (!claim.count) continue;
      if (candidate.firstAttemptAt && now.getTime() - candidate.firstAttemptAt.getTime() >= maxRetryWindowMs) {
        await prisma.adminOrderNotification.updateMany({ where: { id: candidate.id, lockToken }, data: { status: 'REVIEW', lastError: 'Email delivery needs review.', lockedUntil: null, lockToken: null } });
        continue;
      }
      const recipient = candidate.recipient ?? emailSchema.parse(process.env.ADMIN_ORDER_EMAIL);
      const sender = candidate.sender ?? process.env.RESEND_FROM!.trim();
      const subject = candidate.subject ?? `New Orionix order ${candidate.order.orderNumber}`;
      const body = candidate.body ?? `A customer placed a new Orionix order.\n\nOrder: ${candidate.order.orderNumber}\nTotal: ₹${(candidate.order.totalPaise / 100).toFixed(2)}\n\nOpen the admin dashboard to review its current status and confirm it.`;
      // Previously attempted plain-text emails must retain their exact payload on retry.
      const htmlBody = candidate.htmlBody ?? (candidate.firstAttemptAt ? null : adminOrderEmailHtml(candidate.order.orderNumber, candidate.order.totalPaise, config.FRONTEND_URL));
      const prepared = await prisma.adminOrderNotification.updateMany({ where: { id: candidate.id, status: 'PENDING', lockToken }, data: { recipient, sender, subject, body, htmlBody, firstAttemptAt: candidate.firstAttemptAt ?? now, attempts: { increment: 1 } } });
      if (!prepared.count) continue;
      try {
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `admin-order/${candidate.order.orderNumber}` },
          body: JSON.stringify({ from: sender, to: [recipient], subject, text: body, ...(htmlBody ? { html: htmlBody } : {}) }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        await prisma.adminOrderNotification.updateMany({ where: { id: candidate.id, lockToken }, data: { status: 'SENT', sentAt: new Date(), lastError: null, lockedUntil: null, lockToken: null } });
      } catch (error) {
        const message = error instanceof Error && /^HTTP \d{3}$/.test(error.message) ? `Email provider ${error.message}.` : 'Email delivery request failed.';
        const delay = Math.min(30 * 60_000, 30_000 * 2 ** Math.min(candidate.attempts, 6));
        await prisma.adminOrderNotification.updateMany({ where: { id: candidate.id, lockToken }, data: { lastError: message, nextAttemptAt: new Date(Date.now() + delay), lockedUntil: null, lockToken: null } });
      }
    }
  } catch { console.error('Admin order notification processing failed.'); }
  finally { busy = false; }
}

export function startAdminOrderNotificationWorker() {
  const timer = setInterval(() => void processAdminOrderNotifications(), 30_000);
  timer.unref();
  void processAdminOrderNotifications();
  return () => clearInterval(timer);
}
