# 2. Admin access

The admin is the private control panel where you run the store. It is opened with **one admin
password**, for the account in `ADMIN_EMAIL`. Customers never see it.

**On this page:** [Signing in the first time](#signing-in-the-first-time) · [Staying signed in](#staying-signed-in) ·
[Changing the password](#changing-the-password) · [Forgot the password](#forgot-the-password) ·
[Authenticator code (2FA)](#authenticator-code-2fa) · [A secret admin address](#a-secret-admin-address) ·
[Local one-click sign-in](#local-one-click-sign-in) · [Good to know](#good-to-know)

---

## Signing in the first time

Open `/admin` on your store, for example `http://localhost:3000/admin` or `https://myshop.com/admin`,
and enter the **starting password**:

| Where the store runs                                 | Starting password                                                                                         |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **On your computer** (localhost, temporary database) | `admin`. The sign-in screen reminds you: _"First time on this computer? The starting password is admin."_ |
| **On a live site** (hosting)                         | The value of `ADMIN_PASSWORD` in your host's environment settings. Make it long and random                |

Straight after, the **Choose your password** screen opens. Pick your own password (at least 8
characters; a short sentence is easy to remember) and press **Save and open the admin**. Nothing else
in the admin opens until you do.

> [!IMPORTANT]
> On a live site, `admin` **never** works. If `ADMIN_PASSWORD` isn't set there, the sign-in screen says
> _"No admin password is set yet. Add ADMIN_PASSWORD to the server's environment settings, restart, and
> sign in with it."_

After 5 wrong tries in a minute the screen asks you to wait a minute.

---

## Staying signed in

- The browser stays signed in for up to **400 days** (set with `ADMIN_SESSION_DAYS`), until you press
  **Sign out** at the bottom of the admin sidebar (in the ☰ menu on a phone).
- Another browser or computer needs the password once.

---

## Changing the password

Go to **Settings → Password & security** (or **Change password** in the sidebar). Enter the current
password and the new one twice, then press **Change password**.

Every other browser signed in to the admin is signed out. The browser you're using stays signed in.

---

## Forgot the password

Run this in the `store` folder, where `DATABASE_URL` points at your store's database:

```bash
npm run admin:reset-password
```

It removes your chosen password and signs the admin out everywhere. Then sign in with the starting
password again (`admin` locally, `ADMIN_PASSWORD` on a live site) and choose a new one.

On a live site, run it from your host's console, or from your computer with `DATABASE_URL` temporarily
set to the live database.

---

## Authenticator code (2FA)

An optional second lock: as well as the password, the admin asks for a 6-digit code from an
authenticator app (Google Authenticator, Microsoft Authenticator, 1Password and others).

**Turn it on:** **Settings → Password & security → Authenticator code → Start setup**.

1. On your phone, tap **Open in authenticator app**, or type the setup key shown into the app.
2. Enter the 6-digit code the app shows and press **Turn on two-factor**.
3. You get **8 backup codes**. Each works once, if you lose your phone. They are shown only once:
   save them somewhere safe, then press **I've saved them, open the admin**.

**While it's on:** risky actions ask for a fresh code if you haven't entered one in the last 10
minutes (the _"Confirm it's you"_ box). These include refunds, marking an order paid, blocking a
customer, bulk edits, CSV import, archiving products, coupons, and payment keys and settings.

**Turn it off:** **Turn off…**, enter a current code, and confirm.

---

## A secret admin address

Bots try `/admin` on every website. To hide yours, set a secret path in the environment:

```bash
ADMIN_PATH=/manage-7k2x
```

The admin then lives at `/manage-7k2x`, and `/admin` shows "not found". The password is still the real
protection; this only keeps the sign-in screen out of sight.

---

## Local one-click sign-in

For development only, `ALLOW_DEV_ADMIN_LOGIN=1` in `.env.local` adds a **Sign in as admin (local
development only)** button to `/signin`. It works only when all of these are true:

- the store runs in development mode (`npm run dev`)
- the database is on your own computer
- you open the store from your own computer

It stops working once you've chosen your own password. Leave it empty on every live site.

---

## Good to know

- **Shop sign-in doesn't open the admin.** Signing in to the shop with the admin's email (Google or the
  email form) does not give admin access. Only the admin password does. The admin's email also can't sign in to the
  shop with an email and password.
- **Only one admin.** The account in `ADMIN_EMAIL` is the admin. Running `npm run setup` makes sure no
  other account has admin rights.
- **Every change is recorded.** **Settings → Activity log** lists every change made in the admin, plus
  failed sign-ins. See [Store settings](settings.md#activity-log).

---

[← 1. Getting started](getting-started.md) · [Documentation home](README.md) · Next: [3. Google sign-in →](google-sign-in.md)
