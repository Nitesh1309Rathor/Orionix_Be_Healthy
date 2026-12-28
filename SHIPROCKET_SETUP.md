# Shiprocket delivery setup

Booking is disabled by default. No Shiprocket requests are made while
`SHIPROCKET_ENABLED=false`. The integration runs in the backend Node process.

## Configure

Create a separate API user in Shiprocket under Settings → API. Add the following
server-only variables to `backend/.env` locally or the Hostinger environment
settings in production. Keep passwords and tokens out of Git.

```env
SHIPROCKET_ENABLED=false
SHIPROCKET_EMAIL=your-api-user-email
SHIPROCKET_PASSWORD=your-api-user-password
SHIPROCKET_PICKUP_LOCATION=exact-pickup-location-nickname
SHIPROCKET_WEBHOOK_SECRET=long-random-secret
```

Use the pickup location nickname registered in Shiprocket. Check that the
pickup address, account verification and wallet balance are ready. Set
`SHIPROCKET_ENABLED=true` only when you are ready for real bookings. Assigning
an AWB can debit the Shiprocket wallet.

## Database and local testing

Back up the database and verify which database `DATABASE_URL` points to before
running migrations. For a local test database, run from the project root

```powershell
npm run db:generate
npm run db:migrate
npm run dev
```

Use a separate test database for local work. Even a local app can book a real
shipment if live credentials and booking are enabled. The automated tests use
mocked HTTP calls and do not book shipments

```powershell
npm run test:shipping --workspace backend
```

## Order workflow

With booking enabled, select **Confirmed** in the admin order details. Enter the
actual packed weight in kg and all three dimensions in cm for the entire
order. Confirmation queues the booking. The worker creates the Shiprocket
order, assigns a courier using the account's default selection, and requests
pickup. Previously confirmed orders can be booked with **Book delivery**.

The worker checks tracking every 15 minutes. Picked-up and in-transit shipments
advance the order to Shipped, and delivered shipments advance it to Delivered.
The customer can see the courier and AWB in order details. COD collection is
still marked separately by the admin. Delivery exceptions remain visible in
the admin tracking status for follow-up.

Once booking starts, online cancellation is blocked. Cancel the order in
Shiprocket first. Cancelling a shipment alone leaves the Shiprocket order open.
In Orionix admin, use **Sync cancelled order** to verify the Shiprocket order
and reconcile it. The backend verifies the provider and store order IDs and a
final cancelled order status before marking an eligible unpaid Orionix order
cancelled, cancelling its pending payment and restoring stock once. Paid,
shipped and delivered orders require manual review. This read-only verification
works while booking is disabled, provided the Shiprocket API credentials have
permission to list orders. When booking is enabled, the tracking worker also
checks cancellations for pickup-stage jobs on its regular polling cycle.

The worker requires a running backend process. If the host stops idle
processes, polling may be delayed until the app starts again. Verify the hosting
behavior before relying on automatic updates.

A booking with
an uncertain result is paused to avoid duplicate charges. Check Shiprocket
before retrying. For an existing shipment, enter its AWB in the reconciliation
form and confirm whether pickup was requested. The backend verifies the AWB
against the saved provider order and shipment IDs before resuming.

## Webhook

After deploying the route, open Shiprocket Settings → API → Webhooks. Set the
URL to your public HTTPS site followed by `/api/delivery/updates`, choose
`x-api-key`, and enter the same value as `SHIPROCKET_WEBHOOK_SECRET`. Enable
and save. The endpoint validates the token and wakes tracking sync. Periodic
polling remains active if a webhook is missed. Localhost cannot receive
Shiprocket webhooks directly.

## Production

Apply the migration to the intended production database after a backup and
deploy the updated backend and frontend together. Ensure the Node process
stays running for the booking worker and polling. Set the environment variables
on Hostinger and restart/redeploy after changing them. Register the webhook
after the public route is available. Test with one real order after checking
the parcel measurements and expected shipping cost.
