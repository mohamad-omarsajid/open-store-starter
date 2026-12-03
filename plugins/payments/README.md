# Payment plugins

Every gateway, including the built-in ones, is a plugin in this folder that implements
the `PaymentPlugin` contract in `src/server/payments/types.ts`:

| Member                                                   | What it does                                                                                                                                                                                  |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `name`, `description`, `kind`                      | `kind: "online"` waits for a webhook; `"offline"` (COD) is paid by the admin on delivery                                                                                                      |
| `currencies`                                             | ISO codes the gateway can charge, or `"any"`                                                                                                                                                  |
| `settingsSchema`                                         | Fields the admin fills in at /admin > Payments (`type: "secret"` is encrypted and never shown again in full). `env` names an environment variable fallback                                    |
| `isAvailable(input, settings)`                           | Optional extra rules (COD countries / max order). Return a reason string to hide the method                                                                                                   |
| `createPayment(order, ctx)`                              | Start a payment for the **server-calculated** `order.amount` (minor units of `order.currency`). Return `{ type: "redirect", url, ref }` or `{ type: "none" }`                                 |
| `verifyWebhook({ rawBody, headers }, ctx)`               | **Must throw** if the signature is missing or wrong. Return normalised events (`payment_succeeded`, `payment_failed`, `refund_succeeded`, `refund_failed`, `ignored`) with a unique `eventId` |
| `handleReturn(query, order, ctx)`                        | Optional: buyer came back from the gateway (e.g. PayPal capture). Never marks paid                                                                                                            |
| `refund({ order, amount, reason, idempotencyKey }, ctx)` | Full or partial refund                                                                                                                                                                        |

Rules the core enforces for you:

- An order becomes Paid only from a verified webhook event whose amount **and** currency match what was charged.
- Each `(provider, eventId)` is processed once (unique index), so gateway retries are safe.
- Webhook URL: `<APP_URL>/api/webhooks/<id>`. Return URL (if needed): `<APP_URL>/api/payments/<id>/return?order=<number>`.

## Adding a gateway (e.g. JazzCash, Easypaisa)

1. Copy `_template/` to `plugins/payments/<your-id>/` and fill in the TODOs.
2. Add it to the list in `src/server/payments/plugins.ts`.
3. Add its env variables to `.env.example`, write a README in its folder.
4. Turn it on and enter keys in /admin > Payments.
5. Add a test like `src/server/__tests__/checkout.test.ts` ("only a signed webhook marks the order paid").

Built in: [`stripe/`](stripe) (Stripe Checkout), [`paypal/`](paypal) (PayPal Orders v2), [`jazzcash/`](jazzcash) (JazzCash page redirection, PKR), [`cod/`](cod) (cash on delivery).

Owner-defined offline methods (bank transfer, EasyPaisa / wallet transfer...) need no plugin: they are added in
/admin > Payments > "Other ways to pay" and stored as `payment_providers` rows with ids `manual:<slug>`
(see `src/server/payments/manual.ts`). Orders using them stay Unpaid until the admin marks them paid.

Optional `setupHelp: { label, url, steps }` on a plugin adds a "Where do I get these keys?" note to its admin card.
