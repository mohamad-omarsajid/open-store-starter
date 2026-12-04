# Kiosk documentation

Everything you need to run, edit and publish your store. Start at the top if you're new; jump to a
topic if you know what you're looking for.

<p align="center">
  <img src="images/admin-appearance.jpg" alt="The Appearance section of the admin, with cards for Brand, Theme, Home page sections, Opening animation, Announcement bar, Navigation and footer, and SEO and texts" width="820">
</p>

## Guides

| Guide                                                         | What it covers                                                                                |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| **[1. Getting started](getting-started.md)**                  | Install the store and run it on your own computer in about 10 minutes                         |
| **[2. Admin access](admin-access.md)**                        | Signing in to the admin, choosing your password, the authenticator code, a forgotten password |
| **[3. Google sign-in](google-sign-in.md)**                    | Let customers sign in with Google, on localhost and on a live site, step by step              |
| **[4. Editing the website](editing-the-website.md)**          | Brand, theme, home page sections and sizes, opening animation, menus, footer, SEO, pages      |
| **[5. Products and catalogue](catalog.md)**                   | Products, variants, photos, stock, categories, departments, ranges, CSV import and export     |
| **[6. Orders and customers](orders-and-customers.md)**        | Dashboard, reports, orders from start to finish, refunds, customers, coupons, reviews         |
| **[7. Shipping, tax and payments](shipping-tax-payments.md)** | Delivery zones and rates, tax, Stripe, PayPal, cash on delivery, your own payment methods     |
| **[8. Store settings](settings.md)**                          | Contact details, currencies, email templates, maintenance mode, database, activity log        |
| **[9. Going live](going-live.md)**                            | Database, hosting, environment variables, connecting services, the launch checklist           |
| **[10. How it works](how-it-works.md)**                       | What happens behind the scenes: drafts, saving, live updates, security                        |
| **[11. Problems and fixes](troubleshooting.md)**              | Common problems and how to solve them                                                         |

For developers: the server functions, routes and business rules are listed in
[BACKEND.md](../BACKEND.md).

## Words used in these guides

| Word                         | Meaning                                                                                                                                                                |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Shop** or **storefront**   | The public website your customers use                                                                                                                                  |
| **Admin**                    | The private control panel at `/admin` where you run the store                                                                                                          |
| **Localhost**                | The store running on your own computer, at `http://localhost:3000`. Only you can see it                                                                                |
| **Live site** or **hosting** | The store running on a server on the internet, at your own domain                                                                                                      |
| **Environment variables**    | Secret settings (database address, keys). On your computer they live in the file `.env.local`; on a host, in its settings page. Never shared, never uploaded to GitHub |
| **Draft**                    | Changes you've made in the admin but not saved yet. The shop doesn't show them until you press **Save**                                                                |
