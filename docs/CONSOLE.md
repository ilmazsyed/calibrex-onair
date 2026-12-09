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
  each choice changes. Its tabs switch between the **Website** and **Live TV**: the TV view shows
  the channel large, on a story and in the studio, with the chosen jacket, ticker and background
  (the On air step opens it). Every save is a new version; any earlier one can be loaded again.
- **Checklist** (Overview): what the app still needs and who supplies it: the site, the deployment
  settings (Worker name, admin e-mail, domain), the customer's Cloudflare account and token, and
  each key their features use, with step-by-step instructions to give the customer.
- **Connect**: the customer's Account ID and API token. The token is encrypted at once and never
  shown again; the checks say exactly what it can and cannot do (Workers, D1, the workers.dev
  address, R2 for the video library, the zone for an own domain).
- **Keys**: Gemini, YouTube, Text-to-Speech, Realtime and the rest, stored encrypted, set on the
  app's Worker at each build.
- **Build**: builds the app in the customer's own account, from a release and a site version (see
  below); updates it; rolls back to any earlier build; suspends and resumes it; shows its health.
- **Releases**: the core releases uploaded by `scripts/release.mjs`, with notes and how many
  customers run each.
- **Log**: everything staff do, and every use of a customer's token.

## Releases and builds

A **release** is the core built once, with nothing of any customer in it:

```
RELEASE_TOKEN=… node scripts/release.mjs --upload https://<the console's address>
```

It builds the pages with their `__SITE_…__` tokens left in, bundles the Worker (`wrangler deploy
--dry-run`) with its site slot left in, and uploads every file once by its SHA-256 to the
console's RELEASES bucket, with a manifest: the files, the Worker's modules and the settings it
copies from `wrangler.toml` (compatibility date and flags, the routes the Worker answers first,
schedules, the Durable Object and its migration, the default variables). Files a release shares
with an earlier one are not sent again. Without `--upload` it only builds `release/<version>/`.

A **build** makes one customer's app from a release and a site version, in steps small enough for
the free plan (`console/lib/deploy.js`):

1. Prepare the customer's files: the pages filled with their name, language and colours, their
   `site.js`, `site.css`, manifest and drawn pictures, their uploaded logo and pictures, and the
   service worker with this build's ID and offline list.
2. Find or create the database (`<worker>-db`); the app makes its tables on first use.
3. Find or create the bucket for the video library (`<worker>-clips`), only when it is on.
4. Ask Cloudflare which files it does not have yet, then 5. upload only those, a part at a time.
6. Upload the Worker with the customer's site inside it, its bindings, variables (admin e-mail,
   address, Wix blog, YouTube channel) and keys (as secrets; the Cloudflare token is never one).
7. Set its schedules, 8. open its workers.dev address, 9. put it on its own domain (the zone must
   be in the customer's account), 10. check that `/api/health` answers.

The Build page asks for each step in turn and shows the log; if the page is closed the console's
schedule carries the build on. A step that meets a passing problem (Cloudflare busy) is tried again;
anything else stops the build with Cloudflare's reason. A second build uploads only what changed.

- **Roll back** builds an earlier finished build's release and site version again. (The uploaded
  pictures are the current ones.)
- **Suspend** stops the schedules, closes the workers.dev address and takes the app off its domain.
  The Worker, its database, its clips and its keys stay in the customer's account.
- **Resume** builds the last live build again.
- **Health**: every 15 minutes the console calls each live app's `/api/health` and shows up or down.

### From the command line

`scripts/build-customer.mjs` runs the same steps without the console, from a release folder and the
customer's files (site configuration, settings, keys), with the customer's token in
`CLOUDFLARE_API_TOKEN`:

```
node scripts/release.mjs        # makes release/<version>/
CLOUDFLARE_API_TOKEN=… node scripts/build-customer.mjs --release release/<version> \
  --site site.json --settings settings.json --secrets secrets.json --account <account id> [--suspend]
```

