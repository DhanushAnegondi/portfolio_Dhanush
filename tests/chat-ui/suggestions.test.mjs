import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { KB_TEXT } from "../../lib/kb.generated.js";
import { DEFAULT_SUGGESTIONS, normalizeSuggestions } from "../../lib/chat-ui/suggestions.js";

// Entities are read from kb/ here, not typed from the suggestion list under test.
const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const projects = readdirSync(new URL("../../kb/projects", import.meta.url))
  .filter((f) => f.endsWith(".md") && !f.startsWith("_"))
  .map((f) => read(`kb/projects/${f}`).match(/^# (.+)$/m)[1].split(/ \(|:|,/)[0].trim());
const tools = [...read("kb/skills.md").matchAll(/^\| ([^|]+?) \| (?:production|learning) \|/gm)].map((m) => m[1]);
// The current role is confidential: its entity is the role file itself ("current role"), never a company name.
const employers = ["current role", "Cognizant", "Rocket", "Indiana University"];
const ENTITIES = [...projects, ...tools, ...employers].filter((e) => e.length >= 3);

const has = (text, entity) => new RegExp(`(^|[^\\w])${entity.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\w])`, "i").test(text);
const named = (s) => ENTITIES.filter((e) => has(s, e));

test("the entity source is real: projects, tools and employers all read from kb", () => {
  assert.ok(projects.length >= 6, projects.join());
  assert.ok(tools.length >= 20, String(tools.length));
  for (const e of [...projects, ...employers]) assert.ok(KB_TEXT.toLowerCase().includes(e.toLowerCase()), e);
});

test("every default suggestion names a project, employer or tool that kb holds", () => {
  assert.ok(DEFAULT_SUGGESTIONS.length >= 3 && DEFAULT_SUGGESTIONS.length <= 4);
  for (const s of DEFAULT_SUGGESTIONS) {
    const hits = named(s);
    assert.ok(hits.length > 0, `no kb entity in: ${s}`);
    for (const h of hits) assert.ok(KB_TEXT.toLowerCase().includes(h.toLowerCase()), h);
  }
});

test("the entity check rejects a generic question (guards the checker)", () => {
  assert.deepEqual(named("What are his strongest skills?"), []);
  assert.deepEqual(named("Tell me about his projects."), []);
});

test("default suggestions are short questions, no digits, within the 500-char cap", () => {
  for (const s of DEFAULT_SUGGESTIONS) {
    assert.ok(s.endsWith("?") && s.length <= 60 && !/\d/.test(s), s);
  }
  assert.equal(new Set(DEFAULT_SUGGESTIONS).size, DEFAULT_SUGGESTIONS.length);
});

test("API suggestions are used when present: strings only, trimmed, deduped, at most 3", () => {
  assert.deepEqual(normalizeSuggestions([" A? ", "B?", "A?", "C?", "D?"]), ["A?", "B?", "C?"]);
  assert.deepEqual(normalizeSuggestions(["ok?", 5, null, "", "   ", { x: 1 }]), ["ok?"]);
});

test("missing or malformed API suggestions give an empty list, never the defaults", () => {
  for (const bad of [undefined, null, "x", 3, {}]) assert.deepEqual(normalizeSuggestions(bad), []);
});

test("an API suggestion over the 500-char cap is dropped", () => {
  assert.deepEqual(normalizeSuggestions(["x".repeat(501), "fine?"]), ["fine?"]);
});
