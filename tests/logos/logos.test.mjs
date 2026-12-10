// V16: stack logos. Expected values are read from kb/skills.md and app/(v3)/v3.css by this test itself
// (its own regexes and its own WCAG formula) or written as literals. Nothing is computed with the code
// under test. Brand hex is allowed only where it reaches 3:1 on every ground, else the --fg role.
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
const worst = (hex) => Math.min(...GROUNDS.map((g) => ratio(hex, g)));

// ---- the data -------------------------------------------------------------------------------------
test("kb/skills.md has 48 skill rows, 30 production and 18 learning (hand count)", () => {
  assert.equal(SKILL_ROWS.length, 48);
  assert.equal(SKILL_ROWS.filter((r) => r.label === "production").length, 30);
  assert.equal(SKILL_ROWS.filter((r) => r.label === "learning").length, 18);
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
  // simple-icons "Delta" is an airline, not Delta Lake; Power BI has no icon in this version.
  assert.equal(logoFor("Delta Lake and Delta MERGE").kind, "text");
  assert.equal(logoFor("Power BI").kind, "text");
  assert.equal(logoFor("not a skill in the kb").kind, "text");
});

test("some skills have icons and some are text tiles (the map is neither empty nor total)", async () => {
  const { logoFor } = await logos();
  const kinds = SKILL_ROWS.map((r) => logoFor(r.name).kind);
  assert.ok(kinds.filter((k) => k === "icon").length >= 15);
  assert.ok(kinds.filter((k) => k === "text").length >= 10);
});

// ---- contrast rule --------------------------------------------------------------------------------
test("the threshold is 3", async () => {
  assert.equal((await logos()).MIN_CONTRAST, 3);
});

test("brand colour is used only when it is >= 3:1 on every ground, else null (the --fg role)", async () => {
  const { logoFor, brandColour, readGrounds } = await logos();
  const grounds = readGrounds();
  let kept = 0;
  let dropped = 0;
  for (const r of SKILL_ROWS) {
    const l = logoFor(r.name);
    if (l.kind !== "icon") continue;
    const got = brandColour(l.hex, grounds);
    if (worst(l.hex) >= 3) {
      assert.equal(got?.replace("#", "").toUpperCase(), l.hex.toUpperCase(), `${r.name} (${l.hex}) passes at ${worst(l.hex).toFixed(2)}`);
      kept++;
    } else {
      assert.equal(got, null, `${r.name} (${l.hex}) fails at ${worst(l.hex).toFixed(2)} and must fall back to --fg`);
      dropped++;
    }
  }
  assert.ok(kept >= 3 && dropped >= 3, `need both outcomes, got kept ${kept}, dropped ${dropped}`);
});

test("the set holds a brand between 2:1 and 3:1, so the 3 threshold is what rejects it", async () => {
  const { logoFor } = await logos();
  const between = SKILL_ROWS.map((r) => logoFor(r.name)).filter((l) => l.kind === "icon" && worst(l.hex) >= 2 && worst(l.hex) < 3);
  assert.ok(between.length >= 1, "no icon between 2 and 3 in the set: the mutation would not bite");
});

test("brandColour: known pairs (hand-derived) pass or fall back", async () => {
  const { brandColour, readGrounds } = await logos();
  const g = readGrounds();
  assert.equal(brandColour("FFF000", g), null); // yellow: about 1.1 on the light ground
  assert.equal(brandColour("FAFBFC", g), null); // the light ground itself: 1
  assert.equal(brandColour("0D1013", g), null); // the dark ground itself: 1
  assert.equal(brandColour("D97757", g), null); // 2.62 on the light surface: between 2 and 3, the threshold decides
  assert.equal(brandColour("3776AB", g), "#3776AB"); // 3.58 on the weakest ground
});

test("readGrounds returns the v3.css bg and surface of both themes", async () => {
  const { readGrounds } = await logos();
  assert.deepEqual(readGrounds().map((x) => x.toLowerCase()), GROUNDS.map((x) => x.toLowerCase()));
});

