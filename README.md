# Open source e-commerce starter

A complete online shop you can clone, connect to your own accounts and run yourself: storefront,
checkout with Stripe / PayPal / cash on delivery, order tracking, and a full admin panel where
everything (name, logo, colours, fonts, home page, menus, pages, products, shipping, tax, payments)
is changed without touching code.

Built with **Next.js 16** (App Router, TypeScript), **PostgreSQL** via **Drizzle ORM**, **Better Auth**,
Tailwind CSS. One app: pages, API routes and server actions deploy together.

> The bundled sample store sells clothing. Nothing in the code is tied to it: replace the sample data
> or delete it and add your own products in the admin.

---

## Contents

Running the shop day to day (admin A to Z, Google sign-in step by step): see **[STORE-GUIDE.md](STORE-GUIDE.md)**.

- [Features](#features)
- [Requirements](#requirements)
- [Quick start (temporary database, 5 minutes)](#quick-start-temporary-database-5-minutes)
- [Switch to a real database (Neon / Postgres)](#switch-to-a-real-database-neon--postgres)
- [Admin login](#admin-login)
- [Environment variables](#environment-variables)
- [Connecting services](#connecting-services) (Google, Stripe, PayPal, Resend, Cloudinary, Turnstile)
- [Deploy](#deploy)
- [Scripts](#scripts)
- [Testing](#testing)
- [Project structure](#project-structure)
- [Security](#security)
- [Updating](#updating)
- [Licence](#licence)

---

## Features

**Storefront**
- Home page built from sections you arrange in admin (hero slider, category and department tiles,
  new in, featured, on sale, best sellers, recently viewed, banners, text blocks)
- Search with typo tolerance ("hodie" finds hoodies), instant suggestions and price phrases ("under 20")
- Filters (department, category, brand, price, range, rating, in stock, on sale, featured) kept in the URL
- Product variants (e.g. sizes) with their own price, SKU and stock; low-stock and sold-out states
- Cart and wishlist for guests (on the device) and customers (saved), merged after sign-in
- Sign-in at checkout: email + password or Google
- Checkout: address, delivery option, coupon, payment; every price, tax, delivery charge and discount
  is recalculated on the server
- Order confirmation, status emails, public order tracking (order number + email)
- Verified-buyer reviews with photos; your own pages (About us, Delivery & returns, FAQ…)
- Currencies (GBP, USD, PKR by default) with your own exchange rates
- Cookie consent, privacy page, maintenance mode (503 page), sitemap and robots

**Admin** (one password, optional authenticator-app 2FA)
- Dashboard that explains the numbers (today vs yesterday, this week vs last week, alerts)
- Products (variants, images, SEO, featured, bulk edit, CSV import/export), inventory with stock history
- Orders (status timeline, courier + tracking, refunds, printable invoice and packing slip)
- Customers (spend, history, block), coupons (all rule types, usage), reviews (approve, hide, reply)
- Shipping zones and rates, tax, payment methods and keys, reports with CSV export
- Appearance: brand, logo, opening animation, theme colours and fonts, home page, announcement bar,
  navigation and footer, SEO, shop wording
- Categories, departments and ranges; pages; settings; maintenance; database status; audit log

**Payments** are plugins (`plugins/payments/`): Stripe, PayPal and cash on delivery ship built in. An order
is marked paid only by a verified, idempotent gateway webhook.

---

## Requirements

- **Node.js 20.9 or newer** (developed on Node 24) and npm
- For production: a PostgreSQL 15+ database. [Neon](https://neon.tech) has a free plan that needs no card.
  For local development you don't need anything: the project ships a temporary database.

---

## Quick start (temporary database, 5 minutes)

```bash
git clone <your-fork-url> store
cd store
npm ci
cp .env.example .env.local        # Windows PowerShell: Copy-Item .env.example .env.local
```

Open `.env.local` and set at least:

```bash
BETTER_AUTH_SECRET=<32+ random characters>   # openssl rand -base64 32
ADMIN_EMAIL=<your email>
ADMIN_PASSWORD=<a long random starting password (live site only)>
```

The `DATABASE_URL` in `.env.example` already points at the temporary database. Start it (terminal 1):

```bash
npm run db:dev
```

This starts a real Postgres (PGlite, compiled to WebAssembly) on `127.0.0.1:5433`, creates the tables and
loads the sample store. Data is kept in `.data/pglite` (gitignored). Leave it running. Then (terminal 2):

```bash
npm run dev
```

Open http://localhost:3000. The shop, search, accounts and checkout (cash on delivery) all work.

**Admin on your computer:** open http://localhost:3000/admin and enter `admin`, then choose your own password.
(`ALLOW_DEV_ADMIN_LOGIN=1` also shows a one-click **Sign in as admin (local development only)** button on /signin;
it works only in development with a database on localhost.)

> **The temporary database is for development only.** It runs on your machine, holds one connection at a
> time and is not backed up. Admin → Settings → Database shows which database you're on.

**No database at all?** Remove `DATABASE_URL` from `.env.local`: the shop runs on the built-in sample data
(browsing and search only; sign-in, checkout and saving in admin need a database).

---

## Switch to a real database (Neon / Postgres)

1. Create a free project at [neon.tech](https://neon.tech) and copy its connection string
   (it ends with `?sslmode=require`).
2. In `.env.local` replace `DATABASE_URL` with it and set `DATABASE_POOL_MAX=5`.
3. Create the tables, store defaults, sample products and the admin account:

   ```bash
   npm run setup
   ```

   `npm run setup -- --no-sample` skips the sample products. Running setup again is safe.
4. `npm run dev`

Any Postgres 15+ works (Supabase, Railway, RDS, your own server); `pg_trgm` must be allowed (it is on Neon).
To move data from the temporary database: `npm run backup` (with the old URL), then `npm run db:migrate` and
`npm run backup -- --restore backups/<file>.json.gz` (with the new URL).

---

## Admin login

The admin is opened with **one password**, for the account in `ADMIN_EMAIL`.

1. Set `ADMIN_EMAIL`, then run `npm run setup` (or `npm run db:dev` on your computer).
2. Open `/admin` (or your `ADMIN_PATH`) and enter the starting password:
   - on your own computer with the temporary database: `admin`
   - on a live site: the value of `ADMIN_PASSWORD` in your host's settings (required there; "admin" never works on a live site)
3. You're asked to choose your own password straight away. Nothing else opens until you do.
4. That browser stays signed in (up to `ADMIN_SESSION_DAYS`, default 400) until you press **Sign out**.
   Change the password any time in **Settings → Password & security** (or **Change password** in the sidebar);
   doing so signs out every other browser.

Forgot the password? Run `npm run admin:reset-password` where the store's `DATABASE_URL` is set. It removes the
chosen password and signs the admin out everywhere; the starting password works again and you choose a new one.

Optional extra: turn on an authenticator-app code in Settings → Password & security. Signing in to the shop
with the admin's email (Google or the email form) does not open the admin; only the admin password does.

Customers sign in with email + password or Google from the shop. The admin link appears in the account menu
only for the admin.

---

## Environment variables

`.env.example` lists every variable with comments. Summary:

| Variable | Required | What it does |
| --- | --- | --- |
| `DATABASE_URL` | for accounts, checkout, admin | Postgres connection string (temporary DB or Neon) |
| `DATABASE_POOL_MAX` | no | Max DB connections per server (2 for the temporary DB, 5 for Neon) |
| `APP_URL`, `BETTER_AUTH_URL` | yes | Public address of the shop, no trailing slash (https in production) |
| `BETTER_AUTH_SECRET` | yes | 32+ random characters; signs sessions |
| `ADMIN_EMAIL` | yes | The admin account's email |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | for admin + Google sign-in | Google OAuth client |
| `REQUIRE_EMAIL_VERIFICATION` | no | `true` = customers confirm their email first |
| `ALLOW_DEV_ADMIN_LOGIN` | local dev only | `1` = admin sign-in button without Google (only with a localhost DB, never in production) |
| `ADMIN_PATH` | recommended | Secret admin address, e.g. `/manage-7k2x` (then `/admin` is 404) |
| `ENCRYPTION_KEY` | recommended | Encrypts payment keys and the 2FA secret (`openssl rand -base64 32`) |
| `ADMIN_PASSWORD` | on a live site | Starting admin password until you choose your own (locally it's `admin`) |
| `ADMIN_SESSION_DAYS` | no | Days a browser stays signed in to the admin (default 400) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | recommended | Cloudflare bot check on sign-in and checkout |
| `RATE_LIMIT_STORE` | no | `memory` (one server) or `database` (several) |
| `TRUSTED_ORIGINS` | no | Extra allowed origins (staging domains) |
| `CSP_IMG_HOSTS`, `CSP_CONNECT_HOSTS` | no | Extra hosts for the Content Security Policy |
| `CRON_SECRET` | recommended | Protects `POST /api/cron/expire-orders` |
| `RESEND_API_KEY`, `EMAIL_FROM` | for email | Order and password emails (printed to the log without them) |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | recommended | Image storage + CDN |
| `UPLOAD_DIR` | no | Where uploads go without Cloudinary (default `.data/uploads`) |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | for Stripe | Or enter them in Admin → Payments |
| `PAYPAL_MODE`, `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID` | for PayPal | Or enter them in Admin → Payments |
| `STORE_COUNTRY`, `STORE_TIMEZONE` | no | Defaults for setup and the dashboard |
| `UPDATE_REPO` | no | `owner/name` checked for "New version available" |
| `BACKUP_DIR`, `BACKUP_KEEP` | no | `npm run backup` folder and how many to keep |
| `PGLITE_PORT`, `PGLITE_DIR` | no | Temporary database port and folder |
| `ROUTES_DB_URL`, `E2E_ALLOW` | tests only | Leave empty |

Only `NEXT_PUBLIC_*` values reach the browser. Never commit `.env.local`.

---

## Connecting services

All are optional except Google (needed for the admin). Each has a free tier.

### Google sign-in
1. [Google Cloud Console](https://console.cloud.google.com) → APIs & Services → OAuth consent screen (External).
2. Credentials → Create credentials → OAuth client ID → Web application.
3. Authorised redirect URI: `http://localhost:3000/api/auth/callback/google` (and your live
   `https://your-domain/api/auth/callback/google`).
4. Copy the client ID and secret into `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.

### Stripe
1. [dashboard.stripe.com](https://dashboard.stripe.com) → Developers → API keys → copy the secret key (`sk_test_…`).
2. Developers → Webhooks → Add endpoint `https://your-domain/api/webhooks/stripe` with events
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`,
   `checkout.session.expired`, `refund.created`, `refund.updated`. Copy the signing secret (`whsec_…`).
3. Enter both in Admin → Payments → Stripe (or the env variables) and switch Stripe on.
   Local testing: `stripe listen --forward-to localhost:3000/api/webhooks/stripe`.

### PayPal
1. [developer.paypal.com](https://developer.paypal.com) → Apps & Credentials → create an app (Sandbox first).
2. Add a webhook `https://your-domain/api/webhooks/paypal` with `PAYMENT.CAPTURE.COMPLETED`,
   `PAYMENT.CAPTURE.DENIED`, `PAYMENT.CAPTURE.DECLINED`, `PAYMENT.REFUND.COMPLETED`; copy the webhook ID.
3. Enter client ID, secret, webhook ID and mode in Admin → Payments → PayPal.

### Cash on delivery
On by default. Set allowed countries and the maximum order value in Admin → Payments.

### Resend (email)
1. [resend.com](https://resend.com) → add and verify your domain → create an API key.
2. Set `RESEND_API_KEY` and `EMAIL_FROM` (an address on the verified domain).

### Cloudinary (images)
1. [cloudinary.com](https://cloudinary.com) → Dashboard → copy cloud name, API key and API secret.
2. Set the three `CLOUDINARY_*` variables. Without them uploads are stored on the server (`UPLOAD_DIR`).

### Cloudflare Turnstile (bot check)
Cloudflare dashboard → Turnstile → add a site → set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`.

---

## Deploy

### Vercel
1. Push your fork to GitHub and import it at [vercel.com/new](https://vercel.com/new).
2. Add every variable from your `.env.local` in Project → Settings → Environment Variables, with
   `APP_URL` / `BETTER_AUTH_URL` set to your Vercel or custom domain and `DATABASE_URL` pointing at **Neon**
   (the temporary database does not work on Vercel).
3. Run `npm run setup` once from your computer against the Neon URL (or add it as a build step).
4. Deploy. Add the Google redirect URI and the Stripe/PayPal webhooks for the live domain.
5. Images: use Cloudinary (Vercel's filesystem is not persistent).
6. Scheduled job: add a Vercel Cron (or cron-job.org) calling `POST /api/cron/expire-orders` with
   `Authorization: Bearer <CRON_SECRET>` every 15 minutes.

Note: Vercel's Hobby plan is for non-commercial use; a live shop needs Pro.

### Any Node.js host (Hostinger Business/Cloud, Railway, a VPS)
```bash
npm ci
npm run setup        # once, against your production DATABASE_URL
npm run build
npm start            # serves on port 3000 (PORT=xxxx to change)
```

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on http://localhost:3000 |
| `npm run db:dev` | Temporary Postgres on 127.0.0.1:5433 + migrations + sample data if empty (keep running) |
| `npm run db:local` | Same database server without the setup step (`-- --memory` keeps nothing) |
| `npm run setup` | Migrations, store defaults, sample catalogue (if empty) and the admin account; safe to repeat |
| `npm run db:migrate` | Apply new migrations only |
| `npm run db:generate` | Create the next numbered migration after editing `src/db/schema.ts` |
| `npm run db:studio` | Drizzle Studio (browse the database) |
| `npm run build` / `npm start` | Production build / server |
| `npm test` | Unit and integration tests (in-memory Postgres; no setup needed) |
| `npm run typecheck` / `npm run lint` | TypeScript / ESLint |
| `npm run format` / `npm run format:check` | Prettier |
| `npm run backup` | Database backup (`pg_dump` if installed, else gzipped JSON); `-- --restore <file>` to load |

---

## Testing

```bash
npm test
```

Tests run against an in-memory Postgres (PGlite) with the real migrations: pricing, coupons, tax and
shipping, checkout and stock locking, payments and webhooks (Stripe signature, PayPal verification,
idempotency, amount checks), refunds, reviews, search, admin guard and 2FA, CSV import/export, reports,
pages, site settings validation.

Live route tests (real HTTP handlers + Better Auth over the Postgres wire protocol):

```bash
npm run db:dev            # terminal 1
ROUTES_DB_URL=postgresql://postgres:postgres@127.0.0.1:5433/postgres?sslmode=disable npx vitest run routes
```

CI (`.github/workflows/ci.yml`) runs typecheck, lint, tests, a production build, secret scanning (gitleaks)
and `npm audit` on every pull request. Dependabot keeps dependencies up to date.

---

## Project structure

```
src/
  app/
    (store)/            shop pages: home, shop, product, cart, checkout, account, order, track, pages…
    admin/              admin panel (server-guarded)
    api/                route handlers (auth, cart, checkout, webhooks, admin, uploads…)
    maintenance/        503 page
    sitemap.ts, robots.ts
  components/           UI components (shop and admin)
  config/               store.ts (store defaults), site.ts (editable look & content contract), strings.ts
  data/                 sample catalogue (seed.ts) and shared types
  db/                   schema.ts, numbered SQL migrations, seed loader
  lib/                  catalog.ts (cached catalog reads), filters, browser helpers (auth client, api)
  server/               business logic: pricing, checkout, orders, payments, auth, admin, search,
                        settings, pages, uploads, security
  proxy.ts              security headers + CSP, CSRF check, secret admin path, maintenance mode
plugins/payments/       stripe, paypal, cod, _template (add your own gateway here)
scripts/                setup, dev database, backups, test helpers
BACKEND.md              backend reference: every server function, route and rule
```

Customise in `src/config/` and through the admin; keep core changes in `src/server` to a minimum so updates
merge cleanly.

---

## Security

- Prices, stock, discounts, tax and order status are decided on the server, inside database transactions.
- Admin: one password (hashed; a starting password that must be replaced on first sign-in, and "admin" only
  on a local setup), admin role in the database, rate-limited sign-in, optional authenticator-app 2FA (fresh
  code for sensitive actions), every admin action in an audit log.
- Zod validation on every endpoint, rate limits, CSRF origin checks, CSP/HSTS/frame headers, Turnstile.
- Payment webhooks verified by signature and processed once; no card data touches this server.
- Uploads checked by file signature and size (no SVG); payment keys and the 2FA secret encrypted at rest.
- `.env*` files are gitignored; only `.env.example` (placeholders) is committed.

Report vulnerabilities privately to the maintainers rather than in a public issue.

---

## Updating

Releases follow semantic versioning with a changelog. Database changes ship as numbered migrations:
after pulling an update run `npm ci && npm run db:migrate`.

---

## Licence

MIT (placeholder: confirm before publishing). Sample photos are from [Unsplash](https://unsplash.com/license).
