# JazzCash (Pakistan)

JazzCash Hosted Checkout, "Page Redirection" v1.1. Charges in **PKR only**, so the
store needs PKR as an enabled currency and the buyer must check out in PKR (or PKR is the base currency).

## Connect it

1. Get credentials: a sandbox account at <https://sandbox.jazzcash.com.pk/Sandbox> (Merchant Integration),
   or live credentials from JazzCash after merchant onboarding. You need the **Merchant ID**, **Password**
   and **Integrity Salt**.
2. In the JazzCash portal set the return URL to `<APP_URL>/api/payments/jazzcash/return`.
3. Admin → Payments → JazzCash: switch on, choose Mode (`sandbox` / `live`), paste the three values, save.
   The card shows **Connected** when it is on and every key is present. Or use the env variables
   `JAZZCASH_MODE`, `JAZZCASH_MERCHANT_ID`, `JAZZCASH_PASSWORD`, `JAZZCASH_INTEGRITY_SALT`.

## How it works

- `createPayment` returns a redirect to `/api/payments/jazzcash/start?order=<number>` and stores the
  transaction reference (`pp_TxnRefNo`, deterministic per order, at most 20 characters).
- The start route (signed-in owner of an unpaid order only) builds the form from the order **in the database**
  (`pp_Amount` = PKR paisa), signs it, and serves a page that auto-submits it to JazzCash, with a
  "Continue to JazzCash" button if scripts are off. The CSP `form-action` allows both JazzCash hosts.
- JazzCash posts the result back to `/api/payments/jazzcash/return` (exempt from the Origin check by exact path).
  `pp_SecureHash` is verified (constant-time); a bad signature is rejected with 400. Then the result is
  applied once per `pp_TxnRefNo` through the same core as webhooks: `000` = paid (amount and currency must
  match the order), `124` / `157` = still pending (no change), anything else = failed (order cancelled, stock released).

Secure hash: HMAC-SHA256 keyed with the Integrity Salt over
`salt & value & value ...` for every non-empty `pp_*` field except `pp_SecureHash`, sorted by field name;
hex, upper case. `ppmpf_1..5` are sent empty.

Refunds are made in the JazzCash merchant portal (the store records nothing automatically).
