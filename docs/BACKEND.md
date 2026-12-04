# Backend guide

Server side of the store: PostgreSQL (Drizzle), Better Auth, checkout, payments plugins, orders,
admin APIs and the security baseline. Everything that touches money, stock or access runs on the
server; the browser only sends ids, quantities and choices.

## Setup

```bash
cp .env.example .env.local      # fill in DATABASE_URL, BETTER_AUTH_SECRET, ADMIN_EMAIL
npm install
npm run setup                   # migrations + store defaults + sample catalogue + admin account
npm run dev
```

- No Postgres yet? `npm run db:local` starts a throwaway Postgres (PGlite) on `127.0.0.1:5433`;
  set `DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5433/postgres?sslmode=disable` and
  `DATABASE_POOL_MAX=1`. Development only; use Neon in production.
- Without `DATABASE_URL` the storefront still runs on `src/data/seed.ts` (demo mode); sign-in,
  checkout and admin answer `503 not_configured`.
- `npm run setup` is safe to run again. Flags: `--no-sample`, `--migrate-only` (= `npm run db:migrate`).
- Schema changes: edit `src/db/schema.ts`, run `npm run db:generate` (writes the next numbered SQL file
  in `src/db/migrations/`), then `npm run db:migrate`. Migrations ship with updates (BRD update path).
- First admin login: open the admin path and enter the starting password (`admin` on a local setup,
  `ADMIN_PASSWORD` elsewhere), then choose your own. The authenticator app is optional.
- Schedule `POST /api/cron/expire-orders` (GET also works, for Vercel Cron) every 10-15 min with `Authorization: Bearer $CRON_SECRET`
  (Hostinger cron / cron-job.org). It cancels unpaid online orders after `orders.pendingPaymentTtlMinutes` (60) and frees their stock.
- Backups: Neon keeps point-in-time history; also run a daily `pg_dump "$DATABASE_URL" > backup.sql` from a scheduler.
- Webhooks: Stripe `<APP_URL>/api/webhooks/stripe`, PayPal `<APP_URL>/api/webhooks/paypal` (see `plugins/payments/*/README.md`).

### Environment variables

See `.env.example` (every variable is commented). Required: `DATABASE_URL`, `APP_URL`,
`BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` on any non-local setup.
Optional: `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` (customer Google sign-in).
Recommended: `ADMIN_PATH`, `ENCRYPTION_KEY`, `CRON_SECRET`, `RESEND_API_KEY` + `EMAIL_FROM`,
`CLOUDINARY_*`, `TURNSTILE_SECRET_KEY` + `NEXT_PUBLIC_TURNSTILE_SITE_KEY`. Payment keys can be env or /admin.

### Commands

| Command                                            | What                                                                                                                                                          |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run setup`                                    | migrate + seed + admin                                                                                                                                        |
| `npm run db:local`                                 | dev-only Postgres (PGlite)                                                                                                                                    |
| `npm run db:generate` / `db:migrate` / `db:studio` | Drizzle                                                                                                                                                       |
| `npm test`                                         | Vitest: pricing, coupons, checkout, payments/webhooks, catalog/search, admin guard, 2FA, refunds, reviews, CSV, reports (in-memory Postgres, same migrations) |
| `npm run typecheck`                                | `tsc --noEmit`                                                                                                                                                |

## Layout

```
src/db/            schema.ts, migrations/ (numbered SQL), seed.ts (loader), index.ts (pool), types.ts
src/server/        all business logic (plain functions taking a db, testable without Next)
  pricing/         engine.ts (pure: coupons, shipping, tax), load.ts (DB reads, row locks)
  checkout/        quote + placeOrder (one transaction), Zod schemas
  orders/          status machine, cancel/release, idempotent payment events, emails, customer views
  payments/        plugin contract (types.ts), registry (plugins.ts), settings/encryption (config.ts)
  catalog/         Postgres queries + search, cached wrappers ("use cache", tag "catalog"), seed fallback
  auth/            Better Auth config, session helpers, admin guard, admin TOTP
  admin/           admin services, guarded router, page loaders (pages.ts), server actions (actions.ts)
  security/        rate limit, Turnstile, crypto
