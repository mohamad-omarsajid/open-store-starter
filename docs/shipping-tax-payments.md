# 7. Shipping, tax and payments

Decide where you deliver and what it costs, how tax works, and how customers pay. All three are in
the **Online store** group of the admin sidebar. Every price, tax amount, delivery charge and discount
is worked out again on the server at checkout, so what the customer pays is always right.

**On this page:** [Shipping](#shipping) · [Tax](#tax) · [Payments](#payments) · [Stripe](#stripe-cards) ·
[PayPal](#paypal) · [Cash on delivery](#cash-on-delivery) · [Your own payment methods](#your-own-payment-methods)

---

## Shipping

**Online store → Shipping** is organised in **zones**. A zone is a list of countries with its own
delivery **rates**. At checkout, the customer sees the rates of the zone that lists their country.

**A zone**

| Field         | Notes                                                                                     |
| ------------- | ----------------------------------------------------------------------------------------- |
| **Zone name** | For example _Domestic_ or _Europe_                                                        |
| **Countries** | Two-letter codes separated by commas, for example `GB, IE`. Use `*` for _everywhere else_ |

> [!IMPORTANT]
> Customers can only check out if a zone covers their country. Add a `*` zone if you deliver worldwide.

**A rate** (press **+ Add rate** in a zone)

| Field                           | Notes                                                                            |
| ------------------------------- | -------------------------------------------------------------------------------- |
| **Name shown at checkout**      | For example _Standard delivery_                                                  |
| **Price is**                    | **Flat** (one price) or **By weight** (a base price plus a price per started kg) |
| **Free over**                   | Free when the bag (after any coupon) is over this amount. Empty means never free |
| **Min weight** / **Max weight** | The rate is hidden for parcels outside this range                                |
| **Delivery time (days)**        | For example `2-3`                                                                |
| **Offer this rate**             | Switch a rate off without deleting it                                            |

For **By weight**, the form previews the price at 1, 2, 5 and 10 kg. At checkout the cheapest rate is
selected for the customer, and a _Free delivery_ coupon makes every rate free.

**The store starts with:**

- _Domestic_ (your country): Standard delivery £3.95, free over £35, 2 to 4 days; Express delivery
  £8.90, 1 day.
- _Rest of world_ (`*`): International, £9.99 plus £4.00 per kg, 5 to 10 days.

---

## Tax

**Online store → Tax**

| Setting                      | Notes                                                                                                            |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Charge tax**               | Off: no tax at checkout, whatever the rates say                                                                  |
| **Prices in the store are**  | **Including tax** (UK style: the price shown is what customers pay) or **Before tax** (tax is added at checkout) |
| **Tax delivery charges too** | Whether delivery is taxed                                                                                        |

A sentence under the settings shows an example with your choices.

**Rates**: **Country**, an optional **Region** (for example a US state such as `CA`), the **Name on
receipts** (for example _VAT_) and the **Rate (%)**. A region rate beats its country's rate. Saving a
country and region that already has a rate replaces it. With tax on, countries without a rate pay no tax.

The store starts with tax on, prices including tax, delivery taxed, and 20% VAT for your country.

---

## Payments

**Online store → Payments** shows every way to pay, each with its status.

<p align="center">
  <img src="images/admin-payments.jpg" alt="The Payments page with Stripe, PayPal, cash on delivery and custom payment methods" width="820">
</p>

| Status                             | Meaning                                                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------------------ |
| **Connected** (Stripe, PayPal)     | Switched on, with every key it needs. Customers can pay with it                                  |
| **Not connected**                  | Off, or a key is missing. It's hidden at checkout until fixed; the card says what's still needed |
| **On** / **Off** (offline methods) | Shown at checkout, or not                                                                        |

- Switch a method on, paste its keys, and press **Save**. **Where do I get these keys?** explains
  where to find them, with a link.
- **Saved keys are never shown again**, only their last 4 characters. Leave a key field empty to keep it.
- Keys are stored **encrypted** in the database. Keys can also be set as
  [environment variables](going-live.md#3-environment-variables); a key saved in the admin takes priority.
- **Orders are marked paid only by the payment provider's verified message** (a _webhook_), never by
  the customer's browser. Each message is applied once, and only if the amount and currency match.

### Stripe (cards)

1. At [dashboard.stripe.com](https://dashboard.stripe.com) → **Developers → API keys**, copy the
   **Secret key**. It starts with `sk_test_` for testing or `sk_live_` for real payments: the key
   decides the mode.
2. **Developers → Webhooks → Add endpoint**:
   - URL: `https://YOUR-DOMAIN/api/webhooks/stripe`
   - Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
     `checkout.session.async_payment_failed`, `checkout.session.expired`, `refund.created`, `refund.updated`
   - Copy the **Signing secret** (`whsec_…`).
3. In the admin, switch **Stripe** on, paste the **Secret key** and **Webhook signing secret**, and save.

**Testing on localhost:** install the [Stripe CLI](https://stripe.com/docs/stripe-cli) and run
`stripe listen --forward-to localhost:3000/api/webhooks/stripe`. It prints a signing secret to use
while testing. Pay with Stripe's test card `4242 4242 4242 4242`, any future date and any CVC.

### PayPal

1. At [developer.paypal.com](https://developer.paypal.com) → **Apps & Credentials**, create an app.
   Start in **Sandbox** (testing).
2. In the app, add a **webhook**:
   - URL: `https://YOUR-DOMAIN/api/webhooks/paypal`
   - Events: `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.DENIED`, `PAYMENT.CAPTURE.DECLINED`,
     `PAYMENT.REFUND.COMPLETED`
   - Copy the **Webhook ID**.
3. In the admin, switch **PayPal** on and fill in **Mode** (`sandbox` or `live`), **Client ID**,
   **Client secret** and **Webhook ID**.

PayPal can't charge in every currency (for example PKR); those orders are charged in your base currency.

> [!NOTE]
> Webhooks need a public address, so PayPal payments can't be confirmed on plain localhost. Test PayPal
> on a live or preview deployment, in Sandbox mode.

### Cash on delivery

On by default. The customer pays the courier.

| Field                              | Notes                                                                                                                      |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **Allowed countries**              | Empty means every country you deliver to                                                                                   |
| **Maximum order value**            | Above it, cash on delivery isn't offered. In the smallest unit of your currency (pence: `15000` = £150.00). `0` = no limit |
| **Instructions shown at checkout** | For example _"Pay in cash when your order arrives."_                                                                       |

The order stays **Unpaid** until you press **Mark cash received** on it.

### Your own payment methods

For bank transfer, EasyPaisa, JazzCash or any local method: **+ Add a payment method** (up to 20).

| Field                             | Notes                                                             |
| --------------------------------- | ----------------------------------------------------------------- |
| **Name shown at checkout**        | For example _Bank transfer_                                       |
| **Only for these countries**      | Empty means everywhere you deliver                                |
| **Instructions for the customer** | Account name and number, and what to use as the payment reference |

The customer sees the instructions at checkout and after ordering. The order stays **Unpaid** until
you check the money has arrived and mark it paid. Removing a method hides it at checkout; past orders keep it.

---

[← 6. Orders and customers](orders-and-customers.md) · [Documentation home](README.md) · Next: [8. Store settings →](settings.md)
