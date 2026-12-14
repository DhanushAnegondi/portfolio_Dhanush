// V4-W4: Stack tooltips never show a company, employer or client name (owner 2026-12-14). The line shown is the
// company-free sentence of the kb/skills.md Where cell (lib/logos.js usageLine). Company names are derived from the
// kb/experience headings and the banned lists by this test, never typed here; planted names prove the check bites.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { BANNED_NAMES, KB_BANNED_NAMES, RETIRED_NAMES, CONFIDENTIAL_NAMES, fillBanned } from "../../lib/chat/banned.js";
import { foldedMatcher } from "../../lib/text/fold.js";

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const logos = () => import("../../lib/logos.js");
const home = () => import("../../lib/home/content.js");

const SKILL_ROWS = read("kb/skills.md")
  .split("\n")
  .map((l) => l.match(/^\|\s*(.+?)\s*\|\s*(production|learning)\s*\|\s*(.*?)\s*\|\s*$/))
  .filter(Boolean)
  .map((m) => ({ name: m[1], where: m[3] }));

// Employer and client names: the H1 of each kb/experience file, "<names> (<dates>)". Segments are split at commas,
// a "client " lead-in is dropped, "Confidential client" is the generic label, not a name. Each name, its first
// word and (for several words) its initials are all forbidden as whole words.
function companyNames() {
  const out = new Set();
  for (const f of readdirSync(new URL("../../kb/experience/", import.meta.url))) {
    const h1 = read(`kb/experience/${f}`).match(/^# (.+?)(?: \(.*\))?$/m)[1];
    if (/^confidential client$/i.test(h1)) continue;
    for (let seg of h1.split(",")) {
      seg = seg.trim().replace(/^client\s+/i, "");
      if (!seg) continue;
      out.add(seg);
      const words = seg.split(/\s+/);
      out.add(words[0]);
      if (words.length > 1) out.add(words.map((w) => w[0]).join(""));
    }
  }
  return [...out];
}
const COMPANIES = companyNames();
const wordRe = (n) => new RegExp(`(^|[^A-Za-z0-9])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9])`, "i");
const bannedMatcher = foldedMatcher([...BANNED_NAMES, ...KB_BANNED_NAMES, ...RETIRED_NAMES, ...CONFIDENTIAL_NAMES]);
const leaks = (text) => [
  ...COMPANIES.filter((n) => wordRe(n).test(text)),
  ...(bannedMatcher(text) ? ["banned name"] : []),
];

test("the derived company list holds the four engagements' names (hand count: at least 6 names and a short form)", () => {
  assert.equal(readdirSync(new URL("../../kb/experience/", import.meta.url)).filter((f) => f.endsWith(".md")).length, 4);
  assert.ok(COMPANIES.length >= 6, COMPANIES.join(" | "));
  assert.ok(COMPANIES.some((n) => n.length === 2), "an initials form such as a two-letter short name");
});

test("the leak check is not vacuous: planted company, short-form and banned names are caught, clean lines pass", () => {
  for (const n of COMPANIES) assert.ok(leaks(`Built at ${n} for a team`).length > 0, n);
  for (let i = 0; i < 4; i++) assert.ok(leaks(`Worked with ${fillBanned(`{{BANNED_${i}}}`)} daily`).length > 0, `banned ${i}`);
  assert.deepEqual(leaks("A guarded MERGE so late corrections cannot overwrite newer state"), []);
  assert.deepEqual(leaks("Rocketing past the target"), [], "a longer word is not the name");
});

test("usageLine: the company-free sentence after the first sentence of the Where cell, hand-derived literals", async () => {
  const { usageLine } = await logos();
  const where = (name) => SKILL_ROWS.find((r) => r.name === name).where;
  assert.equal(usageLine(where("Python")), "Pipeline code, DAG logic, validators and API scripts");
  assert.equal(usageLine(where("Databricks")), "Jobs, SQL warehouses and Asset Bundles for a claims platform");
  assert.equal(usageLine(where("BigQuery")), "Python and SQL extracts from BigQuery into the warehouse");
  // The Claude Code row has no role key: its first sentence is the note, the line is the second.
  assert.equal(usageLine(where("Claude Code")), "An AI-assisted development tool");
  // A period inside parentheses does not end the first sentence.
  assert.equal(usageLine("Rocket (a v1.2 job). Does a thing"), "Does a thing");
  assert.equal(usageLine("only one sentence"), "");
});

test("every kb/skills.md Where cell yields a non-empty use line with no company, client, role-key or banned name", async () => {
  const { usageLine } = await logos();
  assert.ok(SKILL_ROWS.length >= 48);
  for (const r of SKILL_ROWS) {
    const line = usageLine(r.where);
    assert.ok(line.length > 0, `${r.name}: empty use line`);
    assert.deepEqual(leaks(line), [], `${r.name}: "${line}"`);
    assert.doesNotMatch(line, /[();]/, `${r.name}: cell punctuation leaked into "${line}"`);
  }
});

test("every Stack tile's tooltip text (use line) and every service name in the cloud cards is free of company names", async () => {
  const { usageLine } = await logos();
  const { getStack } = await home();
  const s = getStack();
  for (const t of [...s.work, ...s.project]) {
    if (t.aws || t.gcp) {
      for (const x of t.services) assert.deepEqual(leaks(`${x.name}`), [], x.name);
    } else {
      assert.deepEqual(leaks(`${t.name} ${usageLine(t.where)}`), [], t.name);
    }
  }
});

test("Stack.js shows the use line only: the tooltip where span and data-where both take it, never the raw Where cell or role names", () => {
  const src = read("components/home/sections/Stack.js");
  assert.match(src, /usageLine\(skill\.where\)/);
  assert.match(src, /data-tip-where=""[^>]*>\{use\}</);
  assert.match(src, /data-where=\{use\}/);
  assert.doesNotMatch(src, /expandWhere/);
  assert.doesNotMatch(src, /\{skill\.where\}|data-where=\{skill\.where\}/);
});