plugins/payments/  stripe, paypal, cod, _template (each with a README)
src/proxy.ts       security headers + CSP, CSRF origin check, secret admin path
scripts/           setup.ts, dev-db.ts
```

## Functions and endpoints for the UI

### Catalog (`src/lib/catalog.ts`)

Same names and shapes as before, now **async** (`Promise`), read from Postgres:
`listProducts(f)`, `countProducts(f)`, `getProduct(slug)`, `allSlugs()`, `allBrands()`, `popular(n)`,
`deals(n)`, `topForAudience(n)`, `related(product, n)`, `didYouMean(q)`, `suggest(q)`, `quoteCart(lines)`;
`toCard(product)` stays sync. New: `getProductsByIds(ids)`, `getTaxonomy()` →
`{ categories, attributes: [{ key: "audience"|"stage", label, values: [{ id, label, single, photo }] }] }`
(labels are renamable in admin). Implementation: `src/server/catalog/cached.ts`.
Reads are cached (Cache Components, tag `catalog`) and refreshed on every product/stock/order write.

### Session (server)

- `getCurrentSession()` — `src/server/auth/session.ts`. Reads cookies: call inside `<Suspense>`.
  Returns `{ user: { id, name, email, role, blocked, ... }, session } | null`.
- `publicUser(session)` → `{ id, name, email, image, emailVerified, isAdmin } | null` (`isAdmin` = show the admin link, decision 1c).
- `requireCustomer(headers)` throws 401 `login_required` / 403 `blocked`.

### Auth (browser) — `src/lib/auth-client.ts`

`authClient.signUp.email`, `signIn.email`, `signIn.social({ provider: "google", callbackURL })`, `signOut`,
`useSession`, `requestPasswordReset({ email, redirectTo })`, `resetPassword({ newPassword, token })`,
`deleteUser()` (customer deletes account; orders are kept but anonymised). With Turnstile on, send the
widget token as header `x-captcha-response`. Password minimum 10 chars. 5 failed sign-ins in 15 min lock the
email for 15 min (`429`). After sign-in call `mergeGuestState(cart, wishlist)` from `src/lib/account.ts`
(`POST /api/merge`). The admin email is refused by the shop's email sign-in, sign-up and password reset; it opens the admin only through the admin password (`POST /api/admin-login`).

### Customer API (all JSON; errors are `{ error: { code, message, details? } }`)

| Endpoint                                                     | Auth           | Body / query → response                                                                                                     |
| ------------------------------------------------------------ | -------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/me`                                                | –              | `{ user: publicUser \| null, adminPath }`                                                                                   |
| `GET /api/search?q=`                                         | –              | `{ products[5], total, brands, categories }` (rate limited)                                                                 |
| `GET /api/count?<filters>`                                   | –              | `{ count }`                                                                                                                 |
| `GET /api/products?ids=a,b`                                  | –              | `{ products: ProductCardData[] }`                                                                                           |
| `GET /api/taxonomy`                                          | –              | `getTaxonomy()`                                                                                                             |
| `POST /api/cart/quote`                                       | –              | `{ lines:[{variantId,qty}] }` → same shape as before (`lines`, `subtotal`, `shipping`, `total`)                             |
| `GET/PUT /api/cart`                                          | customer       | `{ lines:[{variantId,qty}] }` (PUT replaces)                                                                                |
| `POST /api/merge`                                            | customer       | `{ cart, wishlist }` → merged `{ cart, wishlist }`                                                                          |
| `GET/PUT/POST /api/wishlist`                                 | customer       | `{ productIds }`; POST `{ productId, on }` toggles                                                                          |
| `POST /api/checkout/quote`                                   | optional       | `{ lines?, address?:{country,region?}, addressId?, shippingRateId?, couponCode?, currency? }` → `CheckoutQuote` (see below) |
| `POST /api/checkout`                                         | customer       | see below → `{ order, next }`                                                                                               |
| `GET /api/orders`                                            | customer       | `{ orders: [{ number, status, statusLabel, paymentStatus, total, currency, createdAt }] }`                                  |
| `GET /api/orders/:number`                                    | customer       | `{ order: OrderView }`                                                                                                      |
| `POST /api/track`                                            | –              | `{ number, email }` → `{ order: OrderView }` (address reduced to city/country)                                              |
| `GET /api/reviews?productId=`                                | optional       | `{ canReview, verifiedBuyer, alreadyReviewed, signedIn }`                                                                   |
| `POST /api/reviews`                                          | verified buyer | `{ productId, rating 1-5, title, body, photos[] }` → 201 `{ review: { id, status } }`                                       |
| `POST /api/uploads`                                          | customer       | multipart `file` (review photo, ≤3 MB) → `{ url, width, height }`                                                           |
| `GET/POST /api/addresses`, `PATCH/DELETE /api/addresses/:id` | customer       | address `{ name, line1, line2?, city, region?, postcode, country (ISO2), phone?, isDefault? }`                              |
| `POST /api/visit`                                            | –              | call once per page load (conversion rate), 204                                                                              |

