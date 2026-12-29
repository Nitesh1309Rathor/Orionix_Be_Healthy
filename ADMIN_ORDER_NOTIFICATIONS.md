# Admin order notifications

New COD orders create an email notification in the same database transaction as the order. The admin dashboard displays the number of orders currently awaiting confirmation and refreshes it while open. The count is pending orders, not a separate unread-message count.

## Backend configuration

Set `ADMIN_ORDER_EMAIL` to the email address that should receive new-order alerts in the backend environment. The backend also needs the existing `RESEND_API_KEY` and `RESEND_FROM` settings. Use a sender domain authorized in Resend. The address used for alerts does not have to be the admin login email.

Deploy the `admin_order_notifications` database migration before deploying the backend code that creates notifications. Check the target database carefully and make a backup according to your normal production procedure. Deploy the backend and frontend together. Do not put the Resend API key in the frontend or in source control.

The email states the order number and total and tells the admin to open the dashboard. It is created for new orders only; existing orders are not emailed retroactively. When notification settings are missing, new notifications remain queued until they are configured. The dashboard warns if email settings are missing or deliveries need attention.

## Delivery behavior

The backend attempts delivery shortly after an order is created and retries failed requests with backoff. A persisted queue keeps unsent notifications across restarts. Resend idempotency keys help prevent duplicate sends during retries within its 24-hour window. The recipient and message are saved on the first attempt; changing the configured address does not redirect an already attempted notification. Unresolved attempts are marked for review before that window expires. An accepted API request does not guarantee delivery to the recipient's inbox.

The worker runs within the backend process. If the hosting platform stops an idle process or the service is unavailable, retry attempts are delayed until the backend runs again. Check Hostinger runtime logs and the dashboard warning if delivery does not recover. The pending-order dashboard alert remains available even when emails cannot be sent.

## Local testing

The integration test only accepts the dedicated local PostgreSQL test databases named `orionix_notification_test`, `orionix_notification_test_v2` or `orionix_notification_test_v3`. It mocks Resend and does not send email. After creating and migrating a dedicated test database, run:

```powershell
$env:DATABASE_URL='postgresql://postgres@127.0.0.1:5432/orionix_notification_test_v3'
npm run build --workspace backend
node --test backend/admin-order-notification.integration.test.mjs
```
