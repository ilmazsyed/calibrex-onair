// The core's own rules.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
const root = new URL("../", import.meta.url).pathname;

test("migration numbers are unique (the runner knows a migration by its number)", () => {
  const nums = readdirSync(root + "migrations").filter(f => f.endsWith(".sql")).map(f => f.slice(0, 4));
  assert.ok(nums.every(n => /^\d{4}$/.test(n)));
  assert.equal(new Set(nums).size, nums.length);
});

test("the brand guard's baseline is empty: no mark may come back", () => {
  assert.deepEqual(JSON.parse(readFileSync(root + "scripts/brandguard-baseline.json", "utf8")), {});
});
