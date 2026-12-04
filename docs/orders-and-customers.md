# 6. Orders and customers

Follow the business from the dashboard, handle each order from start to finish, and look after
customers, coupons and reviews.

**On this page:** [Dashboard](#dashboard) · [Reports](#reports) · [Orders](#orders) · [Order statuses](#order-statuses) ·
[Shipping an order](#shipping-an-order) · [Payments and refunds](#payments-and-refunds) · [Emails to customers](#emails-to-customers) ·
[Customers](#customers) · [Coupons](#coupons) · [Reviews](#reviews)

---

## Dashboard

The first page of the admin. Choose **Today** or **This week**.

<p align="center">
  <img src="images/admin-dashboard.jpg" alt="The dashboard with revenue, orders, average order value and conversion rate tiles, a 14-day sales chart and a Needs attention list" width="820">
</p>

- **Revenue**, **Orders**, **Average order value** and **Conversion rate**, each compared with the same
  point yesterday (or last week), with a sentence explaining the change.
- **Sales, last 14 days**: a chart with the best day and the daily average.
- **Best sellers, last 7 days** and **Latest orders**.
- **Needs attention** lists what to do next, each with a link:

  | Alert                             | Meaning                                                           |
  | --------------------------------- | ----------------------------------------------------------------- |
  | **Stock running low**             | Variants at or below their low-stock level                        |
  | **Orders waiting**                | Orders still to confirm, pack or ship (red after 48 hours)        |
  | **Cash to record**                | Delivered cash-on-delivery orders not yet marked paid             |
  | **Failed payments**               | Card or PayPal payments that failed in the last 24 hours          |
  | **Payment refused: wrong amount** | A payment that didn't match the order total (it was not accepted) |

  When nothing needs you, it says **All clear**.

Revenue counts order totals minus refunds; cancelled orders don't count.

---

## Reports

**Overview → Reports**: pick **From** and **To** dates (or **Last 7 / 14 / 30 / 90 days**), tick
**Compare with the previous period** if you like, and press **Show**.

| Report                                  | Shows                                                                      |
| --------------------------------------- | -------------------------------------------------------------------------- |
| **Totals**                              | Revenue, orders, average order, conversion, customers                      |
| **Sales over time**                     | Revenue and orders per day                                                 |
| **Top products** and **Top categories** | What sells, by revenue                                                     |
| **Revenue by payment method**           | Card, PayPal, cash on delivery, your own methods                           |
| **Repeat vs new customers**             | Returning buyers and new buyers                                            |
| **Coupon impact**                       | Orders, discount given and revenue per coupon                              |
| **Abandoned carts**                     | Bags left for more than an hour without an order, and what they were worth |

Most reports have a **CSV** button to download the numbers for a spreadsheet. The longest range is one year.

---

## Orders

**Sales → Orders** opens on **Needs action**: orders that are placed, confirmed or packed.

<p align="center">
  <img src="images/admin-orders.jpg" alt="The Orders list with status filters, payment filters and search" width="820">
</p>

- Filter by **status**, by **payment** (Failed, Unpaid, Paid, Refunded) or by **provider** (Card,
  PayPal, Cash on delivery).
- **Search** by order number (for example `KSK-10421`), email or name.

Open an order to see everything about it: the items and totals, the customer and their note, the
delivery address and option, the payment, and a **timeline** of every step (and who did it: you, the
customer, the store automatically, or the payment provider).

**Print invoice** and **Print packing slip** open your browser's print window. The packing slip has tick
boxes for packing.

---

## Order statuses

```text
Placed ──► Confirmed ──► Packed ──► Shipped ──► Delivered
   │            │            │
   └────────────┴────────────┴──► Cancelled
```

| Status        | Meaning                 | What to do                                    |
| ------------- | ----------------------- | --------------------------------------------- |
| **Placed**    | A new order             | Check it, then **Mark confirmed**             |
| **Confirmed** | You've accepted it      | Pick and pack, then **Mark packed**           |
| **Packed**    | Ready to go             | Hand it to the courier, then **Mark shipped** |
| **Shipped**   | On its way              | **Mark delivered** when it arrives            |
| **Delivered** | Done                    | Nothing, unless there is a return             |
| **Cancelled** | Stopped before shipping | Stock goes back on sale automatically         |
| **Refunded**  | Fully refunded          | –                                             |

- An order paid **online** (card or PayPal) moves to **Confirmed** by itself once the payment is verified.
- An online order that is never paid is cancelled automatically after 60 minutes, and its stock goes
  back on sale (this needs the [scheduled job](going-live.md#scheduled-job)). Cash on delivery and your
  own payment methods wait for you.
- **Cancel order** asks for a reason, which the customer sees. The stock goes back and the coupon use
  is freed. If the order was paid, refund it as well.

---

## Shipping an order

**Mark shipped** asks for the **Courier** (Royal Mail, DPD, Evri, TCS or Other) and the **Tracking
number**. The customer can then follow the order at `/track` with the order number and their email,
no account needed. You can correct the tracking details later with **Save tracking**.

---

## Payments and refunds

**Cash on delivery and your own methods** (bank transfer, EasyPaisa, JazzCash…) stay **Unpaid** until
you record the money: press **Mark cash received** on the order once you have it.

**Refunds**: on the order, press **Refund…**:

| Field                           | Notes                                                                              |
| ------------------------------- | ---------------------------------------------------------------------------------- |
| **Amount**                      | The whole order or part of it. You can refund several times, up to the order total |
| **Reason**                      | Required. Kept on the order                                                        |
| **Put the items back in stock** | Ticked by default. Applies when you refund the whole order                         |

- **Card (Stripe) and PayPal**: the money goes back to the customer automatically. The refund is
  confirmed when Stripe or PayPal reports it.
- **Cash on delivery and your own methods**: the refund is recorded on the order; you return the money
  yourself.

A full refund marks the order **Refunded**; a partial one marks the payment **Part refunded**.

---

## Emails to customers

When [email is connected](going-live.md#resend-email), customers get an email when their order is
**Confirmed**, **Packed**, **Shipped** (with the courier and tracking), **Delivered**, **Cancelled**
or **Refunded**. For cash on delivery and your own methods, they also get one when the order is
**Placed**. Each email lists the items, the total and a link to track the order.

Change the subject and footer in **Settings → Email templates** ([details](settings.md#email-templates)).

---

## Customers

**Sales → Customers** lists everyone with an account: their number of orders, total spend (after
refunds) and last order. Search by name or email. Guests who checked out without an account appear
in **Orders**, not here.

- **Orders** shows that customer's orders.
- **Block** signs the customer out everywhere and stops them signing in or checking out. Their past
  orders stay. **Unblock** reverses it.

---

## Coupons

**Marketing → Coupons**: discount codes customers enter at checkout. The store starts with two
examples, `WELCOME10` and `FREESHIP`.

| Field                                  | Notes                                                                     |
| -------------------------------------- | ------------------------------------------------------------------------- |
| **Code**                               | 3 to 40 letters, numbers, `-` or `_`. Stored in capitals                  |
| **Description**                        | Only you see it                                                           |
| **Discount**                           | **Percentage off** (1 to 100), **Fixed amount off**, or **Free delivery** |
| **Minimum order**                      | The bag total needed to use it                                            |
| **Starts** / **Ends**                  | Optional dates. The end date counts the whole day                         |
| **Total uses** / **Uses per customer** | Optional limits. A per-customer limit means the shopper must be signed in |
| **Applies to**                         | **Whole store**, **Some categories**, or **Some products**                |
| **Coupon is on**                       | Switch it off without deleting it                                         |

The list shows each coupon's state (**Live**, **Scheduled**, **Ended**, **Used up** or **Off**), how
often it was used, by how many customers, the discount given away and the revenue it brought in.

A coupon that was never used can be deleted. A used one is switched off instead, so reports stay correct.

---

## Reviews

**Marketing → Reviews**: only customers who bought the product can review it, once per product, with
up to 4 photos. Reviews from buyers show a **Verified buyer** badge.

- New reviews show on the product page straight away.
- **Hide** takes a review off the shop; **Show on store** brings it back. Only reviews on the shop
  count toward the product's star rating.
- **Reply** adds a public reply from the store under the review. **Edit reply** and **Remove reply**
  change it.
- Filter by **All**, **Live** or **Hidden**, and by star rating.

A customer's own words can't be edited, only hidden.

---

[← 5. Products and catalogue](catalog.md) · [Documentation home](README.md) · Next: [7. Shipping, tax and payments →](shipping-tax-payments.md)