**CheckoutQuote** (`import type { CheckoutQuote } from "@/server/checkout/service"`):
`lines[]` (with `qty`, `requested`, `stock`, `available`, `unitPrice`, `lineTotal`, `discount`, `product`),
`missing[]`, `subtotal`, `discount`, `shipping`, `tax`, `total`, `pricesIncludeTax`, `coupon` (`{ ok, code, message? }`),
`shippingOptions[{ id, name, price, etaDays, free }]`, `shippingRateId`, `noShipping`,
`paymentOptions[{ id, name, kind, available, reason?, chargeCurrency, instructions? }]`,
`currency { base, display, rate, displayTotal }`. All money in base-currency minor units.

**Place order** `POST /api/checkout`:
`{ addressId? | address?, saveAddress?, shippingRateId, couponCode?, currency?, paymentMethod: "stripe"|"paypal"|"cod",
idempotencyKey (newCheckoutKey(), reuse on retry), expectedTotal? (the total shown), customerNote?, turnstileToken? }`.
Uses the customer's **saved cart** (PUT `/api/cart` first). Response `next`: `{ type: "redirect", url }` → go to the gateway;
`{ type: "none", url }` → go to the confirmation page. Error codes to handle: `login_required`, `empty_cart`,
`stock_changed` (`details.missing/short`), `total_changed` (`details.total`), `coupon_invalid`, `shipping_unavailable`,
`payment_unavailable`, `payment_failed`, `bot_check`, `rate_limited`, `maintenance`.

Pages the backend links to (frontend builds them): `/checkout/complete?order=<number>` (gateway return,
show order + "payment being confirmed" while `paymentStatus` is `pending`), `/checkout?cancelled=<number>`,
`/track?order=<number>` (in emails), the password reset page passed as `redirectTo`.

**OrderView**: `number, status, statusLabel, paymentStatus, paymentMethod, createdAt, paidAt, subtotal, discount,
shipping, tax, total, refunded, chargeCurrency, chargeTotal, couponCode, shippingMethod, courier, trackingNumber,
shippingAddress, items[], steps[{status,label,at}]` (fixed Placed→Delivered progress) and `timeline[]` (every visible event).

### Admin (Server Components and Server Actions)

Every admin path runs `checkAdmin`: an admin-password session (`ADMIN_SESSION_DAYS`, default 400) +
`ADMIN_EMAIL` + admin role in DB + not blocked + own password chosen + 2FA when the owner turned it on
(checked once per session; again within `stepUpFreshMinutes`, default 10, for sensitive actions).

- Gate: `getAdminGate()` (`src/server/admin/pages.ts`) → `{ mode: "preview" } | { mode: "live", user, totpEnabled } | { mode: "denied", code, message }`.
  Codes: `login_required`/`reauth` → sign in; `password_change_required` → choose-password screen; `not_admin` → refuse; `2fa_setup_required` → setup screen; `2fa_required` → code screen.
- Loaders (all return `{ ok: true, data } | { ok: false, code, message }`): `adminMe`, `adminDashboard`, `adminVisits(days)`,
  `adminHealth`, `adminVersion`, `adminOrders(q)`, `adminOrder(number)`, `adminProducts(q)`, `adminProduct(id)`, `adminInventory(q)`,
  `adminStockHistory(variantId)`, `adminCategories`, `adminAttributes`, `adminCustomers(q)`, `adminCustomer(id)`, `adminCoupons`, `adminReviews(q)`,
  `adminShipping`, `adminTax`, `adminPayments`, `adminReports({from,to,compare})`, `adminSettings`, `adminAudit(page)`.
