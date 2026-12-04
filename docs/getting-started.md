# 1. Getting started

Run the complete store (shop, accounts, checkout and admin) on your own computer. It takes about
10 minutes and needs no accounts or keys.

**On this page:** [What you need](#what-you-need) · [Install](#install) · [Run the store](#run-the-store) ·
[Open the admin](#open-the-admin) · [Running without a database](#running-without-a-database) · [Next steps](#next-steps)

---

## What you need

- **[Node.js](https://nodejs.org) 20.9 or newer** (it includes npm). Check with `node -v`.
- **[Git](https://git-scm.com)**, to download the code.
- A code editor such as [VS Code](https://code.visualstudio.com), to open the settings file.

You don't need to install a database. The project includes a temporary one for your computer.

---

## Install

Open a terminal and run:

```bash
git clone https://github.com/mohamad-omarsajid/open-store-starter.git store
cd store
npm ci
```

Then create your settings file from the example:

```bash
cp .env.example .env.local            # macOS / Linux
Copy-Item .env.example .env.local     # Windows PowerShell
```

Open `.env.local` in your editor and fill in two values:

| Setting              | What to put                                                                                             |
| -------------------- | ------------------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_SECRET` | 32 or more random characters. Generate one with `openssl rand -base64 32`, or type any long random text |
| `ADMIN_EMAIL`        | Your email address. This becomes the admin account                                                      |

Everything else can stay as it is for now. `DATABASE_URL` already points at the temporary database.

> [!IMPORTANT]
> `.env.local` holds your secrets. It is excluded from Git, so it never reaches GitHub. Don't email it
> or paste it anywhere.

---

## Run the store

The store needs **two terminals**, both opened in the `store` folder. Leave both running.

**Terminal 1: the database**

```bash
npm run db:dev
```

The first time, this creates the tables and loads a sample store (products, photos, delivery zones,
tax, two coupons). Your data is kept in the `.data/pglite` folder between runs.

**Terminal 2: the website**

```bash
npm run dev
```

Now open **http://localhost:3000**. Everything works: browsing, search, filters, the bag, accounts,
the wishlist and checkout (cash on delivery is switched on).

<p align="center">
  <img src="images/shop-home.jpg" alt="The shop's home page with the hero slider and the New in section" width="820">
</p>

> [!TIP]
> Changed something in `.env.local`? Stop `npm run dev` with **Ctrl + C** and start it again. The file is
> only read when the store starts.

To stop the store, press **Ctrl + C** in both terminals.

---

## Open the admin

1. Go to **http://localhost:3000/admin**.
2. Enter the starting password **`admin`**. It only works on your own computer, with the temporary database.
3. Choose your own password (at least 8 characters). Nothing else opens until you do.

That browser stays signed in until you press **Sign out**. The full story, including the
authenticator code and a forgotten password, is in [Admin access](admin-access.md).

<p align="center">
  <img src="images/admin-dashboard.jpg" alt="The admin dashboard with revenue, orders, average order value, conversion rate, a sales chart and a Needs attention list" width="820">
</p>

---

## Running without a database

If you remove `DATABASE_URL` from `.env.local`, the store runs on built-in sample data:

- **The shop** can be browsed and searched. Sign-in and checkout are switched off.
- **The admin** opens without a password in **preview mode**. A banner says _"Preview — database not
  connected"_. You can click through every page and try every editor, but nothing is saved.

This is handy for a quick look, or for a public demo of the admin.

---

## Next steps

1. [Choose your admin password](admin-access.md) if you haven't yet.
2. [Make the store yours](editing-the-website.md): name, logo, colours, home page.
3. [Add your products](catalog.md).
4. Set up [shipping, tax and payments](shipping-tax-payments.md).
5. Optional: [Google sign-in](google-sign-in.md) for customers.
6. When you're ready: [go live](going-live.md).

---

[Documentation home](README.md) · Next: [2. Admin access →](admin-access.md)
