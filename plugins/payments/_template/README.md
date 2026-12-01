# Payment plugin template

Starting point for a community gateway (JazzCash, Easypaisa, ...). See `../README.md` for the
contract and install steps. Keep the two rules: never compute the amount in the plugin, and make
`verifyWebhook` throw on a bad signature. This template is not registered in `src/server/payments/plugins.ts`.
