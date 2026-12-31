import app from './app.js';
import { config } from './config/env.js';
import { startShippingWorker } from './services/shipping.service.js';
import { startAdminOrderNotificationWorker } from './services/admin-order-notification.service.js';
import { startPhonepeWorker } from './services/phonepe.service.js';

const host = process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1';
const server = app.listen(config.PORT, host, () => {
  console.log(`API listening on ${host}:${config.PORT}`);
});
const stopShippingWorker = startShippingWorker();
const stopAdminOrderNotificationWorker = startAdminOrderNotificationWorker();
const stopPhonepeWorker = startPhonepeWorker();
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => { stopShippingWorker(); stopAdminOrderNotificationWorker(); stopPhonepeWorker(); server.close(() => process.exit(0)); });
}
