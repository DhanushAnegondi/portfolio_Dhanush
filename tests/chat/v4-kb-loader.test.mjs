// v4 W2: lib/chat/kb.js loads KB_CORE and KB_CHUNKS when the build has them; an older build still works.
import test from "node:test";
import assert from "node:assert/strict";
import { loadKb } from "../../lib/chat/kb.js";

const chunk = (slug) => ({ id: `${slug}#summary`, slug, role: "projects", title: "T", tags: ["x"], text: "T\ntags: x\n## Summary\nBody." });
const load = (mod) => loadKb(async () => mod, { fresh: true });

test("a v4 build: text, core, chunks, hash and projects", async () => {
  const kb = await load({ KB_TEXT: "core and stories", KB_CORE: "core", KB_CHUNKS: [chunk("a"), chunk("b")], KB_HASH: "h", PROJECT_NAMES: ["P"] });
  assert.equal(kb.text, "core and stories");
  assert.equal(kb.core, "core");
  assert.deepEqual(kb.chunks.map((c) => c.slug), ["a", "b"]);
  assert.equal(kb.hash, "h");
  assert.deepEqual(kb.projects, ["P"]);
});

test("an older build (KB_TEXT only) loads without core or chunks", async () => {
  const kb = await load({ KB_TEXT: "all text", KB_HASH: "h" });
  assert.equal(kb.text, "all text");
  assert.equal(kb.core, undefined);
  assert.equal(kb.chunks, undefined);
});

test("an empty core and an empty chunk list are left out; malformed chunks are dropped", async () => {
  const empty = await load({ KB_TEXT: "t", KB_CORE: "  ", KB_CHUNKS: [], KB_HASH: "h" });
  assert.equal(empty.core, undefined);
  assert.equal(empty.chunks, undefined);
  const mixed = await load({ KB_TEXT: "t", KB_CHUNKS: [chunk("ok"), null, { slug: "no-text" }, { ...chunk("bad"), tags: "x" }, "str"], KB_HASH: "h" });
  assert.deepEqual(mixed.chunks.map((c) => c.slug), ["ok"]);
});

test("a build with no KB_TEXT is still a missing KB", async () => {
  assert.equal(await load({ KB_CORE: "core", KB_CHUNKS: [chunk("a")] }), null);
});
