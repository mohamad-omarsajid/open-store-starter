# Cash on delivery

On by default after `npm run setup`. In /admin > Payments > Cash on delivery set:

- **Allowed countries** (ISO codes; empty = everywhere you ship)
- **Maximum order value** in minor units of the base currency (0 = no limit)
- **Instructions** shown at checkout

Orders stay Unpaid until the admin marks them paid on delivery (`adminMarkPaid` action /
`POST /api/admin/orders/:id/mark-paid`, needs a fresh 2FA code).