// ---- where used (V16-1: role and project names only, DESIGN.md line "names the roles or projects") ------
// Allowed names are written here from the kb legend (LM, Rocket, IU, Cognizant) and read from the
// content/work titles; "rag-learning" has no work card, so its kb slug is the name.
const WORK_TITLES = ["streaming-platform", "ride-lab", "pipeline-patterns-cdc", "weatherwise", "f1-prediction-pipeline", "minilake"]
  .map((slug) => read(`content/work/${slug}.md`).match(/^title:\s*(.+?)\s*$/m)[1]);
const ROLE_NAMES = ["Liberty Mutual", "Rocket", "Indiana University", "Cognizant"];
const ALLOWED = [...ROLE_NAMES, ...WORK_TITLES, "rag-learning"];

test("every kb row's where label holds only known role or project names: no digits, negations, parentheses or prose", async () => {
  const { expandWhere } = await logos();
  assert.equal(SKILL_ROWS.length, 48);
  for (const r of SKILL_ROWS) {
    const label = expandWhere(r.where);
    assert.ok(label.length > 0, `${r.name}: empty label`);
    const pieces = label.split(", ");
    for (const p of pieces) assert.ok(ALLOWED.includes(p), `${r.name}: "${p}" is not a role or project name (label "${label}")`);
    assert.equal(new Set(pieces).size, pieces.length, `${r.name}: a name repeats in "${label}"`);
    assert.doesNotMatch(label, /[();:.+]/, `${r.name}: punctuation from the kb cell leaked into "${label}"`);
  }
});

test("where labels: hand-derived literals for the rows the review found wrong", async () => {
  const { expandWhere } = await logos();
  const where = (name) => expandWhere(SKILL_ROWS.find((r) => r.name === name).where);
  assert.equal(where("Python"), "Liberty Mutual, Rocket, Indiana University, Cognizant");
  // "10+ DAGs", the parentheticals and the "Not authored at IU, not claimed at Cognizant" sentence all go.
  assert.equal(where("Apache Airflow"), "Rocket, Liberty Mutual, Streaming platform, Change data capture lakehouse");
  // "No production Flink" is a negation, not a name.
  assert.equal(where("Apache Flink"), "Change data capture lakehouse");
  // "At LM he built append-only history tables" is prose about a different pattern: LM is not a place it was used.
  assert.equal(where("Dimensional modelling, SCD Type 2"), "ride_lab, Change data capture lakehouse, F1 prediction pipeline");
  assert.equal(where("DuckDB"), "F1 prediction pipeline, weatherwise");
  assert.equal(where("D3.js, Observable HQ"), "Indiana University, F1 prediction pipeline");
  assert.equal(where("Tableau"), "Liberty Mutual");
  assert.equal(where("Power BI"), "Rocket, Cognizant, Indiana University");
  assert.equal(where("SQL"), "Liberty Mutual, Rocket, Indiana University, Cognizant, ride_lab, Change data capture lakehouse, weatherwise, F1 prediction pipeline");
});

test("expandWhere: a made-up cell shows only the names in it, in order, once, whatever surrounds them", async () => {
  const { expandWhere } = await logos();
  assert.equal(expandWhere("ride-lab"), "ride_lab");
  assert.equal(expandWhere("IU (3 dashboards); IU, LM. Not used at Rocket"), "Indiana University, Liberty Mutual");
  assert.equal(expandWhere("nothing named here"), "");
});

// ---- island boundary ------------------------------------------------------------------------------
test("Stack.js is a server component; Reveal (V23-1: wraps its content, not the section), the tooltip and roving-group are the only client files it imports", () => {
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
  assert.deepEqual(client, ["components/home/Reveal.js", "components/home/ui/roving-group.js", "components/home/ui/tooltip.js"]);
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
