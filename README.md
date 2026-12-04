<div align="center">

# Kiosk

### An open-source online store that is 100% editable from its admin, no code needed

Storefront, checkout, payments, orders and a complete admin panel in one Next.js app.<br>
Every word, photo, colour, font, section, size, menu and animation is changed from the admin.

[**Documentation**](docs/README.md) · [**Quick start**](#quick-start) · [**Admin guide**](docs/editing-the-website.md) · [**Go live**](docs/going-live.md)

![Next.js 16](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15%2B-4169e1?logo=postgresql&logoColor=white) ![100% editable](https://img.shields.io/badge/storefront-100%25%20editable-2ea44f)

</div>

<p align="center">
  <img src="docs/images/walkthrough.gif" alt="A short walkthrough: the shop, the admin dashboard, editing the store name with a live preview, changing the theme, resizing a home page section by dragging, the opening animation styles, and the products list" width="900">
</p>

---

<a id="100-editable"></a>

## ✏️ 100% editable

Nothing customers see is locked in code. From the admin you control:

| Area                         | What you can change                                                                                                                                    |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 🏷️ **Brand**                 | Store name, tagline, logo, logo size, browser tab icon                                                                                                 |
| 🎨 **Theme**                 | Six colours, a dark mode, heading and body fonts, corner style, capitals                                                                               |
| 🧱 **Home page**             | Sections in any order: hero slides (photo, phone photo, video), category and department tiles, product rows, banners, text. Show, hide, add, duplicate |
| 📐 **Sizes**                 | Drag any section's edges to set its width, height and spacing, or type exact pixels                                                                    |
| ✨ **Opening animation**     | Seven styles, or none, with your own colours and timing                                                                                                |
| 🧭 **Navigation and footer** | Header links, menu, footer columns, perks, social links, newsletter, copyright                                                                         |
| 🔎 **SEO and texts**         | Titles, descriptions, share image, keywords, button labels and short messages                                                                          |
| 📄 **Pages**                 | About us, FAQ, delivery, policies, each with its own SEO, shown in the footer                                                                          |
| 🛍️ **Catalogue**             | Products, variants, stock, categories, departments, ranges, CSV import and export                                                                      |
| 🚚 **Selling**               | Delivery zones and rates, tax, currencies, coupons, payment methods, order emails                                                                      |

Changes stay in a draft until you press **Save**; then open shop tabs update within seconds.

<table>
  <tr>
    <td width="50%"><img src="docs/images/admin-home-sections.jpg" alt="Home page sections with a drag-to-resize box"><br><sub><b>Home page sections:</b> drag to resize, reorder, show or hide</sub></td>
    <td width="50%"><img src="docs/images/admin-theme.jpg" alt="Theme editor with live preview"><br><sub><b>Theme:</b> colours, fonts and corners with a live preview</sub></td>
  </tr>
  <tr>
    <td><img src="docs/images/admin-dashboard.jpg" alt="Admin dashboard"><br><sub><b>Dashboard:</b> the numbers explained, and what needs attention</sub></td>
    <td><img src="docs/images/admin-intro.jpg" alt="Opening animation styles"><br><sub><b>Opening animation:</b> pick a style or switch it off</sub></td>
  </tr>
</table>

---

<a id="the-shop"></a>

## 🛒 The shop

<table>
  <tr>
    <td width="74%"><img src="docs/images/shop-home.jpg" alt="Shop home page with the hero slider and New in"><br><sub><b>Home page</b>, built from the sections you arrange</sub></td>
    <td width="26%"><img src="docs/images/shop-phone.jpg" alt="Shop home page on a phone"><br><sub><b>On a phone</b></sub></td>
  </tr>
</table>
<table>
  <tr>
    <td width="50%"><img src="docs/images/shop-catalog.jpg" alt="All products with department tabs, category chips, sorting and filters"><br><sub><b>Catalogue</b> with search, filters and sorting</sub></td>
    <td width="50%"><img src="docs/images/shop-product.jpg" alt="Product page with photos, sizes and Add to bag"><br><sub><b>Product page</b> with sizes, stock and reviews</sub></td>
  </tr>
</table>

- **Search** that forgives typos ("hodie" finds hoodies), with instant suggestions and price phrases ("under 20")
- **Filters** by department, category, brand, price, range, rating, stock and sale, kept in the address
- **Variants** (sizes or anything else) with their own price, SKU and stock; low-stock and sold-out states
- **Bag and wishlist** for guests and customers, merged when a guest signs in
- **Accounts** with email and password, or [Google](docs/google-sign-in.md)
- **Checkout** with address, delivery option, coupon and payment, every amount recalculated on the server
- **Payments**: Stripe, PayPal, cash on delivery, and your own methods (bank transfer, EasyPaisa, JazzCash…)
- **After the order**: confirmation, status emails, and tracking by order number and email
- **Reviews** from verified buyers with photos; **currencies** with your own exchange rates
- **Dark mode**, cookie consent, privacy page, maintenance mode, sitemap, phone-first design

---

<a id="the-admin"></a>

## 🛠️ The admin

| Area                            | What you do there                                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Dashboard and reports**       | Today and this week compared, a 14-day chart, alerts, and reports with CSV export                                         |
| **Orders**                      | Placed → Confirmed → Packed → Shipped → Delivered, couriers and tracking, refunds, invoices and packing slips             |
| **Customers, coupons, reviews** | Spend and history, blocking; percentage, fixed and free-delivery codes; approve, hide and reply                           |
| **Catalogue**                   | Products, variants, photos, SEO, bulk edit, CSV, inventory with stock history                                             |
| **Appearance and pages**        | Everything in [100% editable](#100-editable)                                                                              |
| **Shipping, tax, payments**     | Zones and rates, tax rules, payment keys stored encrypted                                                                 |
| **Settings**                    | Contact details, currencies, password and authenticator code, email templates, maintenance, database health, activity log |

Read the full [admin guide](docs/README.md#guides).

---

<a id="quick-start"></a>

## 🚀 Quick start

You need **[Node.js](https://nodejs.org) 20.9+**. No database to install: a temporary one is included.

```bash
git clone https://github.com/mohamad-omarsajid/open-store-starter.git store
cd store
npm ci
cp .env.example .env.local      # Windows PowerShell: Copy-Item .env.example .env.local
```

In `.env.local`, set `BETTER_AUTH_SECRET` (32+ random characters) and `ADMIN_EMAIL` (your email). Then,
in two terminals:

```bash
npm run db:dev     # terminal 1: temporary database with a sample store (leave running)
npm run dev        # terminal 2: the website (leave running)
```

| Address                         | What opens                                                                         |
| ------------------------------- | ---------------------------------------------------------------------------------- |
| **http://localhost:3000**       | The shop                                                                           |
| **http://localhost:3000/admin** | The admin. Starting password `admin` (on your computer only), then choose your own |

Step by step: [Getting started](docs/getting-started.md).

---

<a id="documentation"></a>

## 📚 Documentation

| Guide                                                          | What it covers                                                         |
| -------------------------------------------------------------- | ---------------------------------------------------------------------- |
| [1. Getting started](docs/getting-started.md)                  | Install and run on your computer                                       |
| [2. Admin access](docs/admin-access.md)                        | Password, authenticator code, forgotten password, secret admin address |
| [3. Google sign-in](docs/google-sign-in.md)                    | Step by step, on localhost and on a live site                          |
| [4. Editing the website](docs/editing-the-website.md)          | Brand, theme, home page, sizes, animation, menus, SEO, pages           |
| [5. Products and catalogue](docs/catalog.md)                   | Products, variants, stock, categories, CSV                             |
| [6. Orders and customers](docs/orders-and-customers.md)        | Dashboard, reports, orders, refunds, coupons, reviews                  |
| [7. Shipping, tax and payments](docs/shipping-tax-payments.md) | Zones, rates, tax, Stripe, PayPal, cash on delivery                    |
| [8. Store settings](docs/settings.md)                          | Currencies, emails, maintenance, database, activity log                |
| [9. Going live](docs/going-live.md)                            | Database, hosting, environment variables, services, checklist          |
| [10. How it works](docs/how-it-works.md)                       | Drafts, saving, orders, security, the code                             |
| [11. Problems and fixes](docs/troubleshooting.md)              | Common problems and solutions                                          |
| [BACKEND.md](BACKEND.md)                                       | Developer reference: server functions, routes, rules                   |

---

<a id="going-live-in-short"></a>

## 🌍 Going live in short

1. Create a free Postgres database at [Neon](https://neon.tech).
2. Deploy to [Vercel](https://vercel.com), Railway, Render, Hostinger or a VPS.
3. Set the environment variables: `DATABASE_URL`, `APP_URL`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`,
   `ADMIN_EMAIL`, `ADMIN_PASSWORD` (plus email, images and payments when you use them).
4. Run `npm run setup` once against the live database.
5. Open `/admin`, sign in with `ADMIN_PASSWORD`, and choose your own password.

Everything in detail: [Going live](docs/going-live.md).

---

<a id="commands"></a>

## ⌨️ Commands

| Command                                                 | What it does                                                                                                |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                           | Development server on http://localhost:3000                                                                 |
| `npm run db:dev`                                        | Temporary Postgres on port 5433, with tables and a sample store (keep it running)                           |
| `npm run setup`                                         | Tables, default settings, sample products and the admin account (safe to repeat; `-- --no-sample` for none) |
| `npm run db:migrate`                                    | Apply new database changes after an update                                                                  |
| `npm run db:generate`                                   | Create a migration after editing `src/db/schema.ts`                                                         |
| `npm run db:studio`                                     | Browse the database in Drizzle Studio                                                                       |
| `npm run build` / `npm start`                           | Production build and server                                                                                 |
| `npm run admin:reset-password`                          | Forgot the admin password: go back to the starting password                                                 |
| `npm run backup`                                        | Back up the database (`-- --restore <file>` to load one)                                                    |
| `npm test`                                              | Tests, against an in-memory Postgres (no setup needed)                                                      |
| `npm run typecheck` / `npm run lint` / `npm run format` | TypeScript, ESLint, Prettier                                                                                |

---

<a id="built-with"></a>

## 🧩 Built with

[Next.js 16](https://nextjs.org) (App Router, React 19) · [TypeScript](https://www.typescriptlang.org) ·
[PostgreSQL](https://www.postgresql.org) with [Drizzle ORM](https://orm.drizzle.team) ·
[Better Auth](https://www.better-auth.com) · [Tailwind CSS](https://tailwindcss.com) ·
[Zod](https://zod.dev) · [Vitest](https://vitest.dev) · [PGlite](https://pglite.dev) for the local database

**Quality checks:** every pull request runs type checking, linting, the test suite, a production build,
secret scanning and a dependency audit ([CI workflow](.github/workflows/ci.yml)).

**Security:** prices, stock and payments are decided on the server; payments are confirmed only by
verified webhooks; keys are kept in environment variables or encrypted. See
[How it works → Security](docs/how-it-works.md#security) and [SECURITY.md](SECURITY.md).

---

<a id="contributing"></a>

## 🤝 Contributing

Issues and pull requests are welcome. Before opening a pull request, run:

```bash
npm run typecheck && npm run lint && npm test
```

Keep store-specific changes in `src/config/` and the admin, so updates merge cleanly.

---

<a id="licence"></a>

## 📜 Licence

[MIT](LICENSE): free to use, change and sell, including for commercial stores. Sample product photos are from [Unsplash](https://unsplash.com/license).
