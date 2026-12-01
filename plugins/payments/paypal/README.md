# PayPal

PayPal Checkout (Orders v2 API, intent CAPTURE), no SDK needed.

1. developer.paypal.com > Apps & Credentials: create an app, copy Client ID and Secret (Sandbox first).
2. In the app, add a webhook: `<APP_URL>/api/webhooks/paypal`, events `PAYMENT.CAPTURE.COMPLETED`,
   `PAYMENT.CAPTURE.DENIED`, `PAYMENT.CAPTURE.DECLINED`, `PAYMENT.REFUND.COMPLETED`. Copy its Webhook ID.
3. Fill in /admin > Payments > PayPal (mode `sandbox` or `live`) or the `PAYPAL_*` env variables, switch it on.

Flow: checkout redirects to PayPal; PayPal returns the buyer to `/api/payments/paypal/return`, which captures;
the `PAYMENT.CAPTURE.COMPLETED` webhook (signature verified with PayPal) marks the order paid.
PayPal can't charge PKR: those orders are charged in the base currency (or USD).
