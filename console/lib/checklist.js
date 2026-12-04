// What a customer's app needs before it can be built: the site, the Cloudflare connection and the
// keys its features use. Pure: the console's API and its pages both use it.

import { DEFAULT_SITE, mergeSite, validateSite, featureOn } from "../../src/site/config.js";
import { tokenPermissions } from "./cf.js";

// Every secret the core reads, with who supplies it and how. `need(site)` says when it is needed;
// the rest are optional extras. Links are to the free consoles where each key is made.
export const KEYS = {
  ADMIN_PASSWORD: { label: "Control-room admin password", who: "Calibrex", need: () => true,
    how: "The password of the app's built-in admin account (the ADMIN_EMAIL address). Calibrex sets it and gives it to the customer's editor in person. At least 12 characters." },
  GEMINI_API_KEY: { label: "Google AI Studio key (Gemini)", who: "customer", need: s => featureOn(s, "wire") || featureOn(s, "briefs"),
    how: "1. Sign in at aistudio.google.com with the newsroom's Google account.\n2. Choose “Get API key”, then “Create API key”.\n3. Copy the key and send it to Calibrex. The free tier is enough; do not add billing." },
  YOUTUBE_API_KEY: { label: "YouTube Data API key", who: "customer", need: s => featureOn(s, "tvHorizontal") || featureOn(s, "tvVertical"),
    how: "1. Open console.cloud.google.com and create a project (e.g. “Newsroom TV”).\n2. APIs & Services → Library → “YouTube Data API v3” → Enable.\n3. APIs & Services → Credentials → Create credentials → API key.\n4. Restrict the key to the YouTube Data API v3 and send it to Calibrex. Free quota: 10,000 units a day." },
  GOOGLE_TTS_API_KEY: { label: "Google Cloud Text-to-Speech key", who: "customer", need: s => featureOn(s, "listen"),
    how: "1. In the same Google Cloud project, enable “Cloud Text-to-Speech API”.\n2. Create an API key restricted to it and send it to Calibrex. The free tier covers about a million characters a month." },
  CALLS_APP_ID: { label: "Cloudflare Realtime app ID", who: "customer", need: s => featureOn(s, "studio"),
    how: "1. In the Cloudflare dashboard: Realtime → Serverless SFU → Create application.\n2. Send Calibrex the App ID." },
  CALLS_APP_SECRET: { label: "Cloudflare Realtime app secret", who: "customer", need: s => featureOn(s, "studio"),
    how: "The secret shown with the App ID when the Realtime application is created." },
  TURN_KEY_ID: { label: "Cloudflare TURN key ID (optional)", who: "customer", need: () => false,
    how: "Realtime → TURN Server → Create. Helps studio guests on strict networks connect." },
  TURN_KEY_TOKEN: { label: "Cloudflare TURN key token (optional)", who: "customer", need: () => false,
    how: "The API token shown with the TURN key ID." },
  TELEGRAM_BOT_TOKEN: { label: "Telegram bot token (optional)", who: "customer", need: () => false,
    how: "From @BotFather in Telegram: /newbot. Sends the owner's daily brief." },
  FB_PAGE_TOKEN: { label: "Facebook Page token (optional)", who: "customer", need: () => false,
    how: "A long-lived Page access token from Meta for Developers, for posting stories to the newsroom's Page." },
  NRCS_PASSWORD: { label: "Newsroom system password (optional)", who: "customer", need: () => false,
    how: "Only if the newsroom connects an NRCS (NRCS_URL and NRCS_USERNAME in the settings)." }
};
export const keysFor = site => Object.entries(KEYS).filter(([, k]) => k.need(site)).map(([name]) => name);

// The settings that become the Worker's plain variables (not secrets).
export const SETTINGS = {
  workerName: "The Worker's name in the customer's account (lowercase letters, digits, hyphens)",
  adminEmail: "The control room's admin e-mail (ADMIN_EMAIL)",
  domain: "The app's own domain, e.g. news.example.com (empty: the workers.dev address)",
  youtubeChannel: "The newsroom's YouTube channel ID (YOUTUBE_CHANNEL), if it has one",
  wixSite: "A Wix blog to import from (WIX_SITE), if any"
};
export function settingsErrors(s = {}) {
  const e = [];
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(s.workerName || "")) e.push("workerName: 3–63 lowercase letters, digits or hyphens");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.adminEmail || "")) e.push("adminEmail: an e-mail address");
  if (s.domain && !/^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(s.domain)) e.push("domain: a host name such as news.example.com");
  if (s.youtubeChannel && !/^UC[\w-]{22}$/.test(s.youtubeChannel)) e.push("youtubeChannel: a channel ID (UC followed by 22 characters)");
  if (s.wixSite && !/^https:\/\/[\w.-]+(\/[\w.-]*)*$/.test(s.wixSite)) e.push("wixSite: an https address");
  return e;
}

// The checklist: one row per thing, each { key, label, done, detail, who }.
export function checklist({ config, settings, connection, secrets = {} }) {
  const site = mergeSite(DEFAULT_SITE, config || {}), rows = [];
  const row = (key, label, done, detail, who = "Calibrex") => rows.push({ key, label, done: !!done, detail, who });
  const siteErr = validateSite(site);
  row("site", "Site configuration complete", config && !siteErr.length, siteErr.length ? siteErr.slice(0, 3).join("; ") : "Name, look, desks, languages and features are set.");
  row("logo", "Logo uploaded", !!site.logo, site.logo ? "The customer's own logo." : "Without one the app draws a wordmark from the name. Upload the full logo, never a crop.", "customer");
  const setErr = settingsErrors(settings);
  row("settings", "Deployment settings", !setErr.length, setErr.length ? setErr.join("; ") : `Worker “${settings.workerName}”${settings.domain ? ` on ${settings.domain}` : " on workers.dev"}.`);
  row("account", "The customer's Cloudflare account", !!connection?.account_id, connection?.account_id ? `Account ${connection.account_id}.` : "The customer signs up at dash.cloudflare.com (free plan) and sends the Account ID (shown on the account's home page, right-hand side).", "customer");
  const perms = tokenPermissions(site, settings?.domain).map(p => `${p[0]} › ${p[1]} › ${p[2]}`).join(", ");
  const ok = connection?.checks_ok;
  row("token", "API token connected and checked", ok, ok ? `Checked ${String(connection.verified_at || "").slice(0, 16).replace("T", " ")}.` : `The customer creates a token at dash.cloudflare.com/profile/api-tokens → Create Token → Custom token, with: ${perms}; Account Resources: their account. Calibrex enters it on the Connect page.`, "customer");
  for (const name of keysFor(site)) row(`key:${name}`, KEYS[name].label, !!secrets[name], secrets[name] ? `Stored (${secrets[name]}).` : KEYS[name].how.split("\n")[0], KEYS[name].who);
  return { rows, ready: rows.every(r => r.done || r.key === "logo") };
}
