// V7c: name filter. Banned names are decoded at runtime from lib/chat/banned.js and never written here;
// failure messages carry an index, not the name. Public client names (E*Trade) are written plainly; the confidential current employer and client come from the banned lists.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { shapeTree } from "../../lib/trees/core.js";
import { blockedNames, EMPLOYER_CLIENT_NAMES, nameVariants, isBlockedName } from "../../lib/trees/names.js";
import { scanTreeJson } from "../../lib/trees/scan.js";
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
    ["E*Trade", ["E*Trade", "e_trade", "E-Trade", "eTrade", "etrade", "ETRADE_orders"]],
    ["Cognizant", ["cognizant", "Cognizant_etl", "cognizant-utils"]],
  ];
  for (const [name, variants] of cases) for (const v of variants) assert.ok(dropped(v), `${name}: ${v} not dropped`);
});

test("the confidential employer and client are dropped in every variant (names from the banned lists)", () => {
  const employer = fillBanned("{{BANNED_2}}");
  const client = fillBanned("{{BANNED_3}}");
  const [c1, c2] = client.split(" ");
  const variants = [
    employer, employer.toLowerCase(), `${employer}_technologies`, `${employer}-technologies`, `${employer}Technologies`,
    client, `${c1}_${c2}`.toLowerCase(), `${c1}-${c2}`.toLowerCase(), `${c1}${c2}`, `${c1}${c2}.sql`, `${c1}_${c2}`.toUpperCase(),
  ];
  variants.forEach((v, i) => assert.ok(dropped(v), `confidential variant #${i} not dropped`));
});

test("camelCase of a multi-word name is its own variant (not only plain, underscore, hyphen)", () => {
  const v = nameVariants("Core Digital Media").map((x) => x.toLowerCase());
  assert.ok(v.includes("coredigitalmedia"));
  assert.ok(v.includes("core_digital_media"));
  assert.ok(v.includes("core-digital-media"));
});

test("the employer and client are not in EMPLOYER_CLIENT_NAMES; blockedNames still holds them", () => {
  const fold = (t) => t.toLowerCase().replace(/[^a-z]/g, "");
  assert.ok(!EMPLOYER_CLIENT_NAMES.some((n) => fold(n).includes(fold(fillBanned("{{BANNED_2}}"))) || fold(n).includes(fold(fillBanned("{{BANNED_3}}")))));
  for (const i of [2, 3]) assert.ok(blockedNames().includes(fillBanned(`{{BANNED_${i}}}`)));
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

// G3-A: spellings that hide a name from containment. Every spelling is built at run time from the decoded
// list or a {{BANNED_n}} placeholder; no name is written here. Strings below were not produced by the filter.
const squashed = (n) => [...n].filter((c) => /[A-Za-z0-9]/.test(c)).join("");
const SPELLINGS = {
  "zero-width space": (n) => [...n].join("\u200b"),
  "zero-width joiner": (n) => [...n].join("\u200d"),
  "soft hyphen": (n) => [...n].join("\u00ad"),
  "one zero-width space mid-name": (n) => n.slice(0, 2) + "\u200b" + n.slice(2),
  "one soft hyphen mid-name": (n) => n.slice(0, 2) + "\u00ad" + n.slice(2),
  fullwidth: (n) => [...n].map((c) => (c > " " && c <= "~" ? String.fromCharCode(c.charCodeAt(0) + 0xfee0) : c)).join(""),
  "one letter at a time, dotted": (n) => [...squashed(n)].join("."),
  "one letter at a time, spaced": (n) => [...squashed(n)].join(" "),
  "one letter at a time, underscored": (n) => [...squashed(n)].join("_"),
};
const holders = () => [fillBanned("{{BANNED_0}}"), fillBanned("{{BANNED_1}}"), ...blockedNames()];
const treeJson = (name) => JSON.stringify({ rows: [{ path: `src/${name}.sql`, type: "file", depth: 2 }] });

for (const [kind, spell] of Object.entries(SPELLINGS)) {
  test(`isBlockedName catches a name spelled with ${kind}`, () => {
    holders().forEach((n, i) => assert.ok(isBlockedName(`pre-${spell(n)}-post`), `entry ${i} not blocked (${kind})`));
  });
  test(`scan rawHit and filterHit catch a name spelled with ${kind}`, () => {
    holders().slice(0, 2).forEach((n, i) => {
      const r = scanTreeJson(treeJson(spell(n)));
      assert.equal(r.rawHit, true, `placeholder ${i} rawHit missed (${kind})`);
    });
    blockedNames().forEach((n, i) => assert.equal(scanTreeJson(treeJson(spell(n))).filterHit, true, `entry ${i} filterHit missed (${kind})`));
  });
}

test("scan rawHit sees a zero-width char written as a JSON escape in the file text", () => {
  const n = fillBanned("{{BANNED_0}}");
  const text = `{"rows":[{"path":"${[...n].join("\\u200b")}","type":"file","depth":1}]}`;
  assert.equal(scanTreeJson(text).rawHit, true);
});

test("ordinary names stay kept by the filter and the scan (0 false positives)", () => {
  const ordinary = ["md-pipeline", "src", "README.md", "docker-compose.yml", "tests", "a.b.c", "airflow_dags", "main.py", "Makefile", "data-model", "e2e", "the-docs", "ci.yml"];
  for (const o of ordinary) {
    assert.equal(isBlockedName(o), false, `${o} wrongly blocked`);
    const r = scanTreeJson(treeJson(o));
    assert.equal(r.filterHit || r.rawHit, false, `${o} wrongly hit in scan`);
  }
  assert.deepEqual(kept(shapeTree(ordinary.slice(0, 5).map((p) => f(p)))).sort(), ["README.md", "docker-compose.yml", "md-pipeline", "src", "tests"].sort());
});