- Server actions (`src/server/admin/actions.ts`, last arg `code?` = authenticator/backup code after a `2fa_fresh_required` answer):
  `adminStartTotpSetup()` → `{ secret, uri }`, `adminEnableTotp(code)` → `{ backupCodes }`, `adminVerifyTotp(code)`,
  `adminDisableTotp(code)` → `{ warning }`, `adminChangeStatus({orderNumber,to,note,courier,trackingNumber})`,
  `adminSetTracking`, `adminMarkPaid`_, `adminRefund({orderNumber,amount?,reason,restock})`_, `adminSaveProduct(form)`,
  `adminSetProductStatus`_, `adminBulkUpdateVariants(changes)`_, `adminImportProductsCsv(csv, dryRun)`_, `adminAdjustStock`,
  `adminSetCustomerBlocked`_, `adminUpdateSettings(key, patch)`_, `adminSavePaymentProvider(id, {enabled, values})`_,
  and `adminRequest(method, path, body?, code?)` for any endpoint below. (* = sensitive)

### Admin HTTP API — `/api/admin/*`

| Module    | Endpoints                                                                                                                                                                                                                                                                                                                                                                                |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2FA       | `GET me`, `POST 2fa/setup`, `2fa/enable {code}`, `2fa/verify {code\|backupCode}`, `2fa/disable {code, confirm:true}`*                                                                                                                                                                                                                                                                    |
| Dashboard | `GET dashboard` (today vs same time yesterday, week vs last week: revenue, orders, AOV, conversion, each with `explanation`; `alerts[{ level, key, message, count?, filter? }]` where `filter` is the query for the matching list, e.g. `{ status: "placed,confirmed,packed" }` for orders or `{ low: "1" }` for inventory; `lowStock`), `GET visits?days=`, `GET health`, `GET version` |
| Products  | `GET products?search&status&category&page`, `POST products`, `GET/PATCH products/:id`, `POST products/:id/status`_, `POST products/:id/archive`, `POST products/bulk`_, `GET products/export` (CSV), `POST products/import {csv, dryRun}`*, `POST uploads` (multipart image ≤8 MB → Cloudinary)                                                                                          |
| Catalog   | `GET/POST categories`, `DELETE categories/:id`, `GET attributes`, `POST/PATCH attributes/:key` (rename e.g. "Department" → "Collection"), `POST attributes/:key/values`, `DELETE attributes/:key/values/:slug`                                                                                                                                                                           |
| Inventory | `GET inventory?low=1&search`, `POST inventory/:variantId/adjust {delta\|set, reason, note}`, `PATCH inventory/:variantId {lowStockThreshold}`, `GET inventory/:variantId/history`                                                                                                                                                                                                        |
| Orders    | `GET orders?status&paymentStatus&provider&search&from&to&page`, `GET orders/export?from&to`, `GET orders/:id`, `GET orders/by-number/:number`, `POST orders/:id/status`, `POST orders/:id/tracking`, `POST orders/:id/mark-paid`_, `POST orders/:id/refund {amount?, reason, restock}`_, `GET orders/:id/invoice` & `packing-slip` (printable HTML)                                      |
| Customers | `GET customers?search&page` (rows: `id, name, email, blocked, createdAt, orders, totalSpend, lastOrderAt, lastOrderNumber`), `GET customers/:id` (orders, total spend, last order), `POST customers/:id/block {blocked, reason}`*                                                                                                                                                        |
| Coupons   | `GET coupons` (with redemptions, discount given, revenue), `POST coupons`_, `PUT/DELETE coupons/:id`_                                                                                                                                                                                                                                                                                    |
| Reviews   | `GET reviews?status&productId&rating&page&pageSize` (rating = exact stars, pageSize ≤ 200), `POST reviews/:id/status {approved\|hidden}`, `POST reviews/:id/reply {reply}`                                                                                                                                                                                                               |
| Shipping  | `GET shipping`, `POST shipping/zones`_, `PUT/DELETE shipping/zones/:id`_, `POST shipping/zones/:id/rates`_, `PUT/DELETE shipping/rates/:id`_                                                                                                                                                                                                                                             |
| Tax       | `GET tax`, `PATCH tax {enabled, pricesIncludeTax, taxShipping}`_, `POST tax/rates {country, region?, rateBps}`_, `DELETE tax/rates/:id`*                                                                                                                                                                                                                                                 |
| Payments  | `GET payments` (fields, masked secret hints, missing keys), `PUT payments/:id {enabled, values}`*                                                                                                                                                                                                                                                                                        |
| Reports   | `GET reports?from&to&compare` (sales over time + previous period, top products/categories, revenue by payment method, coupon impact, repeat vs new, abandoned carts, `summary` sentences), `GET reports/:kind/export` (CSV; kind = sales, products, categories, payments, coupons, customers)                                                                                            |
| Settings  | `GET settings`, `PATCH settings/:key`* (store, currency, tax, inventory, orders, security, reviews, maintenance, emailTemplates)                                                                                                                                                                                                                                                         |
| Logs      | `GET audit`, `GET security-events`                                                                                                                                                                                                                                                                                                                                                       |

