# 8. Store settings

The **Settings** group of the admin sidebar: contact details, currencies, security, emails,
maintenance mode, the database and the activity log.

**On this page:** [General](#general) · [Password & security](#password--security) · [Email templates](#email-templates) ·
[Maintenance](#maintenance) · [Database](#database) · [Activity log](#activity-log)

---

## General

**Contact details**

| Field                | Notes                                      |
| -------------------- | ------------------------------------------ |
| **Support email**    | Customers' replies to order emails go here |
| **Contact phone**    | Up to 40 characters                        |
| **Business address** | Printed on invoices                        |
| **Country**          | Two-letter code, for example `GB`          |

The store name, tagline and logo are in [Appearance → Brand](editing-the-website.md#brand).

**Currencies**: prices are stored in your base currency (GBP to start). Shoppers can switch to the
other currencies in the header, at the exchange rates you set by hand, for example _USD per 1 GBP_. The
store starts with GBP, USD (1.27) and PKR (354). Untick a currency to remove it.

Press **Save contact details and currencies**.

---

## Password & security

- **Admin password**: change it here. Every other browser signed in to the admin is signed out.
- **Authenticator code (optional extra)**: a 6-digit code from an app, as well as the password.

Both are explained in [Admin access](admin-access.md#authenticator-code-2fa).

---

## Email templates

What customers see in the emails sent when their order changes.

- **Subject**: buttons insert **Order number**, **Order status**, **Customer name** and **Shop name**.
  The default is _"Your [shop name] order [order number]: [order status]"_. An example shows the result.
- **Footer**: added to the end of every order email.

Which emails are sent is described in [Orders and customers](orders-and-customers.md#emails-to-customers).
Password-reset and email-confirmation emails use a fixed wording.

> [!NOTE]
> Emails are sent through [Resend](going-live.md#resend-email). Until it's connected, emails are only
> written to the server log, which is handy while testing on your computer.

---

## Maintenance

Close the shop while you make big changes.

1. Write the **Message shown to shoppers** (up to 400 characters).
2. Press **Close the store** and confirm.

Every shop page then shows a maintenance page with your message (with the _503_ status that tells
Google to come back later). Nobody can browse or buy. **You**, signed in as the admin, can still browse
the shop and use the admin. **Preview the maintenance page** shows what shoppers see.

Press **Reopen the store** when you're done. Changes take up to about 10 seconds to apply.

---

## Database

Where the shop keeps its products, orders and settings.

- A status badge: **Connected**, **Not configured** or **Error**.
- How fast the database answers, its type and server, whether the setup is up to date, and how many
  products it holds. **Test connection** checks again.
- On your computer it says _"This is a temporary development database."_ The **Switch to a real
  database** steps explain how to move to a permanent one ([Going live](going-live.md#1-a-real-database)).

> [!IMPORTANT]
> The database address is never typed into the admin. It lives only in the environment variables.

---

## Activity log

Every change made in the admin: **who** did it, **when** and **from where**. It can't be edited or deleted.

- **Changes**: product edits, orders, refunds, payment methods, settings and more.
- **Sign-in attempts**: failed sign-ins, refused sign-ins and wrong authenticator codes. Check it now
  and then.
- Filter by **What happened**, **Search** (email, action or ID), and **From** / **To** dates.

---

[← 7. Shipping, tax and payments](shipping-tax-payments.md) · [Documentation home](README.md) · Next: [9. Going live →](going-live.md)
