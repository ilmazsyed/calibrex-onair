# Phase 1 — the core: status

Goal: one engine every customer runs, brand-free, every feature switchable, with brand, theme,
desks, language and writing style read from the site configuration. Phase 1 is finished when the
brand guard baseline (`scripts/brandguard-baseline.json`) is empty and every feature can be
switched off cleanly.

The core started from the Rashtrix app (which itself grew from Raisina Wire), because it has the
most: the publishing app, the wire desk, both TV channels, the producer, the PCR and the studio.

## Done

- **Site configuration** (`src/site/config.js`): schema, defaults, validation, the feature list
  with the keys each needs, the two starting styles, layout choices.
- **Site files** (`src/site/render.js`): `site.json`, `site.js`, `site.css` (palette, derived
  shades, readable accent, fonts per language), `manifest.webmanifest`, wordmark and icon drawn
  from the name, HTML tokens, palette warnings. Served in development, written into the build.
- **Run time** (`src/site/runtime.js`): the site in the browser (`window.SITE`) and in the Worker
  (a slot OnAir fills, `src/site/fill.js`); names per language for interface text; desks.
- **Desks** (`src/site/desks.js`): presets (India, World, Business, Sport, Entertainment, Lifestyle
  and the Bengal region pack) and customer desks with their own keywords. The categoriser files
  stories exactly as Rashtrix did with the Bengal pack, and on any customer's own desks.
- **Default language** from the site: it lives at the bare addresses; the others under `/<code>`.
- **Theme**: the stylesheets read the palette and fonts from `site.css`; the brand reds, golds and
  maroons (and their near shades) are now the customer's colours.
- **Pages**: page heads, titles, the server-rendered pages, schema.org data, RSS, the e-paper page,
  the About page and the legal pages read the site. The reader app (header, footer, nav, ticker,
  membership, install prompts) reads the site.
- **Dictionaries**: brand names are placeholders (`{name}`, `{short}`, `{tv}`, `{shorts}`).
- **Rashtrix assets removed**: logo, mastheads, icons, share card, brand film, partner marks.
- **`wrangler.toml`** is a neutral template.
- **Brand guard** in the build, and **tests** for the site layer (`npm test`), both in CI.

Checked: the app builds; the Worker bundles with exactly one site slot; the demo site and a test
customer ("Lagos Live": green palette, other fonts, English only, its own desks) both render with
no Rashtrix or Raisina Wire text on the home, desk, about, legal, watch and e-paper pages.

## Left to do

Run `node scripts/brandguard.mjs --list` for the exact lines. 229 marks in 56 files when this was
written. By area:

1. **TV graphics** (`src/engine.js`, `src/tv.css`, `src/oap.js`, `src/tvchannel.js`,
   `src/bulletinimg.js`, `src/bulletinvoice.js`): the jackets, bugs, breaking cards and bulletin
   pictures still use Rashtrix logo images (`/brand/logo*.webp`, `/brand/jacket-strip.webp`,
   `/brand/studio-*.webp`), which are gone. They must use the customer's logo, and in Phase 2 the
   on-air look chosen in the site.
2. **Share cards** (`src/ogcard-html.js`, `src/ogcard.js`): the story and site cards are drawn with
   Rashtrix's layout and marks.
3. **E-paper** (`src/epaperview.js`, `src/epaperview.css`, `epaper.html`): the mastheads
   (`/brand/mh-*.webp`, the crest) and the paper's name.
4. **Wire desk** (`src/wiredesk.js`, `src/ownerbrief.js`, `src/bnline.js`): the prompts name
   Rashtrix and hold its Bengali house style (`BENGALI_STYLE`), and the place model is Bengal's
   (city, state, diaspora). The style must come from `site.writing`, and the place model from the
   site's desks.
5. **Writers and desks** (`src/writers.js`): the built-in desk bylines.
6. **Ads** (`src/ads.js`, `src/adsdesk.js`): the house ad.
7. **Time zone**: 14 files use `Asia/Kolkata` (and IST arithmetic for schedules). They must use
   `site.region.timezone`.
8. **Weather and the Bengali calendar** in the ticker and the masthead (`src/main.js`): Kolkata's
   weather, বঙ্গাব্দ. They must follow the site's city and languages.
9. **Feature switches**: `site.features` is read for the About page only. Routes, crons, menus and
   control-room screens must respect it (for example no TV pages, no TV cron and no TV menu
   when both channels are off).
10. **Streamer** (`streamer/`): its compose file names Rashtrix.
11. **Comments and the service worker** (`public/sw.js`): wording.
12. **Raisina Wire features** not in the Rashtrix line (on Raisina Wire's `main` branch: the
    magazine, Markets, editions): port as switchable features where customers want them.
13. **Migrations**: `0021_rashtrix.sql` keeps its name (databases record migrations by name); only
    its comments and seed text change.
