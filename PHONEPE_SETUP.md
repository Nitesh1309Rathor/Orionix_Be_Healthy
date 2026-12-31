# PhonePe Standard Checkout

COD stays available. Both methods use the same welcome discount of ₹50 once per order. Online orders reserve stock when payment starts. The bag is cleared after verified payment. Failed payments restore stock and leave the bag intact. The admin notification is created after verification. The admin can confirm a paid order and book Shiprocket as usual.

## Local sandbox

On this workstation, the prepared local database is `orionix_phonepe_test`. Start it from the project root with

```powershell
.\scripts\start-phonepe-test.ps1
```

The launcher forces the local database and PhonePe sandbox, and disables Shiprocket and admin emails. It uses the PhonePe credentials in `backend/.env`. Local-only test accounts are `customer@phonepe.test` and `admin@phonepe.test`, both with password `PhonePeLocalTest123!`. The product **PhonePe Sandbox Test Product** starts at ₹449 before the ₹50 order discount.

Use a separate local or staging PostgreSQL database. A sandbox payment against the live store database can create real orders, reserve real stock, and trigger admin emails.

Set the following in `backend/.env`, using the credentials from PhonePe Test Mode. Keep secrets out of Git and the frontend.

```env
PHONEPE_ENABLED=true
PHONEPE_ENV=SANDBOX
PHONEPE_CLIENT_ID=your_test_client_id
PHONEPE_CLIENT_SECRET=your_test_client_secret
PHONEPE_CLIENT_VERSION=your_test_version
PHONEPE_WEBHOOK_USERNAME=
PHONEPE_WEBHOOK_PASSWORD=
```

From the project root, after verifying that the database points to your isolated test database, run

```powershell
cd backend
npx prisma migrate status
npx prisma migrate deploy
npx prisma generate
cd ..
npm run dev
```

Prisma CLI needs `DATABASE_URL` in the environment or `backend/.env`. An existing PowerShell `DATABASE_URL` overrides the file. Check its value privately before migrating. The migration adds payment and checkout metadata. Review any other pending migrations before deploying them, especially the welcome-price migration, which changes product prices.

At checkout, select PhonePe and complete the sandbox payment. The return page verifies the payment with PhonePe. Test successful and failed payments, a closed browser, and retry from My orders. Check the admin payment status and stock. Set `SHIPROCKET_ENABLED=false` and disable admin emails in the local process during initial tests.

## Webhook and deployment

Once a publicly reachable HTTPS backend is deployed, create a PhonePe webhook for order completed and order failed events. Point it to

`https://YOUR_PUBLIC_API_ORIGIN/api/payments/phonepe/webhook`

Use the same webhook username and password in the backend environment and PhonePe configuration. The endpoint validates the callback and checks the payment status with PhonePe before changing the order. A background worker checks pending payments on the PhonePe UAT schedule, starting about 22 seconds after order creation and eventually checking every minute. Network errors leave payments pending for reconciliation. For UAT webhook configuration, PhonePe instructs merchants to share the public URL with its integration team.

The production frontend URL must be set correctly in `FRONTEND_URL` for the return redirect. Use production credentials with `PHONEPE_ENV=PRODUCTION` only after sandbox testing and a coordinated deployment. Keep `PHONEPE_ENABLED=false` until ready. Never use sandbox credentials against live orders. Use separate databases for sandbox and production.

Paid-order cancellation and automated refunds are not implemented. The app blocks cancellation of paid orders. Handle refunds through an approved manual process and reconcile records before enabling live payments. Payments whose creation response was lost can require manual review in PhonePe; do not release stock or retry with a new order ID until the gateway status is known.

## Pending payment recovery

The worker cancels a never-started payment after 15 minutes and returns its
reserved stock once. A started request with an uncertain result stays reserved.
After 30 minutes it is marked for review and checked every five minutes.
The admin order detail offers **Recheck with PhonePe**.

For a lost initiation response, check the merchant order reference in PhonePe.
The admin can release the reservation only after independently verifying that
there is no successful or pending payment, typing the order number, and a fresh
authenticated PhonePe 404. The server also requires no saved checkout URL and
at least two hours since the initiation lease expired. If PhonePe reports a
payment or is unavailable, keep the reservation and contact PhonePe support.
The release records the admin ID and timestamp. Never release a paid order.

Deploy `20261231030000_phonepe_recovery_review` with `prisma migrate deploy`
before starting the updated backend. Keep the reconciliation worker running.
