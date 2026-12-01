# Stripe

Hosted Stripe Checkout: cards, Apple Pay, Google Pay. Card data never reaches this server.

1. Stripe Dashboard > Developers > API keys: copy the secret key (`sk_test_...` while testing).
2. Developers > Webhooks > Add endpoint: `<APP_URL>/api/webhooks/stripe`, events
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `checkout.session.async_payment_failed`, `checkout.session.expired`, `refund.created`, `refund.updated`.
   Copy the signing secret (`whsec_...`).
3. Put both in /admin > Payments > Stripe (or `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET`) and switch it on.

Local testing: `stripe listen --forward-to localhost:3000/api/webhooks/stripe` and use its `whsec_`.
Charges in the shopper's display currency when enabled in settings, otherwise the base currency.