## Business rules worth knowing

- Money: integers in minor units of the base currency. Display currency uses the admin's manual rates; the gateway
  charges the display currency if it supports it, otherwise the base currency (`chargeCurrency`, `chargeTotal` on the order).
- Tax: `pricesIncludeTax` (UK style, tax shown as included) or added at checkout; rate per country/region.
- Shipping: zone by country (`*` = rest of world), flat or weight-based (per started kg), free over an amount
  (after discounts), free-shipping coupons.
- Coupons: percent / fixed / free shipping; min order, dates, total and per-customer limits, product/category scope.
  Per-customer coupons need sign-in. Limits are re-checked under a row lock when the order is placed.
- Placing an order locks the variant rows, re-prices, takes stock with `stock >= qty` guards, records the coupon
  use and writes the order in one transaction. A failed payment start, a failed-payment webhook, a cancel or the
  expiry job puts stock and coupon uses back.
- Paid only by a verified webhook whose amount and currency match; webhook events are idempotent. COD stays Unpaid
  until the admin marks it paid.
- Order emails (Resend) go out for every status change; online orders skip the "Placed" email and get "Confirmed"
  after payment. Without Resend keys emails are printed to the server log in development.
- Reviews: buyers of a paid or delivered order, one per product; optional admin approval (`reviews.requireApproval`).
- Admin path: `ADMIN_PATH=/manage-xyz` serves the admin there and makes `/admin` 404 (decision 1b).

## Security baseline

