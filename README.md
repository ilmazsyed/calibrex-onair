# Calibrex OnAir

Calibrex OnAir is the control room that builds and runs news and TV apps for Calibrex's customers.
A customer's app is a full news app with its own TV channels, like Rashtrix 24×7 News or Raisina Wire,
but with the customer's own name, logo, colours, fonts, layout, desks, languages and features.
It never looks like Rashtrix or Raisina Wire.

Each app runs in **the customer's own Cloudflare account**. The customer pays Cloudflare for
hosting; Calibrex manages the app and bills the customer outside the app.

This repository holds the **core** (the one app every customer runs, made brand-free and driven
by a site configuration) and the **OnAir console** (`console/`: the site wizard with a live
preview, the checklist, the Connect checks, and the build into the customer's account with
updates, rollback, suspension and health). See `docs/ONAIR.md` for the whole design,
`docs/CONSOLE.md` for the console and its builds, and `docs/PHASE1.md` for the core.

## How a customer's app is made

1. Calibrex fills in the customer's **site configuration** (`src/site/config.js` describes every
   field): name, short name, tagline, logo, palette, fonts, layout, desks, languages, region,
   social links, legal details and the features they have chosen.
2. `src/site/render.js` turns it into the per-site files: `/site.json`, `/site.js`, `/site.css`,
   `/manifest.webmanifest`, and a wordmark and icon drawn from the name if no logo is uploaded.
3. Every page loads `/site.css` and `/site.js` first, so the whole interface takes the customer's
   colours, fonts and names. The Worker gets the same configuration through a slot in its bundle
   (`src/site/runtime.js`, `src/site/fill.js`).
4. The core build is the same for every customer; only those files and the Worker slot differ.
   `scripts/release.mjs` builds it once as a release; the console fills it in for each customer
   and builds the app in their account (`console/lib/deploy.js`).

## Working on the core

```
npm ci
npm test              # the site layer: configuration, files, desks, Worker slot
npm run build         # brand guard, migration check, app build (uses site.config.json)
npx wrangler deploy --dry-run --outdir /tmp/worker-build   # the Worker bundle
```

- `site.config.json` is the site used for local work: a neutral demo. Put any customer's
  configuration there to see the app as theirs.
- To run the Worker locally without Cloudflare's remote services, copy `wrangler.toml` to
  `wrangler.localtest.toml` without the `[browser]` and `[ai]` bindings and run
  `npx wrangler dev -c wrangler.localtest.toml`.

## The brand guard

`scripts/brandguard.mjs` runs before every build. No customer app may carry the marks of Rashtrix
or Raisina Wire: names, logo, founder, tagline, house colours or addresses. The core grew out of
their code, so the marks still in it are counted per file in `scripts/brandguard-baseline.json`.
Counts may only go down: a file that gains a mark fails the build. Run
`node scripts/brandguard.mjs --list` to see what is left, and `--update` after removing some.

## Rules

- Interface text is written in English in the code, with Bengali and Hindi in `src/i18n/bn.js` and
  `src/i18n/hi.js`. The site's names are written there as `{name}`, `{short}`, `{tv}` and
  `{shorts}`, and the code uses `BRAND_EN` from `src/site/runtime.js`.
- Desks come from the site (`src/site/desks.js`): ready-made presets, or the customer's own with
  their own keywords. A story's category is its desk's English name.
- A customer's uploaded logo is always shown whole, as uploaded: never cropped or redrawn.
- Wire rewrites and briefs never carry photos and never show their sources to readers.
