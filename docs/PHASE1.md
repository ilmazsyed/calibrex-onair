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

- **The region** (`src/site/region.js`): the city, region and country desks (by their `level`),
  the neighbours the site follows (`region.near`), the words that mark a political story (desks'
  `politics` and `region.politics`), the weather places (`region.weather`) and the TV map's places
  (`region.places`, the desk presets' own, the world's) all come from the site. The running order
  (desk keys city, region, country, near, world), the bulletins' order, the segments (the home
  desks' ten, the neighbours' desk), the AVO desk's regions and quotas, the e-paper's pages, the
  headline sets, the weather boards, the share cards, the Editorial Charter's subjects, the page
  titles and the phone's desk icons read it. Keys stored before (kolkata, bengal, kolkata10…) are
  still read. The Bengal pack (its neighbours, weather places and charter seeds) is
  `docs/region-packs/bengal.json`, for a Bengal site's configuration.
- **Feature switches inside the screens** (`src/site/prune.js`): in the reader's app, the
  control room, every desk and the e-paper, a link to a switched-off page, a quick link to its
  screen (data-jump) and a button marked `data-feature` (the Content Library buttons) are taken
  out as they are drawn; the Overview leaves out alert subscribers and discussions when those are
  off.
- **The wire desk writes the site's languages**: its main language is the story's own text and
  the others its translations; a source in the main language becomes a full report. The TV, the
  e-paper, the share card and the Desk Brief take the stories in the site's main language, and the
  AVO desk leaves out the desks whose beat is entertainment or lifestyle (not desks by name).
- **"24×7"** is gone; the share cards and the channel ID use the site's tagline and city.
- **Dates and numbers** use the site's country (`localeOf`: en-NG, bn-IN…), not India's.
- **The Bengali calendar** (বঙ্গাব্দ) shows only on a site that publishes in Bengali.
- **The on-air language** is the site's main language (Bengali, English or Hindi; any other main
  language goes on air in English): `src/site/onair.js`. Every phrase on air is written once in
  Bengali in the code and looked up in `src/site/onair-words.js` for English and Hindi; a test fails
  the build if one is missing. It covers the TV graphics and straps, the segment names, the clock,
  dates and digits, the weather words, the market boards, the newsreaders (their voices,
  `<lang>-Chirp3-HD-…`, and their links), the AVO files, the explainers (written, voiced and drawn
  in it), the OAP desk's samples, the "up next" video lines, picture credits, on-this-day (from
  Wikipedia in that language), the owner's Desk Brief and Telegram messages, reader alerts, the
  studio guest's consent, and the e-paper, which is now made in the main language and translated
  into the others. The Bengali calendar shows on air only when the on-air language is Bengali, and
  readers are offered only the languages the site publishes in.
- **The share pictures** are the site's own: `/og-image.jpg` (the fallback for any share) is
  drawn by the Worker from the site's logo, name, tagline and colours with the headless browser
  and kept in D1, drawn again when any of them changes; the site card and the e-paper card take
  the site's colours and main language, and the e-paper card shows the site's own editions.
- **The market board** is its own feature (`markets`) and follows the site's
  exchange (`site.market`, `src/site/exchanges.js`): presets for India (Nifty 50, Sensex, rupee),
  the United States (S&P 500, Dow 30, dollar) and the United Kingdom (FTSE 100, pound), each with
  its own hours in its own time zone; any other country gets the world board in its own currency
  (Lagos Live: the naira, with gold and crude in naira per ounce and per barrel). A site can
  change any part: indices, stocks, currency, the currencies shown against it, hours. Readers get
  it as the Markets page (`/markets`); a site with a TV channel also gets it on air.
- **The story map** shows any site's own country by its states or provinces
  (`public/tv/regions/<country>.json`, 240 countries from Natural Earth with the lakes cut out,
  made by `scripts/make-region-maps.mjs`; India keeps its hand-checked file). A country with very
  many small units (the United Kingdom) is drawn by its regions; the names come in English, Bengali
  and Hindi where Natural Earth has them, and never sit on top of each other.
- **The daily magazine** (`magazine`, `src/magazine.js`, ported from Raisina Wire): one issue a
  day at the site's chosen time in its own time zone and languages. The cron drafts it four hours
  before from the stories sent to the newsprint and the day's news, desk by desk; the editor
  chooses the cover story and writes the cover lines on the Magazine desk (`/magdesk`); at its
  time it goes out, approved or not. Readers get the cover with the site's name as the masthead,
  the contents and past issues (`/magazine`). Wire stories go in without pictures.
- **Editions** (`editions`): long reads as their own story kind ("Edition (long read)" on the
  Stories desk), listed at `/editions` with the latest as the lead, in the sitemap, and with a
  subscribe button when the site gives a newsletter link (`site.social.newsletter`). A single
  edition is an ordinary story page, so links to it work with the feature off.
- **The Editorial Charter** starts neutral; a site seeds its facts and corrections in
  `site.charter`.

Checked: the app builds; the Worker bundles with exactly one site slot; the demo site and a test
customer ("Lagos Live": green palette, other fonts, English only, its own desks) both render with
no Rashtrix or Raisina Wire text on the home, desk, about, legal, watch and e-paper pages. With
Bengali, Hindi and English as the main language in turn, the TV, the e-paper and the OAP desk show
their words in that language only (Lagos Live: no Bengali or Hindi anywhere).

## Left to do

The brand guard's baseline is empty, and a test fails the build if Kolkata, West Bengal, Probashi
or "24×7" comes back into the engine's code. Left:

1. **Rashtrix's own assets** (its brand film, Bengali house style, YouTube handle, Wix blog) move
   into its site configuration and its own storage when it moves onto OnAir (Phase 5).
2. **More on-air languages**: a site whose main language is not Bengali, English or Hindi goes on
   air in English until its words are added to `src/site/onair-words.js` (one column a language).
