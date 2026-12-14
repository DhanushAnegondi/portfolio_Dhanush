// V16: stack logos. Expected values are read from kb/skills.md and app/(v3)/v3.css by this test itself
// (its own regexes and its own WCAG formula) or written as literals. Nothing is computed with the code
// under test. Brand hex is allowed per theme only where it reaches 2:1 on that theme's page ground (--bg), else the --fg role.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const logos = () => import("../../lib/logos.js");

// ---- independent readers -------------------------------------------------------------------------
const SKILL_ROWS = read("kb/skills.md")
  .split("\n")
  .map((l) => l.match(/^\|\s*(.+?)\s*\|\s*(production|learning)\s*\|\s*(.*?)\s*\|\s*$/))
  .filter(Boolean)
  .map((m) => ({ name: m[1], label: m[2], where: m[3] }));

const CSS = read("app/(v3)/v3.css");
const block = (re) => CSS.match(re)[1];
const roleIn = (b, role) => b.match(new RegExp(`--${role}:\\s*(#[0-9a-fA-F]{6})`))[1];
const LIGHT = block(/:root,\s*\[data-theme="light"\]\s*\{([^}]*)\}/);
const DARK = block(/\n\[data-theme="dark"\]\s*\{([^}]*)\}/);
const GROUNDS = [roleIn(LIGHT, "bg"), roleIn(LIGHT, "surface"), roleIn(DARK, "bg"), roleIn(DARK, "surface")];

const lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (hex) => {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

// ---- the data -------------------------------------------------------------------------------------
test("kb/skills.md has 57 skill rows, 38 production and 19 learning (hand count, after the 2026-12-14 rewrite)", () => {
  assert.equal(SKILL_ROWS.length, 57);
  assert.equal(SKILL_ROWS.filter((r) => r.label === "production").length, 38);
  assert.equal(SKILL_ROWS.filter((r) => r.label === "learning").length, 19);
});

test("the grounds read from v3.css are the four DESIGN.md values", () => {
  assert.deepEqual(GROUNDS.map((g) => g.toLowerCase()), ["#fafbfc", "#eaebed", "#0d1013", "#181b1e"]);
});

test("every kb/skills.md skill maps to an icon or a text tile", async () => {
  const { logoFor } = await logos();
  for (const r of SKILL_ROWS) {
    const l = logoFor(r.name);
    assert.ok(l && (l.kind === "icon" || l.kind === "text"), `${r.name}: no logo decision`);
    if (l.kind === "icon") {
      assert.match(l.hex, /^[0-9A-Fa-f]{6}$/, `${r.name}: icon without a hex`);
      assert.ok(l.path && /^[Mm]/.test(l.path), `${r.name}: icon without a path`);
    }
  }
});

test("known skills: literals for icon, text tile and the wrong-brand traps", async () => {
  const { logoFor } = await logos();
  assert.equal(logoFor("Python").kind, "icon");
  assert.equal(logoFor("Python").hex, "3776AB");
  assert.equal(logoFor("Snowflake").hex, "29B5E8");
  assert.equal(logoFor("Linux and shell").kind, "icon");
  assert.equal(logoFor("SQL").kind, "text");
  assert.equal(logoFor("Insurance claims, premium and reserve data").kind, "text");
  // simple-icons "Delta" is an airline, not Delta Lake; Power BI, dbt, Oracle, Debezium and Redpanda have no
  // mark in this simple-icons version (16.40), so they stay text tiles rather than borrow another brand.
  for (const n of ["Delta Lake and Delta MERGE", "Power BI", "dbt", "Oracle", "Debezium, Redpanda"]) assert.equal(logoFor(n).kind, "text", n);
  // D3.js, Observable HQ: the first tool named is D3, whose own mark exists (F9A03C), not Observable's.
  assert.equal(logoFor("D3.js, Observable HQ").hex, "F9A03C");
  assert.equal(logoFor("Apache Kafka").kind, "icon");
  assert.equal(logoFor("not a skill in the kb").kind, "text");
});

test("some skills have icons and some are text tiles (the map is neither empty nor total)", async () => {
  const { logoFor } = await logos();
  const kinds = SKILL_ROWS.map((r) => logoFor(r.name).kind);
  assert.ok(kinds.filter((k) => k === "icon").length >= 15);
  assert.ok(kinds.filter((k) => k === "text").length >= 10);
});

// ---- contrast rule --------------------------------------------------------------------------------
test("the threshold is 2", async () => {
  assert.equal((await logos()).MIN_CONTRAST, 2);
});

// The mark sits beside its name, so 2:1 on the page ground (--bg) is a shape-visibility floor, not a text claim.
const light = (hex) => ratio(hex, GROUNDS[0]);
const dark = (hex) => ratio(hex, GROUNDS[2]);

test("brandColours: per theme, the brand where it is >= 2:1 on that theme's --bg, else null (the --fg role)", async () => {
  const { logoFor, brandColours, readGrounds } = await logos();
  const grounds = readGrounds();
  let lightKept = 0, lightDropped = 0, darkKept = 0, darkDropped = 0;
  for (const r of SKILL_ROWS) {
    const l = logoFor(r.name);
    if (l.kind !== "icon") continue;
    const got = brandColours(l.hex, grounds);
    assert.deepEqual(Object.keys(got).sort(), ["dark", "light"]);
    for (const [theme, worstOf] of [["light", light], ["dark", dark]]) {
      const w = worstOf(l.hex);
      if (w >= 2) {
        assert.equal(got[theme]?.replace("#", "").toUpperCase(), l.hex.toUpperCase(), `${r.name} ${theme} (${l.hex}) passes at ${w.toFixed(2)}`);
        theme === "light" ? lightKept++ : darkKept++;
      } else {
        assert.equal(got[theme], null, `${r.name} ${theme} (${l.hex}) fails at ${w.toFixed(2)} and must fall back to --fg`);
        theme === "light" ? lightDropped++ : darkDropped++;
      }
    }
  }
  assert.ok(lightKept >= 15 && lightDropped >= 1, `light: kept ${lightKept}, dropped ${lightDropped}`);
  assert.ok(darkKept >= 15 && darkDropped >= 1, `dark: kept ${darkKept}, dropped ${darkDropped}`);
});

test("the set holds a brand between 2:1 and 3:1 on a theme's --bg, so the 2 threshold (not 3) is what keeps it", async () => {
  const { logoFor } = await logos();
  const icons = SKILL_ROWS.map((r) => logoFor(r.name)).filter((l) => l.kind === "icon");
  assert.ok(icons.filter((l) => light(l.hex) >= 2 && light(l.hex) < 3).length >= 3, "the owner's colour direction needs several 2 to 3 marks kept in light");
});

// Hand-derived ratios (WCAG formula, independent of the code under test) against --bg #FAFBFC and #0D1013:
// Python 3776AB 4.67 / 3.94; Snowflake 29B5E8 2.29 / 8.06; Linux FCC624 1.53 / 12.03; DuckDB FFF000 1.14 / 16.10;
// Kafka 231F20 15.73 / 1.17; Claude D97757 3.01 / 6.11.
test("brandColours: literals for real brands in both themes", async () => {
  const { brandColours, readGrounds } = await logos();
  const g = readGrounds();
  assert.deepEqual(brandColours("3776AB", g), { light: "#3776AB", dark: "#3776AB" });
  assert.deepEqual(brandColours("29B5E8", g), { light: "#29B5E8", dark: "#29B5E8" }); // 2.29 light: kept under the 2:1 floor
  assert.deepEqual(brandColours("FCC624", g), { light: null, dark: "#FCC624" }); // 1.53 light
  assert.deepEqual(brandColours("FFF000", g), { light: null, dark: "#FFF000" }); // 1.14 light
  assert.deepEqual(brandColours("231F20", g), { light: "#231F20", dark: null }); // 1.17 dark
  assert.deepEqual(brandColours("D97757", g), { light: "#D97757", dark: "#D97757" }); // 3.01 / 6.11
  assert.deepEqual(brandColours("FAFBFC", g), { light: null, dark: "#FAFBFC" }); // the light ground itself
  assert.deepEqual(brandColours("0D1013", g), { light: "#0D1013", dark: null }); // the dark ground itself
});

// The surface is not a test ground any more: a brand that clears 2:1 on --bg but not on --surface is kept (hover
// fill is a step of the same tile, the mark stays beside its name).
test("brandColours: the --surface ground does not matter (GitHub Actions 3.36 on bg, under 3 on surface)", async () => {
  const { brandColours, readGrounds } = await logos();
  assert.deepEqual(brandColours("2088FF", readGrounds()), { light: "#2088FF", dark: "#2088FF" });
});

test("readGrounds returns the v3.css bg and surface of both themes", async () => {
  const { readGrounds } = await logos();
  assert.deepEqual(readGrounds().map((x) => x.toLowerCase()), GROUNDS.map((x) => x.toLowerCase()));
});

// ---- where used (V4-W4: the tooltip line is the company-free sentence of the Where cell) ----------------
// V16-1 showed role and project names; the owner (2026-12-14) retired that: a tooltip never shows a company,
// employer or client name. The line is what he did with the tool (lib/logos.js usageLine), the cell's second sentence.
// stack-tooltip.test.mjs checks every line against the names derived from kb/experience.
test("kb/skills.md Where cells: the first sentence names roles and projects, the second is the use line (hand count: all 57 rows have one)", async () => {
  const { usageLine } = await logos();
  assert.equal(SKILL_ROWS.length, 57);
  for (const r of SKILL_ROWS) {
    const line = usageLine(r.where);
    assert.ok(line.length > 0, `${r.name}: empty use line`);
    assert.doesNotMatch(line, /[();]/, `${r.name}: punctuation from the kb cell leaked into "${line}"`);
    assert.ok(r.where.endsWith(line), `${r.name}: the line is the tail of the cell`);
    assert.ok(r.where.length > line.length + 2, `${r.name}: the first sentence is dropped`);
  }
});

test("use lines: hand-derived literals, including the Claude Code row that has no role key", async () => {
  const { usageLine } = await logos();
  const line = (name) => usageLine(SKILL_ROWS.find((r) => r.name === name).where);
  assert.equal(line("Python"), "Pipeline code, DAG logic, validators and API scripts");
  assert.equal(line("Apache Airflow"), "DAGs with retries, backfills and alerts");
  assert.equal(line("Apache Flink"), "Streaming jobs and SLA alerts");
  assert.equal(line("Snowflake"), "Tasks, streams, procedures and pre-aggregated views behind Power BI");
  assert.equal(line("PySpark (batch)"), "Claims ingestion and merge logic, and a 200+ GB per day nightly ETL");
  assert.equal(line("AWS Athena, Glue-style tables"), "SQL over files in S3 for incident triage");
  // Claude Code has no role or project key: expandWhere is gone, and its single note sentence is dropped like any first sentence.
  assert.equal(line("Claude Code"), "An AI-assisted development tool");
});

test("usageLine: only the sentence after the first one, a period inside parentheses is not a break, no second sentence gives an empty line", async () => {
  const { usageLine } = await logos();
  assert.equal(usageLine("IU (3 dashboards v1.2); IU, Current. Not used at X. Builds things."), "Not used at X. Builds things");
  assert.equal(usageLine("ride-lab. Idempotent effects and replay checks"), "Idempotent effects and replay checks");
  assert.equal(usageLine("nothing named here"), "");
  assert.equal(usageLine(""), "");
});

// ---- island boundary ------------------------------------------------------------------------------
test("Stack.js is a server component; Reveal (V23-1: wraps its content, not the section), AwsTile, GcpTile, the tooltip and roving-group are the only client files it imports", () => {
  const src = read("components/home/sections/Stack.js");
  assert.ok(!/["']use client["']/.test(src), "Stack.js must not be a client component");
  const imports = [...src.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
  assert.ok(imports.some((i) => /ui\/tooltip$/.test(i)), "Stack.js must use the tooltip island");
  assert.ok(imports.some((i) => /ui\/roving-group$/.test(i)), "Stack.js must use the roving-group island");
  const client = imports
    .map((i) => (i.startsWith("@/") ? i.slice(2) : i.startsWith(".") ? `components/home/${i.replace(/^\.\.\//, "").replace(/^\.\//, "sections/")}` : null))
    .filter(Boolean)
    .map((p) => `${p}.js`)
    .filter((p) => { try { return /^"use client"/.test(read(p)); } catch { return false; } })
    .sort();
  assert.deepEqual(client, ["components/home/AwsTile.js", "components/home/GcpTile.js", "components/home/Reveal.js", "components/home/ui/roving-group.js", "components/home/ui/tooltip.js"]);
});

test("roving-group.js is a client file that handles the arrow, Home, End and Escape keys and never imports components/ui", () => {
  const src = read("components/home/ui/roving-group.js");
  assert.match(src, /^"use client"/);
  for (const k of ["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Home", "End", "Escape"]) assert.ok(src.includes(`"${k}"`), `${k} not handled`);
  assert.doesNotMatch(src, /from\s+["'][^"']*components\/ui\//);
  assert.doesNotMatch(src, /from\s+["'][^"']*tooltip["']/, "the tap popover must not be the shared Tooltip");
});

test("the section keeps its id, aria-labelledby and h2, and has the two group heads", () => {
  const src = read("components/home/sections/Stack.js");
  assert.match(src, /id="stack"/);
  assert.match(src, /aria-labelledby="stack-title"/);
  assert.match(src, /<h2 id="stack-title"[^>]*>Stack<\/h2>/);
  assert.match(src, /At work/);
  assert.match(src, /In projects/);
});

// ---- V16-2: a clamped name is repeated in the tooltip ---------------------------------------------
test("every tooltip carries the full name as a first line, hidden until measured, outside the described text", () => {
  const src = read("components/home/sections/Stack.js");
  const name = src.indexOf("data-tip-name");
  const where = src.indexOf("data-tip-where");
  assert.ok(name > 0 && where > name, "data-tip-name must come before data-tip-where inside the label");
  assert.match(src, /data-tip-name=""[^>]*\bhidden\b/s, "the name line starts hidden (shown only when measured clamped)");
  assert.match(src, /data-tip-name=""[^>]*aria-hidden="true"/s, "the name line stays out of aria-describedby text");
});

test("roving-group measures clamping after fonts load and again on resize, and shows the name line only for clamped items", () => {
  const src = read("components/home/ui/roving-group.js");
  assert.match(src, /scrollHeight\s*>\s*\w+\.clientHeight/);
  assert.match(src, /document\.fonts\.ready/);
  assert.match(src, /addEventListener\("resize"/);
  assert.match(src, /\[data-tip-name\]/);
});

// ---- O1-C: tools only, colour at rest, one AWS tile with a card ------------------------------------
test("Stack.js reads { work, project } from getStack and renders the AWS tile through AwsTile", () => {
  const src = read("components/home/sections/Stack.js");
  assert.match(src, /getStack\(\)/);
  assert.match(src, /import AwsTile from ["']\.\.\/AwsTile["']/);
  assert.match(src, /<AwsTile\b/);
  assert.doesNotMatch(src, /\.label === g\.label/, "no flat kb list filtered by label any more");
});

test("Stack.js icons are in brand colour at rest: per-theme CSS vars picked by the dark variant, no grey --fg-subtle, no hover-only colour", () => {
  const src = read("components/home/sections/Stack.js");
  assert.match(src, /--brand-light/);
  assert.match(src, /--brand-dark/);
  assert.ok(src.includes("text-[color:var(--brand-light)]"), "light colour class is a literal");
  assert.ok(src.includes("dark:text-[color:var(--brand-dark)]"), "dark colour class is a literal");
  assert.doesNotMatch(src, /text-fg-subtle/);
  assert.doesNotMatch(src, /group-hover:text-/);
  assert.doesNotMatch(src, /brandColour\(/, "the single-colour helper is gone");
});

const awsSrc = () => read("components/home/AwsTile.js");
test("AwsTile.js is a client island: no components/ui import, no scroll listener, no 100vw, no transition-all", () => {
  assert.match(awsSrc(), /^"use client"/);
  assert.doesNotMatch(awsSrc(), /from\s+["'][^"']*components\/ui\//);
  assert.doesNotMatch(awsSrc(), /addEventListener\("scroll"|100vw|transition-all|overflow-x-hidden/);
});

test("AwsTile.js tile: the logo is a theme-swapped img with alt empty, the button text is AWS, and it is one roving item", () => {
  assert.match(awsSrc(), /<img[^>]*alt=""/s);
  assert.match(awsSrc(), /dark:hidden/);
  assert.match(awsSrc(), /hidden dark:block/);
  assert.match(awsSrc(), /data-stack-item=""/);
  assert.match(awsSrc(), /data-aws=""/);
  assert.match(awsSrc(), /\{tile\.name\}/, "visible button text is the tile label (content/stack.json aws.label)");
  assert.match(awsSrc(), /\[@media\(pointer:coarse\)\]:min-h-11/);
  assert.match(awsSrc(), /min-h-10/);
});

test("AwsTile.js card: always in the DOM, described by the button, real text, closes on Escape, flips and fits inside main", () => {
  assert.match(awsSrc(), /role="tooltip"|role="group"|role="region"/);
  assert.match(awsSrc(), /aria-describedby/);
  assert.match(awsSrc(), /"Escape"/);
  assert.match(awsSrc(), /closest\("main"\)/);
  assert.match(awsSrc(), /addEventListener\("resize"/);
  assert.match(awsSrc(), /edgeBounds/);
  assert.match(awsSrc(), /delay:\s*120\b/, "open delay is the owner's ~120ms");
  assert.match(awsSrc(), /At work/);
  assert.match(awsSrc(), /In projects/);
  assert.match(awsSrc(), /\.name\}/, "service names are rendered as text");
});

test("AwsTile.js touch and motion: a tap toggles the card on coarse pointers, reduced motion drops scale and translate", () => {
  assert.match(awsSrc(), /pointerType/);
  assert.match(awsSrc(), /touch/);
  assert.match(awsSrc(), /pointerdown/);
  assert.match(awsSrc(), /motion-reduce:scale-100/);
  assert.doesNotMatch(awsSrc(), /transition-\[[^\]]*\ball\b/);
});

// ---- O1-K1: AWS tile follows the other tiles -------------------------------------------------------
test("AwsTile.js: colour transition is duration-1 like every stack item, and the label comes from the tile, not a literal", () => {
  const s = awsSrc();
  assert.match(s, /text-small text-fg transition-colors duration-1 ease-out/);
  assert.doesNotMatch(s, /transition-colors duration-2/);
  assert.match(s, /\{tile\.name\}<\/span>/);
  assert.doesNotMatch(s, />\s*AWS\s*<\/span>/);
});

test("content/stack.json aws.label is AWS (the tile text the live suite expects)", () => {
  assert.equal(JSON.parse(read("content/stack.json")).aws.label, "AWS");
});
