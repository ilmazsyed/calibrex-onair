import test from "node:test";
import assert from "node:assert/strict";
import { readLead, handleLead, LEADS_URL } from "../console/lib/lead.js";

function fakeDb() {
  const rows = [];
  return {
    rows,
    prepare(sql) {
      return { bind: (...a) => ({
        first: async () => ({ n: rows.filter(r => r.email === a[0] && r.at > a[1]).length }),
        run: async () => { if (/INSERT/.test(sql)) rows.push({ email: a[0], at: a[1] }); }
      }) };
    }
  };
}
const req = (body, ip = "1.2.3.4") => new Request("https://x/api/lead", { method: "POST", headers: { "cf-connecting-ip": ip, "content-type": "application/json" }, body: JSON.stringify(body) });
const good = { name: "Ada", newsroom: "Morning Post", email: "ada@example.com", message: "We want a TV channel." };

test("readLead checks the form and marks it as an OnAir enquiry", () => {
  assert.equal(readLead({ ...good, name: "" }).error, "Please give your name.");
  assert.match(readLead({ ...good, email: "nope" }).error, /e-mail/);
  assert.ok(readLead({ ...good, website: "spam.example" }).spam);
  const { lead } = readLead({ ...good, name: "  Ada\u0007 " });
  assert.deepEqual(lead, { name: "Ada", company: "Morning Post", email: "ada@example.com", message: "We want a TV channel.", product: "Calibrex OnAir" });
});

test("handleLead forwards server to server, without an Origin, and limits tries per address", async () => {
  const db = fakeDb(), sent = [];
  const send = async (url, init) => { sent.push([url, init]); return new Response("{}", { status: 201 }); };
  const [s, out] = await handleLead(req(good), db, send);
  assert.equal(s, 200); assert.deepEqual(out, { ok: true });
  assert.equal(sent[0][0], LEADS_URL);
  assert.equal(sent[0][1].headers.origin, undefined);
  assert.equal(JSON.parse(sent[0][1].body).product, "Calibrex OnAir");
  for (let i = 0; i < 4; i++) await handleLead(req(good), db, send);
  assert.equal((await handleLead(req(good), db, send))[0], 429);
  assert.equal((await handleLead(req(good, "5.6.7.8"), db, send))[0], 200);
  // The honeypot is answered as if sent, and nothing goes out.
  const before = sent.length;
  assert.equal((await handleLead(req({ ...good, website: "x" }, "9.9.9.9"), db, send))[0], 200);
  assert.equal(sent.length, before);
  // A failure upstream is reported, not hidden.
  assert.equal((await handleLead(req(good, "7.7.7.7"), fakeDb(), async () => new Response("", { status: 500 })))[0], 502);
});