The file upload carries Cloudflare's own short-lived upload pass, so the script sends it straight
to Cloudflare, never through a proxy that adds the account token to every request.

### The first customer (Phase 5)

A test newsroom, "Lagos Live", was built this way in a fresh free Cloudflare account on
5 December 2026. Every step was checked:
- **First build:** 335 files and a new database.
- **Update:** only the 3 or 4 changed files were sent.
- **Suspend:** the address answered 404.
- **Resume:** no files were sent and the database was kept.
- **Admin sign-in** worked with the password set at build time.
- **The live pages** carried its own name, colours, region and desks, with no other
  newsroom's name or mark.

## The product page

The console's address shows the public OnAir product page (`console/index.html`, with
`console/landing/`); the console itself is at `/console/`. Old bookmarks such as `/#/c/…` are sent
there. Pictures for the page are in `console/public/landing/` (case studies, captured from the two
live newsrooms) and `console/public/brand/onair/` (the OnAir logo in horizontal and stacked forms,
dark and light, and the share picture).

"Talk to us" posts to `/api/lead` (`console/lib/lead.js`). The console sends the note on, server to
server, to Calibrex's enquiries service at `calibrex.org/api/leads`, marked `product: "Calibrex
OnAir"`. A hidden field catches robots, and one address may send five notes an hour. Those notes land
in the enquiries database only: no e-mail is sent for them.

The page never names the hosting provider; it says "your newsroom's own hosting account" and
"global edge hosting". The brand guard lets the page name the two case-study newsrooms.

## Running it

In Calibrex's own Cloudflare account, on a subdomain of Calibrex's domain (the domain must be in
that account), one command does everything: the database, the release storage, the pages, the
Worker, its secrets the first time, the health schedule and the domain:

```
CLOUDFLARE_API_TOKEN=… node scripts/deploy-console.mjs --account <account id> --domain onair.<calibrex domain>
```

The token needs Workers Scripts Edit, D1 Edit, Workers R2 Storage Edit and Account Settings Read on
the account, and Zone Read, DNS Edit and Workers Routes Edit on the domain. The first run writes
the console's secrets to `~/onair-console-secrets.json` (or `--secrets-out`): keep that file safe.
Open the address, create the owner account with its SETUP_TOKEN, and upload a release with its
RELEASE_TOKEN. Run the same command again to update the console; its secrets are kept.

Or by hand with wrangler:

```
npx wrangler d1 create onair-console          # put the id into console/wrangler.toml
npx wrangler r2 bucket create onair-releases
npx wrangler secret put VAULT_KEY -c console/wrangler.toml     # openssl rand -base64 32
npx wrangler secret put SETUP_TOKEN -c console/wrangler.toml   # any long random string
npx wrangler secret put RELEASE_TOKEN -c console/wrangler.toml # any long random string
npm run console:build && npx wrangler deploy -c console/wrangler.toml
```

Open the console, create the owner account with the setup token, then delete the SETUP_TOKEN
secret. Owners add the other staff (Staff page).

Locally: put `VAULT_KEY=…`, `SETUP_TOKEN=…` and `RELEASE_TOKEN=…` in `console/.dev.vars` (it is git-ignored) and run
`npm run console:dev`.

## Security

- Staff passwords: PBKDF2 (100,000 rounds); sessions are random tokens of which only the SHA-256 is
  stored, in an HttpOnly, Secure, SameSite=Strict cookie; eight wrong passwords lock an address
  for fifteen minutes.
- Tokens and keys: AES-GCM under VAULT_KEY, each bound to its customer and name, so a value copied
  to another row will not decrypt. The API never returns one: only a hint (the last four characters).
- Changes are refused from other sites (Origin check); pages send a strict Content-Security-Policy
  and cannot be framed, except the preview by the console itself.
- Releases are uploaded only with RELEASE_TOKEN, and each file is checked against its hash.
- A build uses the customer's token only for their own account; each use is in the log.
- Uploaded SVGs with scripts are refused; uploads are served back with a no-script policy.
