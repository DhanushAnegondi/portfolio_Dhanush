// V19: content/rotation.json honesty. Until the owner supplies tracks every row is a marked placeholder
// and carries no taste claim (D19); a real row needs a Spotify track URL.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const rows = JSON.parse(readFileSync(new URL("../../content/rotation.json", import.meta.url), "utf8"));

test("three rows with the D19 fields", () => {
  assert.equal(rows.length, 3);
  for (const r of rows) {
    assert.deepEqual(Object.keys(r).sort(), ["artist", "cover", "placeholder", "title", "url"]);
    assert.equal(typeof r.title, "string");
    assert.equal(typeof r.artist, "string");
    assert.equal(typeof r.placeholder, "boolean");
  }
});

test("every row is a placeholder or a real Spotify track URL", () => {
  for (const r of rows) {
    if (r.placeholder) {
      assert.equal(r.url, null, "a placeholder has no link");
      assert.equal(r.cover, null);
      assert.match(r.title, /placeholder/i, "a placeholder says so in its title");
    } else {
      assert.match(r.url, /^https:\/\/open\.spotify\.com\/track\/[A-Za-z0-9]+/);
    }
  }
});
