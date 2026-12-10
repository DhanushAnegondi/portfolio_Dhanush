// V7c: name filter. Banned names are decoded at runtime from lib/chat/banned.js and never written here;
// failure messages carry an index, not the name. Public client names (Liberty Mutual, E*Trade) are written plainly.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { shapeTree } from "../../lib/trees/core.js";
import { blockedNames, EMPLOYER_CLIENT_NAMES, nameVariants } from "../../lib/trees/names.js";
import { BANNED_TOKENS, BANNED_NAMES, KB_BANNED_NAMES, RETIRED_NAMES, fillBanned } from "../../lib/chat/banned.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const f = (path) => ({ path, type: "file" });
const d = (path) => ({ path, type: "dir" });
const kept = (rows) => rows.map((r) => r.path);

// Independent derivation of the variants (not imported), so the filter is checked against this test's own list.
const words = (n) => n.split(/[^A-Za-z0-9]+/).filter(Boolean);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const forms = (n) => {
  const w = words(n);
  return {
    plain: n,
    underscore: w.join("_"),
    hyphen: w.join("-"),
    camel: w.map(cap).join(""),
    lowerCamel: w[0].toLowerCase() + w.slice(1).map(cap).join(""),
    upper: n.toUpperCase(),
    lower: n.toLowerCase(),
  };
};
const dropped = (entryPath, type = "file") => shapeTree([{ path: entryPath, type }, f("README.md")]).every((r) => r.path !== entryPath);

test("control: an ordinary name is kept", () => {
  assert.deepEqual(kept(shapeTree([f("README.md"), d("src")])), ["src", "README.md"]);
});

test("blockedNames covers every banned list and the employer and client names", () => {
  const all = blockedNames();
  for (const [i, n] of [...BANNED_TOKENS, ...BANNED_NAMES, ...KB_BANNED_NAMES, ...RETIRED_NAMES].entries()) {
    assert.ok(all.includes(n), `banned entry ${i} missing from blockedNames`);
  }
  for (const n of EMPLOYER_CLIENT_NAMES) assert.ok(all.includes(n), `employer/client name missing: ${n}`);
});

test("every blocked name is dropped in plain, underscore, hyphen, camelCase, lowerCamel, upper and lower forms", () => {
  const all = blockedNames();
  assert.ok(all.length >= 20);
  all.forEach((name, i) => {
    for (const [kind, form] of Object.entries(forms(name))) {
      assert.ok(dropped(form), `name #${i} not dropped as exact ${kind}`);
      assert.ok(dropped(`${form}.sql`), `name #${i} not dropped inside a file name (${kind})`);
      assert.ok(dropped(`pre_${form}_etl`, "dir"), `name #${i} not dropped inside a dir name (${kind})`);
    }
  });
});

test("a name at depth 2 is dropped, its parent stays", () => {
  const [a] = BANNED_NAMES;
  const rows = shapeTree([d("src"), f(`src/${a}_notes.md`), f("src/ok.py")]);
  assert.deepEqual(kept(rows), ["src", "src/ok.py"]);
});

test("placeholder fixtures resolve and are dropped (underscore, hyphen, camel suffix)", () => {
  for (const raw of ["{{BANNED_0}}", "{{BANNED_1}}"]) {
    const n = fillBanned(raw);
    assert.notEqual(n, raw, "placeholder did not resolve");
    for (const name of [n, `${n}_etl`, `${n}-etl`, `${n}Etl`, `etl_${n.toLowerCase()}`, n.toUpperCase()]) {
      assert.ok(dropped(name), `${raw} variant not dropped`);
    }
  }
});

test("public client names in every variant", () => {
  const cases = [
    ["Liberty Mutual", ["Liberty Mutual", "liberty_mutual", "liberty-mutual", "libertyMutual", "LibertyMutual.sql", "LIBERTY_MUTUAL"]],
    ["E*Trade", ["E*Trade", "e_trade", "E-Trade", "eTrade", "etrade", "ETRADE_orders"]],
    ["Cognizant", ["cognizant", "Cognizant_etl", "cognizant-utils"]],
    ["Talanton Technologies", ["talanton_technologies", "talanton-technologies", "talantonTechnologies"]],
  ];
  for (const [name, variants] of cases) for (const v of variants) assert.ok(dropped(v), `${name}: ${v} not dropped`);
});

test("camelCase of a multi-word name is its own variant (not only plain, underscore, hyphen)", () => {
  const v = nameVariants("Liberty Mutual").map((x) => x.toLowerCase());
  assert.ok(v.includes("libertymutual"));
  assert.ok(v.includes("liberty_mutual"));
  assert.ok(v.includes("liberty-mutual"));
});

test("names that merely look similar are kept", () => {
  for (const ok of ["libertine.md", "mutual_info.py", "trade_calendar.py", "cognitive.py", "src", "tests", "docker", "dags"]) {
    assert.ok(!dropped(ok) === true, `${ok} should be kept`);
  }
});

test("employer and client constants appear in kb/experience (drift guard)", () => {
  const dir = join(ROOT, "kb", "experience");
  const text = readdirSync(dir).filter((x) => x.endsWith(".md")).map((x) => readFileSync(join(dir, x), "utf8")).join("\n").toLowerCase();
  for (const n of EMPLOYER_CLIENT_NAMES) assert.ok(text.includes(n.toLowerCase()), `not in kb/experience: ${n}`);
});
