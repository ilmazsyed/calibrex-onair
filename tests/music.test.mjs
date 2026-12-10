// The channel's own music: only uploaded clips are accepted, each kind of music by name, and the
// tracks on air are kept from the Content Library's housekeeping.
import test from "node:test";
import assert from "node:assert/strict";
import { saveMusic, musicOf, MUSIC_SLOTS } from "../src/music.js";

function fakeEnv() {
  const settings = new Map(), kept = [];
  const DB = { prepare(sql) { return { bind(...a) { return {
    run: async () => { if (sql.startsWith("INSERT INTO settings")) settings.set("tv:music", a[0]); if (sql.startsWith("UPDATE clips SET keep=1")) kept.push(a[0]); return {}; },
    first: async () => null }; }, first: async () => settings.has("tv:music") ? { value: settings.get("tv:music") } : null }; } };
  return { env: { DB }, kept };
}

test("music: uploaded clips only, known kinds only, kept on save", async () => {
  const { env, kept } = fakeEnv();
  const m = await saveMusic(env, { tracks: { all: "/clips/a/bed.mp3", ident: "/clips/b/id.m4a", avo: "https://evil.example/x.mp3", bulletin: "/clips/../etc", nope: "/clips/c.mp3" }, level: 500 });
  assert.deepEqual(m.tracks, { all: "/clips/a/bed.mp3", ident: "/clips/b/id.m4a" });
  assert.equal(m.level, 120);
  assert.deepEqual(kept.sort(), ["clips/a/bed.mp3", "clips/b/id.m4a"]);
  assert.deepEqual(await musicOf(env), m);
  assert.ok(MUSIC_SLOTS.includes("breaking") && MUSIC_SLOTS.includes("stinger"));
});

test("music: nothing saved plays the built-in music", async () => {
  const { env } = fakeEnv();
  assert.deepEqual(await musicOf(env), { tracks: {}, level: 80 });
});
