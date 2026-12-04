# 9. Going live

Put the store on the internet at your own domain. You need three things: a **permanent database**, a
**host** that runs the app, and your **environment variables** on that host.

**On this page:** [Localhost vs live](#localhost-vs-live) · [1. A real database](#1-a-real-database) ·
[2. Choose a host](#2-choose-a-host) · [3. Environment variables](#3-environment-variables) · [4. First setup](#4-first-setup) ·
[5. Connect services](#5-connect-services) · [Scheduled job](#scheduled-job) · [Launch checklist](#launch-checklist) ·
[Updates and backups](#updates-and-backups)

---

## Localhost vs live

|                         | Localhost (your computer)                        | Live site (hosting)                                        |
| ----------------------- | ------------------------------------------------ | ---------------------------------------------------------- |
| Address                 | `http://localhost:3000`                          | `https://your-domain.com`                                  |
| Database                | Temporary (`npm run db:dev`)                     | Permanent Postgres (for example [Neon](https://neon.tech)) |
| Secret settings         | `.env.local` file                                | The host's **Environment variables** page                  |
| Admin starting password | `admin`                                          | `ADMIN_PASSWORD` (required, long and random)               |
| Google redirect URI     | `http://localhost:3000/api/auth/callback/google` | `https://your-domain.com/api/auth/callback/google`         |
| Uploaded images         | Saved on your computer                           | [Cloudinary](#cloudinary-images) (recommended)             |
| Emails                  | Written to the terminal                          | Sent with [Resend](#resend-email)                          |
| Payments                | Test keys                                        | Live keys and webhooks for your domain                     |

---

## 1. A real database

The temporary database is only for your computer. A live store needs PostgreSQL 15 or newer.

**[Neon](https://neon.tech)** has a free plan with no card needed:

1. Sign up and create a project.
2. Copy the **connection string**. It looks like
   `postgresql://user:password@ep-xxx.eu-west-2.aws.neon.tech/neondb?sslmode=require`.

Any other Postgres 15+ works too (Supabase, Railway, AWS RDS, your own server), as long as the
`pg_trgm` extension is allowed. It is on Neon.

> [!CAUTION]
> The connection string contains the database password. Keep it only in environment variables, never
> in the code, the admin, or a message.

---

## 2. Choose a host

The store is one Next.js app: pages, API and admin deploy together.

| Host                                                                     | Good for                  | Notes                                                                                                                                                             |
| ------------------------------------------------------------------------ | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **[Vercel](https://vercel.com)**                                         | The easiest start         | Connect GitHub and deploy. Use Cloudinary for images, because Vercel's disk isn't permanent. The free Hobby plan is for non-commercial use; a real shop needs Pro |
| **[Railway](https://railway.app)** / **[Render](https://render.com)**    | Simple, always-on servers | Build `npm run build`, start `npm start`                                                                                                                          |
| **Hostinger** (Business or Cloud, with Node.js), **cPanel** with Node.js | Shared hosting            | Use the Node.js app setup; set the environment variables there                                                                                                    |
| **A VPS** (DigitalOcean, Hetzner, Lightsail)                             | Full control              | Run behind Nginx or Caddy for `https`, with pm2 or systemd to keep it running                                                                                     |

**On Vercel**

1. Push your copy of the code to GitHub.
2. At [vercel.com/new](https://vercel.com/new), import the repository.
3. Add the [environment variables](#3-environment-variables) before the first deploy.
4. Deploy, then add your domain in **Settings → Domains**.

**On any Node.js server**

```bash
npm ci
npm run setup     # once, against the live DATABASE_URL (see step 4)
npm run build
npm start         # port 3000; set PORT to change it
```

---

## 3. Environment variables

Copy your `.env.local` values to the host's environment settings, then change the ones marked **live**.
Every variable is described in [`.env.example`](../.env.example).

**Required**

| Variable             | Live value                                                                 |
| -------------------- | -------------------------------------------------------------------------- |
| `DATABASE_URL`       | **live**: your Neon (or other Postgres) connection string                  |
| `DATABASE_POOL_MAX`  | `5`                                                                        |
| `APP_URL`            | **live**: `https://your-domain.com` (no slash at the end)                  |
| `BETTER_AUTH_URL`    | **live**: the same address                                                 |
| `BETTER_AUTH_SECRET` | **live**: a new random value, 32+ characters (`openssl rand -base64 32`)   |
| `ADMIN_EMAIL`        | Your email                                                                 |
| `ADMIN_PASSWORD`     | **live**: a long random starting password. You replace it on first sign-in |

**Strongly recommended**

| Variable                                                               | What it does                                                                                          |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `ENCRYPTION_KEY`                                                       | Encrypts payment keys and the 2FA secret (`openssl rand -base64 32`). Set it once and never change it |
| `CRON_SECRET`                                                          | Protects the [scheduled job](#scheduled-job) (`openssl rand -hex 32`)                                 |
| `ADMIN_PATH`                                                           | A secret admin address, for example `/manage-7k2x`                                                    |
| `RESEND_API_KEY`, `EMAIL_FROM`                                         | [Email](#resend-email)                                                                                |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | [Image storage](#cloudinary-images)                                                                   |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`               | [Bot check](#cloudflare-turnstile-bot-check)                                                          |

**Optional**

| Variable                                   | What it does                                                           |
| ------------------------------------------ | ---------------------------------------------------------------------- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | [Google sign-in](google-sign-in.md) for customers                      |
| `STRIPE_*`, `PAYPAL_*`                     | Payment keys (can be entered in Admin → Payments instead)              |
| `REQUIRE_EMAIL_VERIFICATION`               | `true`: customers confirm their email before signing in (needs Resend) |
| `ADMIN_SESSION_DAYS`                       | Days the admin stays signed in (default and maximum 400)               |
| `RATE_LIMIT_STORE`                         | `memory` for one server; `database` when several servers run the store |
| `TRUSTED_ORIGINS`                          | Extra addresses allowed to sign in, for example a staging site         |
| `CSP_IMG_HOSTS`, `CSP_CONNECT_HOSTS`       | Extra image or API hosts allowed by the security policy                |
| `STORE_COUNTRY`, `STORE_TIMEZONE`          | Defaults for setup and the dashboard                                   |
| `UPLOAD_DIR`                               | Where uploads go without Cloudinary (default `.data/uploads`)          |
| `BACKUP_DIR`, `BACKUP_KEEP`                | Where `npm run backup` writes, and how many to keep                    |

**Never on a live site:** `ALLOW_DEV_ADMIN_LOGIN`, `PGLITE_*`, `ROUTES_DB_URL`, `E2E_ALLOW`.

> [!NOTE]
> Only variables that start with `NEXT_PUBLIC_` ever reach the browser. Everything else stays on the server.

---

## 4. First setup

Run this **once**, with `DATABASE_URL` pointing at the live database (from your computer, or from the
host's console):

```bash
npm run setup
```

It creates the tables, the store's default settings, delivery zones, tax, the sample products and the
admin account. Use `npm run setup -- --no-sample` to start with no products. Running it again is safe.

**Moving your local data across** instead:

```bash
npm run backup                                    # with DATABASE_URL = the temporary database
npm run db:migrate                                # with DATABASE_URL = the live database
npm run backup -- --restore backups/<file>.json.gz
```

Then open `https://your-domain.com/admin`, sign in with `ADMIN_PASSWORD`, and choose your own password.

---

## 5. Connect services

Each service has a free plan.

### Google sign-in

See the full guide: [Google sign-in → On a live site](google-sign-in.md#part-c-on-a-live-site-hosting).

### Stripe and PayPal

Add the webhooks for your live domain and switch to live keys:
[Payments](shipping-tax-payments.md#payments).

### Resend (email)

1. At [resend.com](https://resend.com), add your domain and verify it (Resend shows the DNS records to add).
2. Create an API key.
3. Set `RESEND_API_KEY` and `EMAIL_FROM`, for example `"My Store <orders@myshop.com>"`. The address must
   be on the verified domain.

### Cloudinary (images)

1. At [cloudinary.com](https://cloudinary.com), open the **Dashboard**.
2. Copy the **Cloud name**, **API key** and **API secret** into the three `CLOUDINARY_*` variables.

Without Cloudinary, uploads are saved on the server's disk. That's fine on a VPS with a permanent disk,
but on Vercel and similar hosts they disappear at the next deploy.

### Cloudflare Turnstile (bot check)

At the Cloudflare dashboard → **Turnstile**, add your site and copy the two keys into
`NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`. It adds an invisible check to sign-up,
sign-in, password reset and checkout.

---

## Scheduled job

Unpaid online orders hold stock. A scheduled job cancels them after 60 minutes, so the stock goes back
on sale, and clears out old guest bags. Call it every 10 to 15 minutes:

```text
POST  https://your-domain.com/api/cron/expire-orders
Authorization: Bearer <CRON_SECRET>
```

- **Vercel**: add a [Vercel Cron Job](https://vercel.com/docs/cron-jobs) for `/api/cron/expire-orders`.
  Vercel sends `CRON_SECRET` automatically when the variable is set. (The Hobby plan only runs crons
  once a day.)
- **Anywhere else**: [cron-job.org](https://cron-job.org) (free), your host's cron settings, or a
  server cron line:

  ```bash
  */15 * * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://your-domain.com/api/cron/expire-orders
  ```

---

## Launch checklist

- [ ] Live database connected (**Settings → Database** says **Connected**)
- [ ] `APP_URL` and `BETTER_AUTH_URL` are your `https://` address
- [ ] Admin password chosen; authenticator code turned on (recommended)
- [ ] Store name, logo, colours and home page done ([Editing the website](editing-the-website.md))
- [ ] Products are **Active**; sample products removed or replaced
- [ ] Delivery zones cover every country you sell to; tax checked
- [ ] Payments **Connected**, with **live** keys and webhooks for your domain
- [ ] Email working: place a test order and check the email arrives
- [ ] Cloudinary connected, so uploads are permanent
- [ ] Scheduled job running
- [ ] Pages written: About us, Delivery & returns, Privacy policy, Terms
- [ ] Google sign-in published (if you use it)
- [ ] A full test order placed and refunded

---

## Updates and backups

**Updating the code:** after pulling a new version, update the database before (or as part of) deploying:

```bash
npm ci
npm run db:migrate
```

**Backups:**

```bash
npm run backup                              # writes to ./backups, keeps the newest 14
npm run backup -- --restore backups/<file>  # loads a backup
```

It uses `pg_dump` if installed, otherwise a compressed JSON export. Neon also keeps its own
point-in-time history; keep it switched on.

---

[← 8. Store settings](settings.md) · [Documentation home](README.md) · Next: [10. How it works →](how-it-works.md)
