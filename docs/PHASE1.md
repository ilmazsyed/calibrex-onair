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

- **TV graphics, share cards and e-paper**: the jackets, bugs, breaking cards, share cards and the
  e-paper masthead use the site's badge, promo picture, jacket strip, colours and fonts.
- **Wire desk**: its filing (`src/site/filing.js`) is built from the site's desks: subject desks
  by beat; place desks by level (city, region, country, world, diaspora), the desk each lies
  within and the place names in its area. The Bengal pack files exactly as Rashtrix did (tested).
  A source can be tied to any desk. The house style comes from `site.writing`
  (`src/site/writing.js`), with plain defaults that name no publication. Rashtrix's own Bengali
  style moves into its site configuration when Rashtrix moves onto OnAir (Phase 5).
- **Time zone**: every clock, schedule, day boundary and time label reads `site.region.timezone`
  (`src/site/zone.js`: `zoned`, `fromZoned`, `zoneDay`, `tzLabel`), with daylight saving. Checked
  with a Lagos site: no page shows India time.
- **Feature switches** (`src/site/gates.js`): one table of each feature's pages, API routes and
  scheduled jobs. The Worker answers 404 for a switched-off feature's pages and API and skips its
  jobs; the reader's nav, the control room's desk line and the phone menu leave it out; links
  to it and blocks built round them (the home TV, community cards) are taken out of the reader
  app. The TV desks need a TV channel. Checked with a Lagos site with TV, e-paper and community
  off: those pages answer 404, nothing links to them, no page errors.
- **Brand guard baseline empty**: the last marks (alerts, studio consent, the brand film, user
  agents, the YouTube handle, file names, comments, the streamer, the service worker, the
  dictionaries, migration comments) now read the site or are gone. Migration `0021` was renamed;
  the runner knows a migration by its number, so databases that applied it under its old name
  do not run it again (checked on a local database).
- **Bylines**: the news desk and wire desk (`news-desk`, `wire-desk`) take their names, city,
  coverage and links from the site.

Checked: the app builds; the Worker bundles with exactly one site slot; the demo site and a test
customer ("Lagos Live": green palette, other fonts, English only, its own desks) both render with
no Rashtrix or Raisina Wire text on the home, desk, about, legal, watch and e-paper pages.

## Left to do

The brand guard's baseline is empty: no Rashtrix or Raisina Wire mark is left, and any that comes
back fails the build. What is left is the **Bengal region** written into the code, which a
customer elsewhere must not see:

1. **Bengal desks and places in code**: Kolkata, West Bengal, Probashi Bangali and their Bengali
   names in `src/seo.js`, `src/avo.js`, `src/engine.js`, `src/labels.js`, `src/segments.js`,
   `src/epaper.js`, `src/epaperview.js`, `src/charter.js`, `src/headlines.js`, `src/main.js`,
   `src/extras.js`, `admin.js` and the TV desks (headings, bulletin order, page names, weather
   places, e-paper pages). They must come from the site's desks and region.
2. **"24×7"** in the share card, page titles and the e-paper: a Rashtrix phrase; it should be the
   site's own tagline or nothing.
3. **On-air language**: the TV's on-air words, the owner's Desk Brief and the e-paper are written
   in Bengali; they must follow the site's languages. The wire desk writes Bengali, English and
   Hindi in one call; it must write the site's languages.
4. **Bengali calendar**: shown only on sites with Bengali.
5. **Feature switches, the rest**: buttons for switched-off desks inside the producer and PCR,
   Overview panels about them, and links inside control-room screens.
6. **`/og-image.jpg`**: the fallback share picture. OnAir must supply a raster of `promo.svg`.
7. **Raisina Wire features** not in this core (on Raisina Wire's `main` branch: the magazine,
   Markets, editions): port as switchable features where customers want them.
8. **Rashtrix's own assets** (its brand film, Bengali house style, YouTube handle, Wix blog) move
   into its site configuration and its own storage when it moves onto OnAir (Phase 5).
