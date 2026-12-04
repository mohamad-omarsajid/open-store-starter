# Security policy

## Reporting a vulnerability

Please **don't open a public issue** for a security problem.

Report it privately through GitHub: open the repository's **Security** tab → **Report a
vulnerability**. Include what you found, how to reproduce it, and what an attacker could do with it.
You'll get a reply as soon as possible, and credit in the fix if you'd like it.

## Supported versions

Security fixes go into the latest version on the `main` branch. After updating, run
`npm ci && npm run db:migrate`.

## Running your store safely

- Keep secrets (database address, keys, the starting admin password) only in `.env.local` or your
  host's environment variables. Never commit them.
- Use a long admin password, and turn on the authenticator code in **Settings → Password & security**.
- Set `ENCRYPTION_KEY`, `CRON_SECRET` and, optionally, a secret `ADMIN_PATH`.
- Never set `ALLOW_DEV_ADMIN_LOGIN` on a live site.
- Check **Settings → Activity log** for failed sign-ins now and then.

How the store protects orders, payments and accounts: [docs/how-it-works.md](docs/how-it-works.md#security).
