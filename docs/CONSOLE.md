# The OnAir console

The console is Calibrex's own control room for its customers' apps (`console/`). It runs in
**Calibrex's** Cloudflare account and is never part of a customer's app.

## What it does

- **Customers**: each newsroom Calibrex serves, with its status (setup, live, suspended), its
  Cloudflare connection, its last build and its health.
- **Site** (the wizard): name and languages, the look (palette, fonts, layout, corners), the on-air
  look (jacket, ticker, studio background), desks, region, features, contact and social links,
  pictures (the customer's own logo, icon, badge and promo, uploaded whole) and the whole
  configuration as JSON. A **live preview** beside it draws the site with the core's own CSS as
  each choice changes. Every save is a new version; any earlier one can be loaded again.
- **Checklist** (Overview): what the app still needs and who supplies it: the site, the deployment
  settings (Worker name, admin e-mail, domain), the customer's Cloudflare account and token, and
  each key their features use, with step-by-step instructions to give the customer.
- **Connect**: the customer's Account ID and API token. The token is encrypted at once and never
  shown again; the checks say exactly what it can and cannot do (Workers, D1, the workers.dev
  address, R2 for the video library, the zone for an own domain).
- **Keys**: Gemini, YouTube, Text-to-Speech, Realtime and the rest, stored encrypted, set on the
  app's Worker at each build.
- **Log**: everything staff do, and every use of a customer's token.

## Running it

Once, in Calibrex's account:

```
npx wrangler d1 create onair-console          # put the id into console/wrangler.toml
npx wrangler r2 bucket create onair-releases
npx wrangler secret put VAULT_KEY -c console/wrangler.toml     # openssl rand -base64 32
npx wrangler secret put SETUP_TOKEN -c console/wrangler.toml   # any long random string
npm run console:build && npx wrangler deploy -c console/wrangler.toml
```

Open the console, create the owner account with the setup token, then delete the SETUP_TOKEN
secret. Owners add the other staff (Staff page).

Locally: put `VAULT_KEY=…` and `SETUP_TOKEN=…` in `console/.dev.vars` (it is git-ignored) and run
`npm run console:dev`.

## Security

- Staff passwords: PBKDF2 (100,000 rounds); sessions are random tokens of which only the SHA-256 is
  stored, in an HttpOnly, Secure, SameSite=Strict cookie; eight wrong passwords lock an address
  for fifteen minutes.
- Tokens and keys: AES-GCM under VAULT_KEY, each bound to its customer and name, so a value copied
  to another row will not decrypt. The API never returns one: only a hint (the last four characters).
- Changes are refused from other sites (Origin check); pages send a strict Content-Security-Policy
  and cannot be framed, except the preview by the console itself.
- Uploaded SVGs with scripts are refused; uploads are served back with a no-script policy.
