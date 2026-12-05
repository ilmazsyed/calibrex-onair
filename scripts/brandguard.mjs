// Brand guard: no customer app may carry the marks of Rashtrix or Raisina Wire (names, logo,
// founder, tagline, house colours, addresses). Calibrex OnAir builds other people's apps from
// this core, so the core itself must be brand-free.
//
//   node scripts/brandguard.mjs           check (runs before every build)
//   node scripts/brandguard.mjs --list    show every remaining mark, file by file
//   node scripts/brandguard.mjs --update  lower the baseline after removing marks
//
// The core still holds marks from the code it grew out of. They are counted per file in
// scripts/brandguard-baseline.json, and the count may only go down: a file that gains a mark,
// or a new file with one, fails the build. Phase 1 is finished when the baseline is empty.
// Once the baseline is empty, any mark fails the build.

import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const BASELINE = join(ROOT, "scripts/brandguard-baseline.json");

export const MARKS = [
  /rashtrix/gi, /রাষ্ট্রিক্স/g, /राष्ट्रिक्स/g, /raisina/gi, /রাইসিনা/g, /रायसीना/g,
  /ilmaz/gi, /দেশ প্রথম/g, /বলিদান পরম ধর্ম/g,
  /#aa0404\b/gi, /#a43f44\b/gi, /#d4a017\b/gi, /rgba?\(\s*170\s*,\s*4\s*,\s*4\b/g, /rgba?\(\s*212\s*,\s*160\s*,\s*23\b/g, /rgba?\(\s*164\s*,\s*63\s*,\s*68\b/g,
  /\bAnandabazar\b/gi, /\bThe Wall\b/g
];

const SKIP_DIRS = new Set(["node_modules", "dist", "dist-console", ".git", ".wrangler"]);
// This file, the baseline and the tests (which check the marks are absent) name the marks on purpose;
// the OnAir docs describe where the core came from.
// The OnAir product page shows the two newsrooms that run on OnAir as case studies; it is
// Calibrex's own page and never part of a customer's app.
const SKIP_DIR_PREFIXES = ["tests/", "console/landing/"];
const SKIP_FILES = new Set(["scripts/brandguard.mjs", "scripts/brandguard-baseline.json", ".github/workflows/build-check.yml", "README.md", "CLAUDE.md", "docs/ONAIR.md", "docs/PHASE1.md", "console/index.html"]);
const TEXT = /\.(m?js|css|html|json|webmanifest|toml|sql|md|txt|sh|yml|yaml|svg|_headers)$|(^|\/)(Caddyfile|Dockerfile|_headers)$/;

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    if (SKIP_DIRS.has(name)) return [];
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

export function scan() {
  const counts = {}, lines = {};
  for (const abs of walk(ROOT)) {
    const file = relative(ROOT, abs).split("\\").join("/");
    if (SKIP_FILES.has(file) || SKIP_DIR_PREFIXES.some(p => file.startsWith(p)) || !TEXT.test(file)) continue;
    const text = readFileSync(abs, "utf8");
    let n = 0;
    for (const re of MARKS) n += (text.match(re) || []).length;
    if (!n) continue;
    counts[file] = n;
    lines[file] = text.split("\n").flatMap((l, i) => (MARKS.some(re => { re.lastIndex = 0; return re.test(l); }) ? [`${i + 1}: ${l.trim().slice(0, 140)}`] : []));
  }
  return { counts, lines };
}

const arg = process.argv[2];
const { counts, lines } = scan();
const total = Object.values(counts).reduce((a, b) => a + b, 0);

if (arg === "--list") {
  for (const f of Object.keys(counts).sort((a, b) => counts[b] - counts[a])) {
    console.log(`\n${f} (${counts[f]})`);
    for (const l of lines[f]) console.log("  " + l);
  }
  console.log(`\n${total} marks in ${Object.keys(counts).length} files.`);
} else {
  const base = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, "utf8")) : {};
  const worse = Object.entries(counts).filter(([f, n]) => n > (base[f] || 0));
  if (arg === "--update") {
    if (worse.length && !process.argv.includes("--force")) {
      console.error("Not updating: these files gained marks (fix them, or pass --force only when moving code):");
      for (const [f, n] of worse) console.error(`  ${f}: ${base[f] || 0} → ${n}`);
      process.exit(1);
    }
    writeFileSync(BASELINE, JSON.stringify(Object.fromEntries(Object.entries(counts).sort()), null, 2) + "\n");
    console.log(`Baseline: ${total} marks in ${Object.keys(counts).length} files.`);
  } else if (worse.length) {
    console.error("Brand guard: Rashtrix or Raisina Wire marks were added. Customer apps must never carry them.");
    for (const [f, n] of worse) {
      console.error(`  ${f}: ${base[f] || 0} → ${n}`);
      for (const l of lines[f]) console.error("      " + l);
    }
    console.error("Read the brand from the site configuration instead (src/site/).");
    process.exit(1);
  } else {
    const was = Object.values(base).reduce((a, b) => a + b, 0);
    console.log(`Brand guard: ${total} legacy marks left in ${Object.keys(counts).length} files${total < was ? ` (down from ${was}: run with --update)` : ""}.`);
  }
}
