// The OnAir console's own logic: the vault, sign-in, the checklist, the Connect checks against a
// fake Cloudflare, and a new customer's starting site.
import test from "node:test";
import assert from "node:assert/strict";
import { seal, open, hintOf } from "../console/lib/vault.js";
import { hashPassword, checkPassword, passwordProblem, same } from "../console/lib/auth.js";
import { checklist, keysFor, settingsErrors, KEYS } from "../console/lib/checklist.js";
import { connectionChecks, checksPass, tokenPermissions } from "../console/lib/cf.js";
import { startingSite } from "../console/lib/sites.js";
import { validateSite, mergeSite, DEFAULT_SITE } from "../src/site/config.js";

const KEY = Buffer.alloc(32, 7).toString("base64");

test("the vault seals values to their place", async () => {
  const s = await seal(KEY, "secret-token-value", "lagos:__cloudflare");
  assert.notEqual(s.enc, "secret-token-value");
  assert.equal(await open(KEY, s, "lagos:__cloudflare"), "secret-token-value");
  await assert.rejects(open(KEY, s, "other:__cloudflare"));          // moved to another customer
  await assert.rejects(open(Buffer.alloc(32, 8).toString("base64"), s, "lagos:__cloudflare"));
  await assert.rejects(seal("", "x", "p"));
  assert.equal(hintOf("abcdefghijkl1234"), "…1234");
  assert.equal(hintOf("short"), "set");
});

test("passwords are hashed and checked", async () => {
  const { hash, salt } = await hashPassword("a-long-test-password");
  assert.ok(await checkPassword("a-long-test-password", { pw_hash: hash, pw_salt: salt }));
  assert.ok(!(await checkPassword("a-long-test-passwore", { pw_hash: hash, pw_salt: salt })));
  assert.ok(passwordProblem("short"));
  assert.equal(passwordProblem("twelve chars!"), "");
  assert.ok(same("abc", "abc") && !same("abc", "abd") && !same("abc", "abcd"));
});

test("a new customer starts from a valid site with none of the demo's words", () => {
  const site = startingSite("Lagos Live", "publishing", "lagos-live");
  assert.deepEqual(validateSite(site), []);
  assert.equal(site.name.en, "Lagos Live");
  assert.equal(site.name.bn, "");
  assert.ok(!site.desks.some(d => /india/i.test(d.name.en)));
  assert.equal(site.features.tvHorizontal, false);
  assert.equal(site.features.wire, true);
  assert.equal(startingSite("X", "tv").features.tvHorizontal, true);
});

test("the checklist follows the features and what is stored", () => {
  const site = startingSite("Lagos Live", "publishing", "lagos-live");
  assert.deepEqual(keysFor(site).sort(), ["ADMIN_PASSWORD", "GEMINI_API_KEY", "GOOGLE_TTS_API_KEY"]);
  assert.ok(keysFor(startingSite("X", "tv")).includes("YOUTUBE_API_KEY"));
  const settings = { workerName: "lagos-live", adminEmail: "ed@example.com" };
  let cl = checklist({ config: site, settings, connection: null, secrets: {} });
  assert.equal(cl.ready, false);
  assert.ok(cl.rows.find(r => r.key === "token").detail.includes("Workers Scripts › Edit"));
  cl = checklist({ config: site, settings, connection: { account_id: "a".repeat(32), checks_ok: true, verified_at: "2026-12-04T10:00:00Z" }, secrets: { ADMIN_PASSWORD: "set", GEMINI_API_KEY: "…1234", GOOGLE_TTS_API_KEY: "…5678" } });
  assert.equal(cl.ready, true);   // (the logo is optional: the app draws a wordmark)
  assert.deepEqual(settingsErrors(settings), []);
  assert.ok(settingsErrors({ workerName: "Bad Name", adminEmail: "x" }).length === 2);
  assert.ok(settingsErrors({ ...settings, domain: "news.example.com" }).length === 0);
  assert.ok(settingsErrors({ ...settings, domain: "http://x" }).length === 1);
  for (const k of Object.values(KEYS)) assert.ok(k.label && k.how && k.who);
});

// A fake Cloudflare: answers from a table of paths.
const fakeCf = routes => async (url, init) => {
  assert.equal(init.headers.authorization, "Bearer good-token");
  const path = url.replace("https://api.cloudflare.com/client/v4", "");
  const hit = Object.entries(routes).find(([k]) => path.startsWith(k));
  const [status, result] = hit ? hit[1] : [404, null];
  return new Response(JSON.stringify({ success: status < 400, result, errors: status < 400 ? [] : [{ message: "Forbidden" }] }), { status });
};
const A = "0123456789abcdef0123456789abcdef";
test("the Connect checks say what the token can and cannot do", async () => {
  const site = startingSite("X", "tv");
  const good = fakeCf({ [`/accounts/${A}/tokens/verify`]: [200, { status: "active" }], [`/accounts/${A}/workers/scripts`]: [200, []], [`/accounts/${A}/d1/database`]: [200, []],
    [`/accounts/${A}/workers/subdomain`]: [200, { subdomain: "lagos" }], [`/accounts/${A}`]: [200, { name: "Lagos Live" }] });
  let checks = await connectionChecks({ token: "good-token", accountId: A, site, fetch: good });
  assert.ok(checksPass(checks), JSON.stringify(checks));
  assert.equal(checks.find(c => c.key === "subdomain").detail, "lagos.workers.dev");
  const noD1 = fakeCf({ [`/accounts/${A}/tokens/verify`]: [200, { status: "active" }], [`/accounts/${A}/workers/scripts`]: [200, []], [`/accounts/${A}/d1/database`]: [403, null],
    [`/accounts/${A}/workers/subdomain`]: [200, {}], [`/accounts/${A}`]: [200, { name: "Lagos Live" }] });
  checks = await connectionChecks({ token: "good-token", accountId: A, site, fetch: noD1 });
  assert.ok(!checksPass(checks));
  assert.match(checks.find(c => c.key === "d1").detail, /D1: Edit/);
  assert.equal(checks.find(c => c.key === "subdomain").ok, "warn");
  checks = await connectionChecks({ token: "good-token", accountId: A, site, fetch: fakeCf({}) });
  assert.deepEqual(checks.map(c => c.key), ["token"]);
  assert.ok(tokenPermissions(site, "news.example.com").some(p => p[1] === "DNS"));
  assert.ok(tokenPermissions(mergeSite(DEFAULT_SITE, { features: { library: true } })).some(p => p[1] === "Workers R2 Storage"));
});
