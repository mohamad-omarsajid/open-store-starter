# 11. Problems and fixes

Find your problem in the tables below. If it isn't here, check the terminal running `npm run dev` (or
your host's logs) for an error message, and **Settings → Database** in the admin.

**On this page:** [Running the store](#running-the-store) · [Admin](#admin) · [Google sign-in](#google-sign-in) ·
[Editing](#editing) · [Orders and payments](#orders-and-payments) · [Live site](#live-site)

---

## Running the store

| Problem                                                       | Fix                                                                                                                      |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| The shop won't load on localhost                              | Both terminals must be running: `npm run db:dev` and `npm run dev`                                                       |
| `npm ci` fails                                                | Check your Node.js version with `node -v`: it must be 20.9 or newer                                                      |
| A change in `.env.local` did nothing                          | Stop `npm run dev` with **Ctrl + C** and start it again                                                                  |
| _"Sign-in isn't connected yet: this preview has no database"_ | `DATABASE_URL` is empty. Set it in `.env.local` and start `npm run db:dev`                                               |
| Port 3000 is already in use                                   | Close the other program, or run `npm run dev -- -p 3001` (then use port 3001 in `APP_URL`, `BETTER_AUTH_URL` and Google) |
| The admin shows _"Preview — database not connected"_          | Same as above: no database is connected, so nothing is saved                                                             |

---

## Admin

| Problem                                                    | Fix                                                                                                                |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| _"That password isn't right"_                              | Check Caps Lock. Forgotten it? Run `npm run admin:reset-password` ([details](admin-access.md#forgot-the-password)) |
| `admin` doesn't work on the live site                      | That's on purpose. Use the `ADMIN_PASSWORD` from your host's settings                                              |
| _"No admin password is set yet"_                           | Add `ADMIN_PASSWORD` in the host's environment settings, then restart or redeploy                                  |
| _"Too many tries. Wait a minute and try again."_           | Wait a minute. Sign-in is limited to 5 tries a minute                                                              |
| Signed in to the shop with the admin's email, but no admin | That's on purpose. Only the admin password opens the admin                                                         |
| `/admin` shows "not found"                                 | `ADMIN_PATH` is set: use that address instead                                                                      |
| Lost the authenticator phone                               | Use one of your backup codes, then set the app up again                                                            |

---

## Google sign-in

See [Google sign-in → Common errors](google-sign-in.md#common-errors).

---

## Editing

| Problem                         | Fix                                                                                                            |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Save** does nothing           | Look at the bar: _"N things need fixing before saving"_. Click each page link and fix the fields marked in red |
| _"Saving needs the database"_   | The admin is in preview mode. Connect a database                                                               |
| My changes aren't on the shop   | Make sure you pressed **Save** and the bar says _"Saved."_ Open shop tabs refresh within a few seconds         |
| A photo won't upload            | Use JPG, PNG, WebP or AVIF under 8 MB. SVG and GIF aren't accepted                                             |
| A home page section disappeared | Check its **Show** box in Appearance → Home page sections                                                      |
| I can't delete a category       | Products still use it. Move them to another category first                                                     |
| A page says "page not found"    | Switch **Published** on in Online store → Pages                                                                |

---

## Orders and payments

| Problem                                             | Fix                                                                                                                                      |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Customers can't check out                           | Check that a delivery zone covers their country, the zone has an active rate, and at least one payment method is **Connected** or **On** |
| Stripe or PayPal shows **Not connected**            | The card lists what's still needed. Add the missing key and save                                                                         |
| A card payment went through but the order is unpaid | The webhook isn't reaching the store. Check the webhook URL and signing secret in Stripe or PayPal, and that the site uses `https`       |
| Unpaid online orders never cancel                   | Set up the [scheduled job](going-live.md#scheduled-job) with `CRON_SECRET`                                                               |
| Customers don't get emails                          | Connect [Resend](going-live.md#resend-email) (`RESEND_API_KEY`, `EMAIL_FROM` on a verified domain)                                       |

---

## Live site

| Problem                                          | Fix                                                                                             |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Uploaded images disappear after a deploy         | Connect [Cloudinary](going-live.md#cloudinary-images): the host's disk isn't permanent          |
| Sign-in fails or loops on the live site          | `APP_URL` and `BETTER_AUTH_URL` must be your exact `https://` address, with no slash at the end |
| _"The store database isn't set up yet"_          | Set `DATABASE_URL` on the host, run `npm run setup` once, and redeploy                          |
| Pages are slow on the first visit after a deploy | Normal: pages are prepared on first use, then served from cache                                 |
| Images from another website don't show           | Add its host to `CSP_IMG_HOSTS`                                                                 |

---

[← 10. How it works](how-it-works.md) · [Documentation home](README.md)
