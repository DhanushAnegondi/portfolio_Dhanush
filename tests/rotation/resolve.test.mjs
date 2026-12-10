// V19: scripts/resolve-rotation-covers.mjs. With placeholders it does nothing and says so; with real
// rows it asks Spotify's public oEmbed (no key) for each URL and stores the thumbnail.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolveCovers } from "../../scripts/resolve-rotation-covers.mjs";

const script = new URL("../../scripts/resolve-rotation-covers.mjs", import.meta.url);
const json = new URL("../../content/rotation.json", import.meta.url);

test("with placeholder rows the CLI changes nothing and says so", () => {
  const before = readFileSync(json, "utf8");
  const r = spawnSync(process.execPath, [script.pathname.replace(/^\/([A-Za-z]:)/, "$1")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /placeholder/i);
  assert.match(r.stdout, /nothing to resolve/i);
  assert.equal(readFileSync(json, "utf8"), before);
});

const row = (n, extra = {}) => ({ title: `t${n}`, artist: `a${n}`, url: `https://open.spotify.com/track/x${n}`, cover: null, placeholder: false, ...extra });

test("placeholder rows are never fetched", async () => {
  const calls = [];
  const out = await resolveCovers([{ title: "Placeholder", artist: "x", url: null, cover: null, placeholder: true }], async (u) => {
    calls.push(u);
    return { ok: true, json: async () => ({ thumbnail_url: "https://i.scdn.co/image/z" }) };
  });
  assert.equal(calls.length, 0);
  assert.equal(out.changed, false);
});

test("real rows without a cover get the oEmbed thumbnail; existing covers are kept", async () => {
  const calls = [];
  const fetchFn = async (u) => {
    calls.push(u);
    return { ok: true, json: async () => ({ thumbnail_url: "https://i.scdn.co/image/abc" }) };
  };
  const out = await resolveCovers([row(1), row(2, { cover: "https://i.scdn.co/image/keep" })], fetchFn);
  assert.equal(calls.length, 1);
  assert.equal(calls[0], "https://open.spotify.com/oembed?url=" + encodeURIComponent("https://open.spotify.com/track/x1"));
  assert.equal(out.rows[0].cover, "https://i.scdn.co/image/abc");
  assert.equal(out.rows[1].cover, "https://i.scdn.co/image/keep");
  assert.equal(out.changed, true);
});

test("a failed lookup leaves the cover null", async () => {
  const out = await resolveCovers([row(1)], async () => ({ ok: false, json: async () => ({}) }));
  assert.equal(out.rows[0].cover, null);
  assert.equal(out.changed, false);
});
