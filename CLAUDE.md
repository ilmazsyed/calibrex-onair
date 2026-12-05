# Calibrex OnAir: notes for Claude

This repository is the core of Calibrex OnAir: the one news and TV app every OnAir customer runs,
built in each customer's own Cloudflare account from their site configuration. Read `README.md`,
`docs/ONAIR.md` (the design) and `docs/PHASE1.md` (status) before working.

- **Never put a brand in the core.** No Rashtrix or Raisina Wire marks: names, logo, founder,
  tagline, house colours, addresses, house writing style. Read everything brand-like from the site
  (`src/site/`). The brand guard (`scripts/brandguard.mjs`) fails the build if a file gains a mark;
  lower the baseline (`--update`) whenever you remove some.
- Colours in CSS are the site's variables (`--red` = primary, `--maroon` = secondary,
  `--gold` = accent, `--red-rgb` etc. for transparency, `--serif`, `--sans`, `--display`).
- Interface text is written in English in the code and needs an entry in `src/i18n/bn.js` and
  `hi.js`. Site names are `{name}`, `{short}`, `{tv}`, `{shorts}` in the dictionaries and
  `BRAND_EN` in the code.
- Any Bengali written here (interface text, templates) is standard চলিত বাংলা in short plain
  sentences with Bengali digits. A customer's own house style comes from `site.writing`.
- A customer's uploaded logo is always shown whole, never cropped or redrawn.
- Wire rewrites and briefs never carry photos and never show their sources to readers.
- Every feature must be switchable from `site.features`.
- `npm test`, `npm run build` and the Worker dry-run must pass; CI ("Site builds") runs them.
