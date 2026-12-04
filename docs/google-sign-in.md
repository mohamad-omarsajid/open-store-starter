# 3. Google sign-in

Let customers create an account and sign in with one click using their Google account. It's
**optional and free**. Without it, customers sign up with email and password, and the
**Continue with Google** button simply doesn't appear.

> [!NOTE]
> Google sign-in is for **customers**. The admin always opens with the admin password
> ([Admin access](admin-access.md)), never with Google.

**On this page:** [How it works](#how-it-works) · [Part A: Create the Google keys (once)](#part-a-create-the-google-keys-once) ·
[Part B: On localhost](#part-b-on-localhost-your-computer) · [Part C: On a live site](#part-c-on-a-live-site-hosting) ·
[Part D: Let everyone sign in](#part-d-let-everyone-sign-in-publish) · [Common errors](#common-errors)

---

## How it works

```text
Customer clicks "Continue with Google"
        │
        ▼
Google's sign-in screen (shows your store's name)
        │  customer picks an account
        ▼
Google sends them back to  <your store address>/api/auth/callback/google
        │
        ▼
Signed in to your shop (an account is created the first time)
```

Google only sends customers back to addresses you have approved in advance. That's why you list
your store's address in Google, once for **localhost** and once for your **live domain**. One set of
keys can serve both.

|                                 | Localhost (your computer)                        | Live site (hosting)                           |
| ------------------------------- | ------------------------------------------------ | --------------------------------------------- |
| Store address                   | `http://localhost:3000`                          | `https://myshop.com`                          |
| Redirect URI to add in Google   | `http://localhost:3000/api/auth/callback/google` | `https://myshop.com/api/auth/callback/google` |
| Where the keys go               | `.env.local`                                     | Your host's **Environment variables** page    |
| `APP_URL` and `BETTER_AUTH_URL` | `http://localhost:3000`                          | `https://myshop.com`                          |
| After adding keys               | Restart `npm run dev`                            | Redeploy or restart the app                   |

---

## Part A: Create the Google keys (once)

You need a Google account. This takes about 10 minutes.

### Step 1: Create a project

1. Go to **[console.cloud.google.com](https://console.cloud.google.com)** and sign in.
2. Click the project picker at the top → **New project**. Name it after your store → **Create**.
3. Make sure the new project is selected in the picker.

### Step 2: Describe your app (the consent screen)

1. In the search bar, type **Google Auth Platform** and open it (older screens call this
   **APIs & Services → OAuth consent screen**).
2. Click **Get started** and fill in:
   - **App name**: your store's name. Customers see it on Google's screen.
   - **User support email**: your email.
   - **Audience**: **External**.
   - **Contact information**: your email.
3. Agree to the policy and click **Create**.
4. Recommended, under **Branding**: your logo, your website address, and links to your privacy policy
   and terms. You can write those pages in the admin under **Pages** ([how](editing-the-website.md#pages)).

### Step 3: Create the client (the keys)

1. In Google Auth Platform, open **Clients** → **Create client**.
2. **Application type**: **Web application**. **Name**: anything, for example "Store website".
3. Under **Authorised redirect URIs**, click **Add URI** and add the address from the table above:
   the localhost one, the live one, or both. You can add the live one later.
4. Click **Create**. Copy the **Client ID** and the **Client secret** now (or download the JSON). The
   secret is shown in full only once.

> [!IMPORTANT]
> The redirect URI must match **exactly**: `http` on localhost, `https` on the live site, the same
> domain (with or without `www`, as your store uses it), and **no slash at the end**.

---

## Part B: On localhost (your computer)

1. Open `.env.local` and fill in:

   ```bash
   APP_URL=http://localhost:3000
   BETTER_AUTH_URL=http://localhost:3000
   GOOGLE_CLIENT_ID=1234567890-abc123.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=GOCSPX-your-secret
   ```

2. In Google, make sure `http://localhost:3000/api/auth/callback/google` is in **Authorised redirect URIs**.
3. Restart the store: **Ctrl + C** in the `npm run dev` terminal, then `npm run dev` again.
4. Open **http://localhost:3000/signin**. You should see **Continue with Google**. Click it, pick
   your account, and you're back in the shop, signed in.

> [!TIP]
> Using a different port (for example 3001)? Use that port everywhere: in `APP_URL`, in
> `BETTER_AUTH_URL` and in the Google redirect URI.

While the Google app is in **Testing** (Part D), only the Google accounts listed as test users can sign
in. Add your own account there first.

---

## Part C: On a live site (hosting)

1. In Google → **Clients** → your client, add the live redirect URI:
   `https://YOUR-DOMAIN/api/auth/callback/google` (for example `https://myshop.com/api/auth/callback/google`).
   Keep the localhost one if you still develop locally; both can be listed.
2. In Google → **Branding → Authorised domains**, add your domain (for example `myshop.com`).
3. In your host's **Environment variables** settings, add:

   | Name                   | Value                                                         |
   | ---------------------- | ------------------------------------------------------------- |
   | `GOOGLE_CLIENT_ID`     | The client ID                                                 |
   | `GOOGLE_CLIENT_SECRET` | The client secret                                             |
   | `APP_URL`              | `https://myshop.com` (your live address, no slash at the end) |
   | `BETTER_AUTH_URL`      | The same address                                              |

   Where to find that page:
   - **Vercel**: Project → **Settings → Environment Variables**
   - **Railway**: your service → **Variables**
   - **Render**: your service → **Environment**
   - **Hostinger** (Node.js app) or **cPanel** (Setup Node.js App): the app's **Environment variables** section
   - **A VPS**: the `.env.local` file next to the app, or your process manager's settings (pm2, systemd)

4. **Redeploy** (or restart) so the store reads the new values.
5. Open `https://myshop.com/signin` and test **Continue with Google**.

> [!NOTE]
> The same keys work for localhost and the live site, as long as both redirect URIs are listed in
> Google. If you prefer to keep them apart, create a second client in the same project for the live
> site.

---

## Part D: Let everyone sign in (publish)

A new Google app starts in **Testing**: only the people you list can sign in.

- **To test:** Google Auth Platform → **Audience → Test users → Add users** (up to 100).
- **To open it to all customers:** on the same **Audience** page, click **Publish app**. The store only
  asks Google for name, email and profile picture, so Google normally doesn't need to review it.

---

## Common errors

| What you see                                                                            | What to do                                                                                                                                                                 |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No **Continue with Google** button                                                      | The keys are missing, or the store wasn't restarted (or redeployed) after adding them. Both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` must be set                      |
| _"Google sign-in isn't set up on this store yet"_                                       | Same as above: check both keys, then restart                                                                                                                               |
| `Error 400: redirect_uri_mismatch`                                                      | The redirect URI in Google doesn't match the store's address. Check `http` vs `https`, `www`, the port, and no slash at the end. Check `APP_URL` and `BETTER_AUTH_URL` too |
| _"Access blocked: app has not completed verification"_, or only some people can sign in | The app is in **Testing**. Add them as test users, or **Publish app**                                                                                                      |
| Works on localhost but not on the live site                                             | Add the live redirect URI in Google, and set `APP_URL` / `BETTER_AUTH_URL` to the live `https://` address on the host                                                      |
| Signing in with the admin's email doesn't open the admin                                | That's on purpose. The admin opens only with the admin password                                                                                                            |

---

[← 2. Admin access](admin-access.md) · [Documentation home](README.md) · Next: [4. Editing the website →](editing-the-website.md)
