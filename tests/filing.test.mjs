// The wire desk's filing (src/site/filing.js) and house style (src/site/writing.js).
import test from "node:test";
import assert from "node:assert/strict";
import { resolveDesks } from "../src/site/desks.js";
import { filingModel } from "../src/site/filing.js";
import { writingStyle, writingStyles, DEFAULT_WRITING } from "../src/site/writing.js";

const BENGAL = resolveDesks(["kolkata", "west-bengal", "india", "probashi-bangali", "world", "entertainment", "sport", "lifestyle"].map(slug => ({ slug })));
const bengal = filingModel(BENGAL, { region: { country: "IN" } });
const story = (place, scope, beat = "news", en = "", extra = {}) => ({ place, scope, beat, en: { title: en }, bn: { title: "" }, ...extra });

test("Bengal desks: stories are filed by place and scope", () => {
  const f = bengal.deskFor;
  assert.equal(f(story({ city: "Howrah", state: "West Bengal", country: "India" }, "city")), "Kolkata");
  assert.equal(f(story({ city: "Kolkata", state: "West Bengal", country: "India" }, "state", "news", "Chief minister announces scheme")), "West Bengal");
  assert.equal(f(story({ city: "Kolkata", state: "West Bengal", country: "India" }, "state", "news", "Fire in a market")), "Kolkata");
  assert.equal(f(story({ city: "Siliguri", state: "West Bengal", country: "India" }, "city")), "West Bengal");
  assert.equal(f(story({ city: "Patna", state: "Bihar", country: "India" }, "state")), "India");
  assert.equal(f(story({ state: "Bihar" }, "state")), "India");
  assert.equal(f(story({ city: "Dhaka", country: "Bangladesh" }, "international")), "World");
  assert.equal(f(story({ state: "West Bengal", country: "India" }, "state", "news", "Fire in New Town")), "Kolkata");
  assert.equal(f(story({ city: "London", country: "United Kingdom" }, "diaspora")), "Probashi Bangali");
  assert.equal(f(story({ city: "London", country: "United Kingdom" }, "diaspora", "sports")), "Sports");
  assert.equal(f(story({ city: "Mumbai", country: "India" }, "national", "entertainment")), "Entertainment");
  assert.equal(f(story({}, "national", "news", "", { desk: "India" })), "India");
  assert.equal(f(story({}, "national", "news")), null);
});

test("Bengal desks: the diaspora desk's own sources", () => {
  const d = bengal.desk("Probashi Bangali");
  assert.ok(bengal.admits("Probashi Bangali", "Durga Puja in London draws thousands of Bengalis"));
  assert.ok(bengal.admits("Probashi Bangali", "New visa rules for Indian students in Canada"));
  assert.ok(!bengal.admits("Probashi Bangali", "Man of Indian origin jailed for fraud"));
  assert.ok(bengal.admits("World", "anything"));
  assert.ok(bengal.belongs(d, story({ city: "Toronto", country: "Canada" }, "diaspora")));
  assert.ok(!bengal.belongs(d, story({ city: "Toronto", country: "Canada" }, "international")));
  assert.match(bengal.deskNote(d), /not for the Probashi Bangali desk/);
});

test("A customer's own desks: city, region, country and abroad", () => {
  const desks = resolveDesks([
    { slug: "lagos", name: { en: "Lagos" }, level: "city", within: "south-west", keywords: ["Lagos", "Ikeja", "Lekki"] },
    { slug: "south-west", name: { en: "South West" }, level: "region", within: "nigeria", area: ["Lagos State", "Ogun", "Oyo"], keywords: ["Ogun", "Oyo", "Ibadan"] },
    { slug: "nigeria", name: { en: "Nigeria" }, level: "country", area: ["Nigeria"], keywords: ["Abuja", "Kano", "Nigeria"] },
    { slug: "africa", name: { en: "Africa and the World" } },
    { slug: "sport", preset: "sport" }
  ]);
  const m = filingModel(desks, { region: { country: "NG" } });
  assert.equal(m.fallback, "Africa and the World");
  assert.deepEqual(m.beats, ["sports"]);
  assert.ok(!m.scopes.includes("diaspora"));
  assert.match(m.prompt, /outside Nigeria/);
  assert.match(m.prompt, /"Lagos"/);
  assert.doesNotMatch(m.prompt, /Kolkata|Bengal/);
  const f = m.deskFor;
  assert.equal(f(story({ city: "Ikeja", state: "Lagos State", country: "Nigeria" }, "city")), "Lagos");
  assert.equal(f(story({ city: "Ikeja", state: "Lagos State", country: "Nigeria" }, "state", "news", "Governor signs budget")), "South West");
  assert.equal(f(story({ city: "Abeokuta", state: "Ogun", country: "Nigeria" }, "state")), "South West");
  assert.equal(f(story({ city: "Kano", state: "Kano", country: "Nigeria" }, "state")), "Nigeria");
  assert.equal(f(story({ city: "Accra", country: "Ghana" }, "international")), "Africa and the World");
  assert.equal(f(story({ city: "Accra", country: "Ghana" }, "international", "sports")), "Sports");
});

test("House style: the site's own, or a plain default that names no publication", () => {
  for (const t of Object.values(DEFAULT_WRITING)) assert.doesNotMatch(t, /Anandabazar|The Wall|Kolkata|কলকাতা/);
  assert.equal(writingStyle({}, "bn"), DEFAULT_WRITING.bn);
  assert.match(writingStyle({ writing: { en: ["Use British spelling.", "Say 'said', not 'stated'."] } }, "en"), /English house style[\s\S]*- Use British spelling\./);
  assert.match(writingStyle({ writing: { bn: "সাধু ভাষা নয়।" } }, "bn"), /^Bengali house style \(follow strictly\):\nসাধু ভাষা নয়।$/);
  assert.equal(writingStyles({}).split("\n\n").length, 3);
});
