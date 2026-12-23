# Orionix local development

Orionix is a Next.js storefront with an Express API. Product browsing and cart interfaces are available; order placement and payment integrations are not implemented yet.

## Requirements

- Node.js 22 or newer and npm
- A running local PostgreSQL server and a database named `orionix`

Create the database with pgAdmin, or run `CREATE DATABASE orionix;` in a PostgreSQL client. Use a dedicated database user with access to that database if available.

## Setup in PowerShell

```powershell
Copy-Item backend/.env.example backend/.env
```

Edit `backend/.env` and set `DATABASE_URL` to your local PostgreSQL credentials. Percent-encode special characters in the username or password when building the connection URL. Keep this file private.

```powershell
npm install
npm run db:generate
npm run db:migrate
npm run dev
```

Open http://127.0.0.1:5173. The API health endpoint is http://127.0.0.1:4000/api/health. The health endpoint reports API availability only; Prisma migration commands require a working database connection. A Next.js rewrite forwards `/api` requests to the API.

Run `npm run build` to compile both applications. The API currently binds to localhost for development. Production hosting requires separate deployment, security, backup and configuration work.

Prisma manages the database schema in `backend/prisma/schema.prisma`. The initial migration creates the existing minimal `products` table and keeps its non-negative price constraint. `npm run db:migrate` applies committed migrations; `npm run db:migrate:dev -- --name describe_change` creates a migration during development, and `npm run db:studio` opens Prisma Studio. Run `npm run db:generate` after changing the schema. Never edit an applied migration.

### Existing Orionix database

If the earlier `npm run db:migrate` was already run, the `products` table exists under the old migration system. Back up the database and verify that it matches `backend/prisma/migrations/20261221000000_init/migration.sql` before baselining. From the project root, mark the initial migration as applied once:

```powershell
npm exec --workspace backend -- prisma migrate resolve --applied 20261221000000_init
npm run db:migrate
```

Only baseline a database that already has the matching table and constraint. For a new empty database, skip the baseline command and run `npm run db:migrate`. The old `schema_migrations` table, if present, is left intact.

## Project structure

The frontend uses the Next.js App Router with `app`, `components`, and `lib`, following Recall AI's structure. It uses Tailwind CSS, shadcn-style UI components and Lucide icons.

The backend separates `app.ts` and `server.ts`, with configuration in `config`, database access in `lib`, and API routes and handlers in `routes` and `controller`. Add service and middleware modules when the application needs them.

## Catalogue API

- `GET /api/categories` and `GET /api/categories/:slug` list categories or get one by slug.
- `GET /api/products` lists active products. Optional query parameters: `category` (slug), `search` (name), `page` (starting at 1), and `limit` (1–50).
- `GET /api/products/:slug` returns an active product or 404. Prices are in paise and bigint IDs are strings.

Apply migrations with `npm run db:migrate`, then generate the client with `npm run db:generate`. Products default to inactive and stock defaults to zero; add real catalogue information before making products active. Existing products keep their data and are initially inactive.

## E-commerce data model

The Prisma schema includes users and saved addresses, catalogue products and images, guest or account carts, orders and order item snapshots, payment attempts, refunds and shipments. Orders keep the delivery address, product names and prices used at checkout so later catalogue or address changes do not rewrite order history. Monetary values are integer paise; payment currency defaults to INR.

The schema is a foundation: checkout, stock reservation, payment verification, refund processing and delivery integrations are not implemented yet. Apply the new migration with `npm run db:migrate` and regenerate the client with `npm run db:generate`. Never use the development reset command on a database containing data you need.

## Authentication and catalogue administration

Apply the sessions migration with `npm run db:migrate` and regenerate the client with `npm run db:generate`. Set `FRONTEND_URL` in `backend/.env` to the exact browser origin (default `http://127.0.0.1:5173`). The frontend should call the API through the Vite proxy. Production deployments must serve the API over HTTPS and set `NODE_ENV=production`; update `FRONTEND_URL` to the real frontend origin.

