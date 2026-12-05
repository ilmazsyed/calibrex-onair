# Calibrex OnAir — design

OnAir is a Calibrex service, alongside the NRCS, OSINT Studio and Academy. It is the control
room that builds and runs news and TV apps for Calibrex's customers. Rashtrix 24×7 News and Raisina
Wire are the products it grew out of; customers get apps of the same kind, never with their look.
Rashtrix and Raisina Wire stay as they are, on their own repositories and Cloudflare accounts:
they do not move onto OnAir.

## The model

- **Each customer has their own Cloudflare account.** Their app (a Worker, a D1 database, optional
  R2 storage) runs there, and they pay Cloudflare directly.
- **Calibrex manages the app** from OnAir and bills the customer outside the app. There is no
  billing in OnAir.
- **The customer completes setup themselves**, outside OnAir: OnAir gives them a checklist of
  accounts, keys and settings, with step-by-step instructions, made from the features they chose.
  They paste the results into OnAir's Connect page; OnAir checks each one and builds the app.

## The flow

1. **Customer.** Calibrex adds the customer in OnAir and fills in their site: name and short
   name, logo, tagline, description, starting style (TV first or publishing first), palette,
   fonts, layout, on-air look, desks, languages, region, social links, legal details and features.
   OnAir shows a live preview and warns about palettes that will not read well.
2. **Checklist.** OnAir lists what the customer must do, with instructions:

   | Needed for | What the customer does | What they paste into OnAir |
   |---|---|---|
   | Always | Create a Cloudflare account (free) | Account ID |
   | Always | Create an API token with: Workers Scripts edit, D1 edit, Account settings read, Browser Rendering edit (and Workers R2 Storage edit for video uploads) | The token |
   | Their own domain | Add the domain to Cloudflare and point its nameservers there; the token also needs Zone read and Workers Routes edit for it | The domain |
   | Video library and clips | Switch on R2 in the dashboard (Cloudflare asks for a card, even on the free tier) | Nothing |
   | Wire desk, briefs | Create a Gemini API key in Google AI Studio (free tier) | `GEMINI_API_KEY` |
   | TV channels | Enable YouTube Data API v3 in Google Cloud and create a key restricted to it | `YOUTUBE_API_KEY` |
   | Listen | Enable Cloud Text-to-Speech and create a key restricted to it | `GOOGLE_TTS_API_KEY` |
   | Always | Choose the admin email | The email (OnAir makes the password and the Web Push keys) |

   `requiredKeys(site)` in `src/site/config.js` gives the keys for the chosen features.
3. **Connect.** The customer pastes them in. OnAir checks each live (the token is valid and has
   the permissions; each key answers) and shows a tick or the exact fix.
4. **Build.** OnAir uses the Cloudflare API with the customer's token:
   - create the D1 database and apply `migrations/`;
   - upload the core's built files plus the customer's files from `renderSiteFiles(site)` (and
     their logo and icon), with every `__SITE_…__` token in the HTML filled (`htmlTokens`);
   - upload the core Worker bundle with the site written into its slot (`fillWorkerSite`), its
     SQL modules, and its bindings: D1, assets, Durable Object, Browser Rendering, R2, AI;
   - set the secrets and the variables (`ADMIN_EMAIL`, `SITE_URL` …);
   - add the every-minute schedule;
   - switch on the `workers.dev` address, or attach the customer's domain.

   It hands over the address and the admin login.
5. **Manage.** From OnAir, Calibrex can see each app's health, change its site (theme, features,
   desks: a fast re-upload of the site files and the Worker), push a new core release to one
   customer or all of them, roll back a release, rotate keys and suspend an app.

## What stays the same, and what differs

The core build is identical for every customer and is tested once. A customer's app differs only by:

- the site files (`site.json`, `site.js`, `site.css`, `manifest.webmanifest`, logo, icon);
- the filled tokens in the HTML pages;
- the site written into the Worker's slot;
- their Cloudflare resources, secrets and variables.

The service worker's build ID must change when the site does, so installed apps pick up a new
theme: OnAir derives it from the core release and a hash of the site.

## Keeping the apps distinct

Every app's look comes from the combination of its palette, fonts, logo, layout choices (home,
header, cards, density, corner radius) and on-air look (jacket, ticker, background). The
brand guard keeps Rashtrix and Raisina Wire marks out of the core. The layout and on-air
variants are built in Phase 2.

## Security

- Customer tokens and keys are stored encrypted in OnAir, never shown again after entry, and
  every use is logged.
- The API token is scoped to the customer's account and to the permissions in the checklist.
- Site names and taglines cannot contain markup (`validateSite`).

## Phases

1. **Core** (this repository, done): one engine, brand-free, every feature switchable, with brand, theme,
   desks, language and style read from the site configuration. See `docs/PHASE1.md`.
2. **Theme engine** (done): layout and on-air variants, palettes and fonts, a live preview.
3. **OnAir console** (done): customers, the site wizard, the checklist, the Connect page and its checks.
4. **Build and manage** (done): releases, the Cloudflare API build in steps, updates, rollback,
   suspension, health (`docs/CONSOLE.md`).
5. **First customer** (done): a test customer on a fresh Cloudflare account, built end to end
   (`docs/CONSOLE.md`, "The first customer").
   (Rashtrix and Raisina Wire stay as they are and do not move onto OnAir.)
