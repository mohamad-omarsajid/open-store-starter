# 10. How it works

What happens behind the scenes, in plain language. Useful if you want to understand the store before
you rely on it, or before you change the code.

**On this page:** [The big picture](#the-big-picture) · [What's stored where](#whats-stored-where) ·
[From admin edit to live shop](#from-admin-edit-to-live-shop) · [A customer's order](#a-customers-order) ·
[Security](#security) · [Speed](#speed) · [The code](#the-code)

---

## The big picture

```text
                    ┌─────────────────────────────────────────┐
  Customers ──────► │  Shop        /  /shop  /product  /cart  │
                    │              /checkout  /track  /pages   │
                    ├─────────────────────────────────────────┤
  You ────────────► │  Admin       /admin  (or your ADMIN_PATH) │
                    ├─────────────────────────────────────────┤
                    │  Server      prices · stock · orders ·  │
                    │              payments · emails · search │
                    └──────────────────┬──────────────────────┘
                                       │
                    ┌──────────────────▼──────────────────────┐
                    │  PostgreSQL database                     │
                    │  products · orders · customers · settings│
                    └─────────────────────────────────────────┘
        Optional services:  Google · Stripe · PayPal · Resend · Cloudinary · Turnstile
```

One app serves the shop, the admin and the server code. It's built with
[Next.js](https://nextjs.org) and TypeScript, keeps everything in a [PostgreSQL](https://www.postgresql.org)
database (through [Drizzle ORM](https://orm.drizzle.team)), and handles accounts with
[Better Auth](https://www.better-auth.com).

---

## What's stored where

| Kind of thing                                                                 | Where it lives                   | Changed in                            |
| ----------------------------------------------------------------------------- | -------------------------------- | ------------------------------------- |
| Products, stock, orders, customers, reviews, coupons                          | Database                         | The admin                             |
| The whole look: brand, theme, home page, menus, footer, animation, SEO, texts | Database (site settings)         | Admin → Appearance                    |
| Shipping, tax, payment methods, currencies, emails, maintenance               | Database (settings)              | The admin                             |
| Payment keys and the 2FA secret                                               | Database, **encrypted**          | Admin → Payments, Password & security |
| Photos you upload                                                             | Cloudinary, or the server's disk | Any photo field in the admin          |
| Database address, sign-in secret, service keys, starting admin password       | **Environment variables** only   | `.env.local` or the host's settings   |
| Store defaults for a fresh install                                            | The code (`src/config/`)         | A developer                           |

Because the look and content are stored as settings, **you never need to change code to change the
shop**. A fresh install starts from the defaults in `src/config/site.ts` and `src/config/store.ts`.

---

## From admin edit to live shop

```text
 Edit in the admin ─► Draft (only in your browser) ─► Save ─► checked on the server ─► database
                                                                    │
                                     shop pages are rebuilt with the new settings ◄─┘
                                                                    │
                          open shop tabs notice within ~3 seconds and refresh in place
```

1. **Draft**: while you edit, changes exist only in your browser, so you can try things freely. The
   previews in the admin show the draft.
2. **Save**: the server checks every value (lengths, colours, links, required fields) before storing
   anything. It records who made the change in the activity log.
3. **Refresh**: the shop's saved pages are refreshed straight away. Any open shop tab checks for changes
   every 3 seconds while visible, and refreshes in place without losing the bag, scroll position or
   typed text.

---

## A customer's order

1. **The bag**: guests' bags are kept on the device; signed-in customers' bags are saved to their
   account, and the two are merged when a guest signs in.
2. **Checkout**: the server works out every price, discount, delivery charge and tax again from the
   database. Whatever the browser sends, the customer pays the correct amount.
3. **Stock is reserved** inside a database transaction, so two people can't buy the last item.
4. **Payment**:
   - _Card or PayPal_: the customer pays on Stripe's or PayPal's own page. Card details never touch
     your server. The order is marked paid only when Stripe or PayPal sends a signed message
     (_webhook_) that the server verifies, with the right amount and currency.
   - _Cash on delivery or your own methods_: the order waits until you mark it paid.
5. **Unpaid online orders** are cancelled after 60 minutes by the [scheduled job](going-live.md#scheduled-job),
   and their stock goes back on sale.
6. **Updates**: each status change you make is recorded on the order's timeline and emailed to the customer.

---

## Security

| Area          | How it's protected                                                                                                                                                                                                    |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Admin**     | One hashed password; a starting password that must be replaced; `admin` only on a local setup; rate-limited sign-in; optional authenticator code with fresh checks for risky actions; an activity log of every change |
| **Customers** | Hashed passwords, a lockout after repeated failures, optional Google sign-in, optional email confirmation, optional Cloudflare Turnstile bot check                                                                    |
| **Money**     | Prices, stock, discounts, tax and order status decided on the server, in database transactions; payments confirmed only by verified webhooks, each applied once                                                       |
| **Requests**  | Every input validated; rate limits; cross-site request checks; strict security headers (Content Security Policy, HSTS, no framing)                                                                                    |
| **Uploads**   | Checked by their real file type and size; no SVG                                                                                                                                                                      |
| **Secrets**   | Only in environment variables; payment keys and the 2FA secret encrypted in the database; `.env` files excluded from Git                                                                                              |

Found a security problem? Please report it privately, as described in [SECURITY.md](../SECURITY.md).

---

## Speed

- Shop pages are prepared ahead and served from cache. Only personal parts (the bag, the account menu)
  are filled in per visitor.
- Photos are resized for each screen and served in modern formats. Only the photos on screen load first.
- Database queries are indexed and run in parallel where possible.
- The admin keeps typing and dragging instant: checks run a moment later, when the browser is free.

---

## The code

```text
src/
  app/
    (store)/        shop pages: home, shop, product, cart, checkout, account, order, track, pages
    admin/          the admin (every page checks the admin session on the server)
    api/            the API: auth, cart, checkout, webhooks, admin, uploads, cron
  components/       the building blocks of the shop and admin screens
  config/           store defaults (store.ts), the editable look and content (site.ts), texts
  db/               database tables (schema.ts) and numbered migrations
  lib/              shared helpers for the browser
  server/           business rules: pricing, checkout, orders, payments, auth, admin, search
  proxy.ts          security headers, request checks, the secret admin path, maintenance mode
plugins/payments/   Stripe, PayPal, cash on delivery, and a template for adding a new gateway
scripts/            setup, the temporary database, backups, admin password reset
```

- **Developer reference**: every server function, route and rule is in [BACKEND.md](../BACKEND.md).
- **Add a payment gateway**: copy `plugins/payments/_template` (see its README).
- **Change the database**: edit `src/db/schema.ts`, run `npm run db:generate`, then `npm run db:migrate`.

---

[← 9. Going live](going-live.md) · [Documentation home](README.md) · Next: [11. Problems and fixes →](troubleshooting.md)
