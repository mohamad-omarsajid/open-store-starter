# Running your store: the A to Z guide

This guide is for the person who runs the shop day to day. It covers getting the store running,
signing in to the admin, setting up Google sign-in, and every section of the admin.
For developer details (scripts, project structure, tests) see [README.md](README.md).

## Contents

1. [The two halves of the site](#1-the-two-halves-of-the-site)
2. [Start the store on your computer](#2-start-the-store-on-your-computer)
3. [Sign in to the admin](#3-sign-in-to-the-admin)
4. [Set up "Sign in with Google" (step by step)](#4-set-up-sign-in-with-google-step-by-step)
5. [First-day checklist](#5-first-day-checklist)
6. [The admin, section by section](#6-the-admin-section-by-section)
7. [Everyday jobs](#7-everyday-jobs)
8. [Put the store online](#8-put-the-store-online)
9. [Keep it safe](#9-keep-it-safe)
10. [Problems and fixes](#10-problems-and-fixes)

---

## 1. The two halves of the site

| | Address | Who uses it |
| --- | --- | --- |
| **The shop** | `http://localhost:3000` on your computer, your domain when live | Customers: browse, sign in, buy |
| **The admin** | `/admin` (or your secret `ADMIN_PATH`) | Only you: products, orders, design, settings |

Almost everything in the shop can be changed from the admin: texts, photos, colours, menus, the footer,
the opening animation, payments, shipping and more. You don't need to edit code to run the store.

Settings that are secret (database, keys, the starting admin password) live in a file called
**`.env.local`** on your computer, or in your host's **Environment variables** page when the site is live.
Never share that file and never upload it to GitHub (it is already excluded).

---

## 2. Start the store on your computer

You need [Node.js 20 or newer](https://nodejs.org) installed.

**First time only** (in the store folder, in a terminal):

```powershell
npm ci
Copy-Item .env.example .env.local
```

Open `.env.local` and set at least:

- `BETTER_AUTH_SECRET`: 32 or more random characters (any long random text).
- `ADMIN_EMAIL`: your email address. This is the admin account's email.

**Every time** you want to run the store, open two terminals in the store folder:

Terminal 1 (the temporary database; leave it running):
```powershell
npm run db:dev
```

Terminal 2 (the website; leave it running):
```powershell
npm run dev
```

Open http://localhost:3000 for the shop and http://localhost:3000/admin for the admin.

> If you change `.env.local`, stop `npm run dev` (Ctrl + C) and start it again. Changes to that file only
> apply after a restart.

---

## 3. Sign in to the admin

The admin is opened with **one password**.

**The very first time**
1. Open `/admin`.
2. Enter the starting password:
   - on your own computer: `admin`
   - on a live site: whatever you put in `ADMIN_PASSWORD` in your host's settings
     (`admin` never works on a live site)
3. You're asked straight away to choose your own password (at least 8 characters). Nothing else opens
   until you do.

**After that**
- That browser stays signed in (up to 400 days, `ADMIN_SESSION_DAYS`) until you press **Sign out**.
- Another browser or computer needs the password once.
- **Change password**: in the admin sidebar, or **Settings → Password & security**. Changing it signs out
  every other browser.
- **Sign out**: at the bottom of the admin sidebar (in the ☰ menu on a phone).

**Forgot the password?** In the store folder (with the database running), run:

```powershell
npm run admin:reset-password
```

This removes your password and signs the admin out everywhere. Then sign in with the starting password
again (`admin` locally, `ADMIN_PASSWORD` live) and choose a new one. On a live site, run it from your
host's console, or from your computer with `DATABASE_URL` pointing at the live database.

**Optional extra lock:** in **Settings → Password & security** you can also require a 6-digit code from an
authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…). Keep the backup codes
somewhere safe.

> Signing in to the *shop* with the admin's email (Google or email and password) does not open the admin.
> Only the admin password does.

---

## 4. Set up "Sign in with Google" (step by step)

Google sign-in lets **customers** create an account and sign in with one click. Without it, customers can
still sign up with email and password, and the Google button is simply hidden. Google sign-in is free.

You'll need a Google account. It takes about 10 minutes.

### Step 1: Create a project
1. Go to https://console.cloud.google.com and sign in.
2. At the top, click the project picker → **New project**. Name it after your store → **Create**.
3. Make sure the new project is selected in the picker.

### Step 2: Fill in the sign-in screen details ("Google Auth Platform")
1. In the search bar type **Google Auth Platform** and open it (older screens call this
   **APIs & Services → OAuth consent screen**).
2. Click **Get started** and fill in:
   - **App name**: your store's name (customers see it on Google's sign-in screen)
   - **User support email**: your email
   - **Audience**: **External**
   - **Contact information**: your email
3. Agree to the policy and click **Create**.
4. Optional but recommended, under **Branding**: add your logo, your website address, and links to your
   privacy policy and terms pages (you can create these in the admin under **Pages**). Under
   **Authorised domains** add your live domain (for example `myshop.com`) once you have one.

### Step 3: Create the keys ("OAuth client")
1. In Google Auth Platform open **Clients** → **Create client**.
2. **Application type**: **Web application**. Name: anything, for example "Store website".
3. Under **Authorised redirect URIs** click **Add URI** and add:
   - for your computer: `http://localhost:3000/api/auth/callback/google`
   - for the live site: `https://YOUR-DOMAIN/api/auth/callback/google`
     (replace `YOUR-DOMAIN`, for example `https://myshop.com/api/auth/callback/google`)

   You can add the live one later, when you have a domain. Both can be in the list at the same time.
   The address must match exactly: `https` on the live site, no slash at the end.
4. Click **Create**. Google shows a **Client ID** and a **Client secret**. Copy both now
   (or download the JSON). The secret is only shown in full once.

### Step 4: Put the keys in the store
On your computer, open `.env.local` and fill in:

```bash
GOOGLE_CLIENT_ID=the-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=the-client-secret
```

On a live site, add the same two names and values in your host's **Environment variables** settings
(Vercel: Project → Settings → Environment Variables; Hostinger and others have a similar page).
Also make sure `APP_URL` and `BETTER_AUTH_URL` are your live address, for example `https://myshop.com`.

Restart the store (`npm run dev` on your computer, or redeploy on the host).

### Step 5: Test it
Open `/signin`. You should see **Continue with Google**. Click it, pick your Google account, and you land
back in the shop, signed in.

### Step 6: Let everyone use it (publish)
While the app is in **Testing**, only the Google accounts you list can sign in:
- **Google Auth Platform → Audience → Test users → Add users** to add people for testing (up to 100).
- When you're ready for real customers, on the same **Audience** page click **Publish app**. Because the
  store only asks for name, email and profile picture, Google normally doesn't need a review for this.

### Google sign-in: common errors

| What you see | Fix |
| --- | --- |
| "Google sign-in isn't set up on this store yet" | The keys are missing, or the store wasn't restarted after adding them |
| `Error 400: redirect_uri_mismatch` | The redirect address in Google doesn't exactly match. Check `http` vs `https`, the domain, and no slash at the end |
| "Access blocked: app has not completed verification" / only some people can sign in | The app is still in **Testing**: add them as test users, or **Publish app** |
| Works on your computer, not on the live site | Add the live redirect URI in Google, and set `APP_URL` / `BETTER_AUTH_URL` to the live `https://` address |

---

## 5. First-day checklist

Work through these once, in this order:

1. **Choose your admin password** (section 3).
2. **Settings → General**: store contact email, phone, address and currencies.
3. **Appearance → Brand**: store name, tagline, logo, browser tab icon, and whether the header shows the
   name, the logo, or both.
4. **Appearance → Theme**: colours, fonts, corner style.
5. **Appearance → Opening animation**: pick a style or **No animation**.
6. **Catalog**: create Departments, Categories and Ranges, then add Products (or edit the sample ones).
   Sample products can be deleted.
7. **Shipping** and **Tax**: where you deliver, prices, and tax rates.
8. **Payments**: switch on the methods you want (section 6).
9. **Pages**: About us, Delivery and returns, Privacy policy, Terms.
10. **Appearance → Navigation & footer**: menu links, footer columns, social links.
11. **Appearance → SEO & texts**: how the shop looks in Google and when shared.
12. Place a test order yourself (cash on delivery is the easiest), then check it in **Orders**.

---

## 6. The admin, section by section

### Overview
- **Dashboard**: today's sales, latest orders, best sellers, and **Needs attention** (low stock, orders
  waiting, setup still to do).
- **Reports**: sales over time, top products and categories, revenue by payment method, repeat vs new
  customers, coupon impact, abandoned carts.

### Sales
- **Orders**: every order. Open one to see the items, the customer, payment and a timeline.
  Move it along: **Placed → Confirmed → Packed → Shipped → Delivered**, or **Cancelled**.
  Refunds (full or partial) are done from the order. The customer gets an email when the status changes
  (if email is set up). Cancelling an order puts its stock back.
- **Customers**: who has bought, their orders and contact details.

### Catalog
- **Products**: start as **Draft**, check everything, then set to **Active** to show it in the shop.
  **Archived** hides it without deleting. Add photos, price, sale price, sizes/colours (variants), stock,
  and which department, category and range it belongs to.
- **Inventory**: stock levels for everything in one list. Use it after a delivery or a stock count.
- **Departments**: the main way the shop is split (for example Men, Women, Kids). Shown as big photo tiles
  on the home page and as filters.
- **Categories**: what kind of item it is (for example T-shirts, Shoes). Shoppers filter by these; the home
  page shows a tile for each, in the order you set.
- **Ranges**: groups such as New in, Essentials or Limited edition. Filters only, no photo.

### Marketing
- **Coupons**: discount codes: a percentage off, a fixed amount off, or free shipping. Set limits and an
  end date if you want.
- **Reviews**: approve, hide or reply. Customers' words can't be edited.

### Online store
- **Appearance**
  - **Brand**: name, tagline, logo, tab icon, and what the header shows (name, logo, or both).
  - **Theme**: colours, fonts and corner style, with a live preview.
  - **Edit sections**: every section of the home page, top to bottom (banner slides, tiles, product rows,
    newsletter…). Open one with **Edit** to change its title, photos and texts, or hide it without deleting it.
  - **Opening animation**: the short animation when the shop first opens. Choose what it shows (name,
    logo, or both), the style, colours and length, or **No animation**. The previews are the real thing.
  - **Announcement bar**: the thin bar of rotating messages above the header.
  - **Navigation & footer**: header and menu links, footer columns, contact details, social links.
  - **SEO & texts**: page titles and descriptions for Google, the image shown when the shop is shared, and
    short texts used around the shop.
- **Shipping**: delivery zones (countries), prices (flat or by weight), free-delivery thresholds.
- **Tax**: tax rates per country, and whether prices include tax.
- **Pages**: simple text pages such as About us. Each lives at `/pages/its-address`. Switch on
  **Published** when it's ready, then link it from **Navigation & footer**.
- **Payments**: each method shows **Connected** or **Not connected**.
  - **Stripe** (cards, international) and **PayPal**: paste the keys from their dashboards here, switch on.
    See "Connecting services" in [README.md](README.md#connecting-services) for the webhook steps.
  - **JazzCash** (Pakistan, PKR): merchant ID, password and integrity salt from the JazzCash merchant
    portal. Use **sandbox** while testing.
  - **Cash on delivery**: on by default; set the countries and the maximum order value.
  - **Manual methods** (bank transfer, EasyPaisa or wallet transfer…): add a name and the instructions the
    customer sees at checkout. You mark these orders paid yourself once the money arrives.

### Settings
- **General**: contact details and currencies.
- **Password & security**: change the admin password (top of the page) and the optional authenticator code.
- **Email templates**: the emails customers get when their order changes.
- **Maintenance**: close the shop temporarily with a message for shoppers. You can still use the admin.
- **Database**: which database the store is on, and its health.
- **Activity log**: every change made in the admin (who, when and from where), plus failed sign-ins.
  It can't be edited.

---

## 7. Everyday jobs

| Job | Where |
| --- | --- |
| A new order came in | **Orders** → open it → **Confirmed** → **Packed** → **Shipped** (add tracking) → **Delivered** |
| Customer wants a refund | **Orders** → the order → **Refund** (card/PayPal refunds go back automatically) |
| Bank transfer arrived | **Orders** → the order → mark as paid |
| New stock arrived | **Inventory** (or the product's page) → update the quantity |
| Run a sale | **Products** → set a sale price, or **Coupons** → new code; announce it in the **Announcement bar** |
| Change the home page banner | **Appearance → Edit sections** → the banner section → **Edit** |
| Add a menu link | **Appearance → Navigation & footer** |
| Close the shop for a day | **Settings → Maintenance** |
| See what changed and who did it | **Settings → Activity log** |
| Make a backup | `npm run backup` in the store folder (see README) |

---

## 8. Put the store online

The short version (full details in [README.md → Deploy](README.md#deploy)):

1. **A real database**: create a free Postgres database at [Neon](https://neon.tech) and copy its
   connection string. The temporary database (`npm run db:dev`) is for your computer only.
2. **A host**: Vercel, Hostinger (Business/Cloud with Node.js), Railway or a VPS.
3. **Environment variables** on the host (copy from `.env.local`, then change these):
   - `DATABASE_URL`: the Neon connection string
   - `APP_URL` and `BETTER_AUTH_URL`: your live address, `https://…`
   - `BETTER_AUTH_SECRET`: a new long random value
   - `ADMIN_EMAIL`, and `ADMIN_PASSWORD`: a long random starting password (required on a live site)
   - `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (section 4), `CRON_SECRET`, and email/image keys if used
4. Run `npm run setup` once against the live database (creates tables, defaults and the admin account).
5. Add the live Google redirect URI (section 4, step 3) and the Stripe/PayPal webhooks for your domain.
6. Open `https://your-domain/admin`, sign in with `ADMIN_PASSWORD`, and choose your own password.

**Updating the code later**: after pulling a new version, run `npm run db:migrate` on the live database
before (or as part of) deploying.

---

## 9. Keep it safe

- Never upload `.env.local` or share keys, passwords or the database address. They belong only in
  `.env.local` and your host's environment settings.
- Use a long admin password on the live site, and consider turning on the authenticator code.
- Optional: set `ADMIN_PATH` to a secret address (for example `/manage-7k2x`); `/admin` then shows
  "not found". The password is still the real protection.
- Check **Settings → Activity log** for failed sign-ins now and then.
- Make regular backups (`npm run backup`), and keep Neon's own backups switched on.

---

## 10. Problems and fixes

| Problem | Fix |
| --- | --- |
| The shop won't load locally | Both terminals must be running: `npm run db:dev` and `npm run dev` |
| A change in `.env.local` did nothing | Restart `npm run dev` |
| "That password isn't right" in the admin | Check Caps Lock. Forgotten: `npm run admin:reset-password` |
| `admin` doesn't work on the live site | That's on purpose. Use `ADMIN_PASSWORD` from your host's settings |
| "No admin password is set yet" on the live site | Add `ADMIN_PASSWORD` in the host's environment settings and redeploy |
| Google button missing or not working | See [Google sign-in: common errors](#google-sign-in-common-errors) |
| Customers don't get emails | Set up Resend (`RESEND_API_KEY`, `EMAIL_FROM`; see README) |
| Uploaded images disappear on the live site | Use Cloudinary (the host's disk isn't permanent on Vercel) |
| Unpaid online orders never cancel | Set up the scheduled job with `CRON_SECRET` (README → Deploy) |