Zod on every endpoint body/query; Drizzle parameterised queries; rate limits (search, quote, coupon, checkout,
track, reviews, admin, 2FA; Better Auth limits on sign-in/up/reset, stored in the DB); CSRF: `src/proxy.ts` refuses
state-changing `/api` calls from other origins (webhooks, cron and Better Auth exempt; server actions have Next's own check);
CSP, HSTS (prod), X-Frame-Options DENY, Referrer-Policy, Permissions-Policy; Turnstile on sign-up/in/reset and checkout
when keys are set; uploads checked by file signature and size (no SVG); secrets encrypted with AES-256-GCM;
audit log for every admin write; security events table; session cookies HttpOnly + SameSite=Lax + Secure on https.

## Not verified here

Tested against PGlite (real Postgres in WASM) with the real migrations and over the `pg` driver via `npm run db:local`.
Route handlers + Better Auth were exercised end to end by `src/server/__tests__/routes.integration.test.ts`
(run with `ROUTES_DB_URL=... npx vitest run routes` against `npm run db:local` after `npm run setup`).
A full browser run (cart → sign-up at checkout → COD order → order page, account, tracking → admin
Confirmed/Packed/Shipped → customer tracking) passed on 2026-11-30 against `npm run db:local`.
Admin pages in such a run need a signed-in admin, and Google sign-in can't run headless, so
`scripts/e2e-admin-session.ts` (TEST-ONLY: refuses unless `E2E_ALLOW=1`, non-production and a localhost
database) creates the same rows a real Google sign-in + 2FA setup would (Google account link, session,
authenticator, passed 2FA check) and prints the session cookie. The admin rule itself is unchanged.
Not exercised: Neon itself, Google OAuth, live Stripe/PayPal calls (Stripe webhook signature verification is tested with
Stripe's own test-signature helper), Resend, Cloudinary, Turnstile, concurrent checkouts on a real server.

### Admin save notes

- `adminSaveProduct` / `PATCH products/:id` only change the fields you send. A variant without `weightGrams`
  keeps its stored weight (new variants default to 0). `images` replaces the image rows when sent; `art`
  (card art incl. `photo` / `photoAlt`) can be sent directly for products that have no image rows.
- `GET orders?status=` accepts several statuses separated by commas.

## Site settings (Appearance), uploads, maintenance

- **Contract:** `src/config/site.ts` (`SiteConfig`, owned by the frontend). Stored as the `site` setting, validated by
  `src/server/site-schema.ts` (compile-time check that it matches `SiteConfig` exactly). Missing parts fall back to
  `siteDefaults`. Rules: colours `#rrggbb`; fonts from `fontChoices`; section types from `sectionTypes`; links only
  `/path`, `https:` or `mailto:` (no `javascript:`, `data:`, `//host`); images only `https:` or `/uploads/<file>`;
  ≤ 8 hero slides, ≤ 20 sections (unique ids), ≤ 10 announcement messages, ≤ 6 footer columns, ≤ 12 links per list.
- **Read (storefront):** `getSiteConfig()` and `getMaintenanceInfo()` in `src/server/site.ts` ("use cache", tag `site`; no DB → `siteDefaults`).
- **Admin:** `adminSite()` (pages.ts), `adminSaveSite(site)` / `adminResetSitePart(part)` (actions.ts);
  HTTP `GET/PUT /api/admin/site`, `POST /api/admin/site/reset {part}`. Admin-only, audit-logged, not 2FA-sensitive;
  the `site` cache tag is expired immediately.
- **One store name:** `site.brand.name` and `settings.store.name` are kept equal whichever is saved, and a rename also
  replaces the old name (whole word) in `seo.titleTemplate` and `seo.homeTitle` (emails, invoices,
  payment pages and the 2FA issuer read `store.name`).
- **Uploads:** `POST /api/admin/uploads` (multipart `file`, JPEG/PNG/WebP/AVIF by file signature, ≤ 8 MB, no SVG,
  30 per 10 min) → `{ url, width, height, publicId }`. Cloudinary when configured, otherwise saved in `UPLOAD_DIR`
  (default `.data/uploads`) and served at `/uploads/<file>` (proxy → `/api/files/<file>`).
- **Maintenance:** `settings.maintenance.enabled` makes `src/proxy.ts` answer storefront pages with **503** and the
  `/maintenance` page (frontend builds it; message from `getMaintenanceInfo()`). Open during maintenance: `/admin`
  (and `ADMIN_PATH`), `/signin`, `/maintenance`, every `/api` route, and any page for a signed-in admin. Checkout
  is refused server-side (`maintenance` error). The flag is read with a 10 s cache.

## Added in the BRD gap pass (2026-11-30)

- **Reviews on the product page:** `getProduct()` reviews now also carry `photos: string[]`, `reply: string | null`,
  `replyDate: string | null` and `verified: boolean` (type `StoreReview` in `src/server/catalog/queries.ts`).
  Photos must be our own uploads (Cloudinary folder, or `/uploads/<file>` without Cloudinary).
- **Guest abandoned carts:** only with analytics consent (cookie `store_consent` whose comma list includes `analytics`), `POST /api/cart/quote` sets an anonymous `store_cid` cookie (random id, HttpOnly, 60 days)
  for signed-out shoppers and keeps one snapshot of their priced cart (`guest_carts`, migration 0003). Signing in links it,
  ordering converts it, the cron job deletes snapshots older than 60 days. Reports: `abandonedCarts` =
  `{ carts, value, signedInCarts, signedInValue, guestCarts, guestValue }`. Mention this cookie in the privacy policy.
- **Audit log viewer:** `adminAudit({ action?, entity?, entityId?, search?, from?, to?, page?, pageSize? })` →
  `{ items[{ id, at, actorEmail, action, entity, entityId, data, ip }], total, page, pageSize, actions[{ action, count }] }`;
  `adminSecurityEvents()` for failed logins and refused admin attempts.
- **Sitemap data:** `getSitemapEntries()` in `src/server/seo.ts` → `[{ path, lastModified, priority }]` (home, shop,
  categories, departments, active products; cached with the catalog). The frontend's `app/sitemap.ts` prefixes `APP_URL`.
- **Backups:** `npm run backup` (pg_dump if installed, else gzipped JSON of every table into `BACKUP_DIR`, keeps `BACKUP_KEEP`);
  `npm run backup -- --restore <file.json.gz>` into a database prepared with `npm run db:migrate`. Round trip verified.
- **CI:** `.github/workflows/ci.yml` (typecheck, lint, tests, build on every PR and push to main; gitleaks secret scan;
  `npm audit` high/critical), `.github/dependabot.yml` (weekly npm + actions).
- **Prettier:** `.prettierrc.json`, `npm run format` / `format:check` (backend files formatted; not enforced in CI yet).
- **Security pass:** rate limits added to `/api/merge`, `/api/products`, webhooks (300/min/IP) and uploads; order numbers
  validated; admin list date filters validated (400, not 500); CSV import accepts up to 5 MB.

### Category and department tiles

Tile photos, labels and order come from the taxonomy (`getTaxonomy()`), not the site settings. Editors:
`adminCategories()` / `adminAttributes()` (pages.ts) and actions `adminSaveCategory`, `adminDeleteCategory` (409 `in_use`
while products use it), `adminReorderCategories(ids)`, `adminRenameAttribute(key, { label })`,
`adminSaveAttributeValue(key, { slug, label, single?, photo?, sort? })`, `adminDeleteAttributeValue`,
`adminReorderAttributeValues(key, slugs)`. Photos follow the site image rule (https or /uploads/<file>).

### Consent

Optional tracking runs only when cookie `store_consent` contains `analytics` (comma list, e.g. `necessary,analytics`):
the `store_cid` guest-cart cookie and snapshot, and `POST /api/visit` visitor counting. Without consent nothing is set or
stored; when consent is withdrawn the next cart price check clears `store_cid` and deletes its snapshot.

## Featured, pages, SEO keywords, database status (2026-12-01)

- **SEO settings:** `site.seo` = `{ homeTitle (empty = store name), appendStoreName, description, keywords (comma-separated), shareImage }`.
  No `{placeholders}`. Old saves with `titleTemplate` still load (the key is dropped).
- **Featured products:** `products.featured` (migration 0004). `featured(limit)` in `src/lib/catalog.ts` (cached, tag
  `catalog`, DB and no-DB). `listProducts`/`countProducts` honour `featured: true` (`?featured=1`). Sample store features
  p5, p8, p14, p17, p19, p24 (`src/db/featured.ts`; a seed product's own `featured` wins). Admin: `featured` on
  `adminSaveProduct`, in `adminProducts` rows and the CSV (`featured` = yes/blank).
- **Product page data:** `getProduct()` returns `StoreProduct` = Product + `featured` + `seo: { title, description, keywords }`.
- **SEO keywords:** `seoKeywords` (comma-separated, ≤ 300) on products and categories (admin save, CSV `seo_keywords`,
  `getTaxonomy()` categories).
- **Pages** (`pages` table): plain-text body, paragraphs separated by a blank line, no HTML. Live at `/pages/<slug>`
  (`pageHref()`). Public: `getPage(slug)`, `listFooterPages()`, `listPageSlugs()` in `src/server/pages/cached.ts`
  (tag `pages`). Admin: `adminPages()`, `adminPage(id)`, `adminSavePage`, `adminDeletePage`, `adminReorderPages`;
  HTTP `GET/POST /api/admin/pages`, `GET/PUT/DELETE /api/admin/pages/:id`, `POST /api/admin/pages/reorder`.
  Reserved slugs (shop, product, cart, checkout, account, admin, api, signin, track, order, privacy, wishlist,
  reset-password, maintenance, …) are refused. Setup seeds About us and Delivery & returns.
- **Database status:** `adminDatabaseStatus()` (no credentials; "not configured" without DATABASE_URL; flags the PGlite
  dev database as development-only) and `adminTestDatabase()` (write/read/delete round trip);
  HTTP `GET /api/admin/database`, `POST /api/admin/database/test`.
- **Temporary database:** `npm run db:dev` = PGlite on 127.0.0.1:5433, data in `.data/pglite`, migrations + sample data if
  empty. `DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5433/postgres?sslmode=disable`, `DATABASE_POOL_MAX=2`.
- **Store contact details:** `getStoreContact()` in `src/server/site.ts` → `{ name, supportEmail, contactPhone, address, country }`
  from Settings → General (cached, tag `site`, expired on save; no DB → `src/config/store.ts`).
- Page slug `pages` is reserved too.

### Local admin sign-in (development only)

`devAdminLoginEnabled()` (`src/server/auth/dev-login.ts`) is true only when NODE_ENV != production, ALLOW_DEV_ADMIN_LOGIN=1,
DATABASE_URL is localhost/127.0.0.1/::1 and ADMIN_EMAIL + BETTER_AUTH_SECRET are set. `POST /api/dev/admin-login` (same-origin)
then creates a real admin session (Google account link + session cookie), creates the authenticator if missing (secret returned
once as `totp: { secret, uri }`) and counts as the 2FA check for that session; audit action `auth.dev_login`. Otherwise 404.