- `POST /api/auth/signup`: `{ "name": "...", "email": "...", "password": "..." }`; passwords must be 12–128 characters. Creates a customer, never an admin.
- `POST /api/auth/login`: `{ "email": "...", "password": "..." }`; sets an HTTP-only session cookie.
- `GET /api/auth/me` and `POST /api/auth/logout`: current user and session logout.
- Admin routes require that cookie and an ADMIN role: `GET /api/admin/products`, `POST /api/admin/products`, `PATCH /api/admin/products/:slug`, `POST /api/admin/categories`, and `PATCH /api/admin/categories/:slug`. Product prices are in paise and category IDs are strings. Setting `isActive` to false hides a product. Supplying `images` on an update replaces its image list.

For local setup, register your own account, run `npm run db:studio`, locate that exact user in the User table and change its role to `ADMIN`. Do not grant admin access to an untrusted account. Sign out and back in before using the admin routes.

The in-memory auth request limit is suitable only for a single development server. Before production, configure shared rate limiting at the proxy or in a shared store, use secure HTTPS deployment, and add password recovery, email verification and session management.

## Cart API

The cart uses the logged-in account when a valid session cookie is present. Guests receive an HTTP-only `guest_cart` cookie after adding their first product; it expires after 30 days. Preserve cookies between requests. If an existing session is invalid or expired, the API returns 401; log in again or clear that session cookie before using a guest cart. Guest and account carts are separate until the frontend calls the authenticated merge endpoint after login.

- `GET /api/cart`: return cart items and an estimated `subtotalPaise`.
- `POST /api/cart/merge`: while logged in, merge the guest cart from this browser into the account cart.
- `POST /api/cart/items`: add to a quantity, for example `{ "productId": "1", "quantity": 2 }`.
- `PATCH /api/cart/items/:productId`: set an item's quantity, for example `{ "quantity": 3 }`.
- `DELETE /api/cart/items/:productId`: remove one product from the cart.
- `DELETE /api/cart`: remove all items from the cart.

Use product IDs as strings, quantities from 1 to 100, and at most 100 distinct products per cart. Only active products with sufficient current stock can be added or updated. A response's `available` flag tells the frontend if an existing item is inactive or its current stock is insufficient. Prices and subtotal are based on current catalogue prices, include all cart lines, and exclude shipping and discounts. Adding to a cart does not reserve stock; checkout must validate prices and stock again.

State-changing requests with either a session or guest cart cookie require the `Origin` header to match `FRONTEND_URL`. Browsers send it automatically; in Postman set `Origin: http://127.0.0.1:5173` or your configured frontend origin.

## Checkout preview

`POST /api/checkout/preview` validates the customer and address and returns the current cart, subtotal, availability problems and setup issues. It uses the same guest or account cookie as the cart. Supply `paymentMethod` (`COD` or `ONLINE`), a `customer` object (`name`, optional `email`, `phone`), and an `address` object (`line1`, optional `line2`, `city`, `state`, `postalCode`, `country`). Include the configured `Origin` header when sending cookies.

No order is placed, stock is not reserved and no payment is taken. Shipping charges are undecided, so `shippingPaise`, `discountPaise` and `totalPaise` are null and `orderPlacementEnabled` is false. PhonePe is planned but is not integrated. The API does not store the customer or address submitted to this preview. Checkout must recheck prices and stock when order placement is implemented.

The frontend should call `POST /api/cart/merge` after login, sending both the account session and guest cart cookies. Quantities for matching products are added. If a guest item is inactive, exceeds current stock or cart limits, the merge returns 409 and neither cart is changed; the customer can log out, fix the guest cart, log in again and retry. The merge checks stock but does not reserve it. The endpoint is safe to retry after a successful merge because the guest cart is consumed.

## Import the Orionix reference catalogue

The curated catalogue contains the 14 reference products, their prices, pack details, images, usage instructions and safety notes. After stopping the development server, run:

```powershell
npm run db:generate
npm run db:migrate
npm run db:seed:catalogue
```

New products are visible but have stock set to zero until the actual quantities are supplied. Existing products with matching slugs are skipped without changing their data or stock; the import reports any skipped slugs. Existing categories with matching names are reused. If multiple categories match a reference category, the transaction stops without importing. Product images are stored under `frontend/public/products`. Review product instructions and safety information against the latest packaging before sale.
