// V5b: shot plan and check evaluator, on live agent-browser captures (tests/tooling/fixtures/verify-ui).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { shotPlan, STANDARD_STATES, routeSlug } from "../../lib/tooling/shotplan.js";
import { ab, buildArgs } from "../../lib/tooling/browser.js";
import { evaluateCheck, evaluateAll, collectProbes, needsAxe } from "../../lib/tooling/checks.js";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "verify-ui");
const load = (n) => JSON.parse(fs.readFileSync(path.join(dir, n), "utf8"));
const d = load("home-1440-dark.json");
const m = load("home-390-light.json");
const fake = { cmd: process.execPath, pre: [path.join(dir, "fake-ab.mjs")] };
const run = (c, s = d) => evaluateCheck({ id: "t", ...c }, s);

test("shot plan: the 8 standard states, then extras", () => {
  const plan = shotPlan({ route: "/", states: [{ name: "nav-hover", hover: "nav a", theme: "dark" }, { name: "cta-focus", focus: "#cta" }] });
  assert.equal(plan.length, 10);
  assert.deepEqual(plan.slice(0, 8).map((s) => s.name), [
    "d1440-light", "d1440-dark", "m390-light", "m390-dark",
    "d1440-light-reduced", "m390-dark-reduced", "s360-light", "s360-dark",
  ]);
  const by = Object.fromEntries(plan.map((s) => [s.name, s]));
  assert.deepEqual([by["d1440-dark"].width, by["d1440-dark"].height, by["d1440-dark"].theme], [1440, 900, "dark"]);
  assert.deepEqual([by["m390-light"].width, by["m390-light"].height], [390, 844]);
  assert.deepEqual([by["s360-dark"].width, by["s360-dark"].height], [360, 780]);
  assert.equal(by["d1440-light-reduced"].motion, "reduced");
  assert.equal(by["m390-dark-reduced"].motion, "reduced");
  assert.equal(by["d1440-light"].motion, "normal");
  assert.deepEqual(by["nav-hover"].action, { type: "hover", selector: "nav a" });
  assert.deepEqual(by["cta-focus"].action, { type: "focus", selector: "#cta" });
  assert.equal(by["nav-hover"].theme, "dark");
  assert.equal(by["cta-focus"].theme, "light");
  assert.equal(by["cta-focus"].file, "home-cta-focus.png");
  assert.equal(new Set(plan.map((s) => s.file)).size, 10);
  assert.equal(STANDARD_STATES.length, 8);
});

test("shot plan: bad input throws", () => {
  assert.throws(() => shotPlan({ route: "x" }), /route/);
  assert.throws(() => shotPlan({ route: "/", states: [{ name: "d1440-dark" }] }), /duplicate/);
  assert.throws(() => shotPlan({ route: "/", states: [{ name: "a b" }] }), /file-safe/);
  assert.throws(() => shotPlan({ route: "/", states: [{ name: "x", hover: "a", focus: "b" }] }), /separate/);
  assert.equal(routeSlug("/work/a-b"), "work-a-b");
});

test("exists: PASS on h1, FAIL on a missing selector", () => {
  assert.equal(run({ kind: "exists", selector: "h1" }).pass, true);
  const r = run({ kind: "exists", selector: "#nope" });
  assert.equal(r.pass, false);
  assert.match(r.reason, /not found/);
});

test("count: exact and ops, FAIL when off", () => {
  assert.equal(run({ kind: "count", selector: "h1", value: 1 }).pass, true);
  assert.equal(run({ kind: "count", selector: "a[href]", op: ">=", value: 10 }).pass, true);
  assert.equal(run({ kind: "count", selector: "main", value: 2 }).pass, false);
  assert.equal(run({ kind: "count", selector: "main", op: "<", value: 1 }).pass, false);
});

test("attr: equals, present, matches; FAIL on wrong value", () => {
  assert.equal(run({ kind: "attr", selector: "html", name: "lang", equals: "en" }).pass, true);
  assert.equal(run({ kind: "attr", selector: "html", name: "data-theme", equals: "dark" }).pass, true);
  assert.equal(run({ kind: "attr", selector: "html", name: "data-theme", equals: "dark" }, m).pass, false); // the 390 capture is light
  assert.equal(run({ kind: "attr", selector: "nav", name: "aria-label", matches: "^Prim" }).pass, true);
  assert.equal(run({ kind: "attr", selector: "main", name: "role", present: false }).pass, true);
  assert.equal(run({ kind: "attr", selector: "main", name: "id", present: false }).pass, false);
  assert.equal(run({ kind: "attr", selector: "html", name: "lang", equals: "fr" }).pass, false);
});

test("style: computed values from the capture; FAIL on mismatch or an uncaptured prop", () => {
  assert.equal(run({ kind: "style", selector: "h1", prop: "font-size", equals: "84px" }).pass, true);
  assert.equal(run({ kind: "style", selector: "h1", prop: "color", equals: "rgb(246, 248, 255)" }).pass, true);
  assert.equal(run({ kind: "style", selector: "h1", prop: "color", matches: "^rgb\\(246" }).pass, true);
  assert.equal(run({ kind: "style", selector: "h1", prop: "font-size", equals: "48px" }).pass, false);
  const r = run({ kind: "style", selector: "h1", prop: "line-height", equals: "1" });
  assert.equal(r.pass, false);
  assert.match(r.reason, /not captured/);
});

test("box: hand-derived skip link position, h1 vs viewport, of-selector compare", () => {
  // Hand-derived from components/site (skip link: `left-4 top-2 -translate-y-16`): x = 1rem = 16px,
  // y = top 0.5rem (8px) minus translate 4rem (64px) = -56px. The capture agrees.
  const skip = "a[href='#main']";
  assert.equal(run({ kind: "box", selector: "a[href]", prop: "x", op: "==", value: 16 }).pass, true);
  assert.equal(run({ kind: "box", selector: "a[href]", prop: "y", op: "==", value: -56 }).pass, true);
  assert.equal(run({ kind: "box", selector: "a[href]", prop: "y", op: "==", value: 8 }).pass, false);
  assert.equal(run({ kind: "box", selector: "html", prop: "w", value: 1440 }).pass, true);
  assert.equal(run({ kind: "box", selector: "html", prop: "w", value: 390 }, m).pass, true);
  assert.equal(run({ kind: "box", selector: "h1", prop: "right", op: "<=", of: { selector: "html", prop: "w" } }).pass, true);
  assert.equal(run({ kind: "box", selector: "html", prop: "w", op: "<", of: { selector: "h1", prop: "w" } }).pass, false);
  assert.equal(run({ kind: "box", selector: "h1", prop: "z", value: 1 }).pass, false);
  assert.ok(skip);
});

test("text: equals, contains, matches; FAIL on wrong text", () => {
  assert.equal(run({ kind: "text", selector: "h1", equals: "Dhanush Anegondi" }).pass, true);
  assert.equal(run({ kind: "text", selector: "a[href]", contains: "Skip to content" }).pass, true);
  assert.equal(run({ kind: "text", selector: "h1", matches: "^Dhanush" }).pass, true);
  const r = run({ kind: "text", selector: "h1", equals: "Someone Else" });
  assert.equal(r.pass, false);
  assert.match(r.reason, /Dhanush Anegondi/);
});

test("axe: serious plus critical count against a max (live capture has 1 serious)", () => {
  assert.equal(d.axe.violations.filter((v) => v.impact === "serious").length, 1);
  assert.equal(run({ kind: "axe", max: 1 }).pass, true);
  const r = run({ kind: "axe", max: 0 });
  assert.equal(r.pass, false);
  assert.match(r.reason, /label-content-name-mismatch/);
  assert.equal(run({ kind: "axe" }).pass, false); // default max is 0
  assert.equal(run({ kind: "axe", max: 0 }, { ...d, axe: { violations: [{ id: "x", impact: "minor", nodes: 3 }] } }).pass, true);
  assert.equal(run({ kind: "axe", max: 0 }, { ...d, axe: { violations: [{ id: "x", impact: "critical", nodes: 1 }] } }).pass, false);
  assert.equal(run({ kind: "axe", max: 5 }, { ...d, axe: null }).pass, false);
});

test("unknown kind fails; evaluateAll fans out per state and flags a missing capture", () => {
  assert.equal(run({ kind: "bogus" }).pass, false);
  const file = {
    states: [{ name: "a" }, { name: "b" }],
    checks: [{ id: "h1", kind: "exists", selector: "h1" }, { id: "only-a", state: "a", kind: "exists", selector: "main" }],
  };
  const res = evaluateAll(file, { a: d, b: m });
  assert.deepEqual(res.map((r) => `${r.state}:${r.id}:${r.pass}`), ["a:h1:true", "b:h1:true", "a:only-a:true"]);
  const miss = evaluateAll(file, { a: d });
  assert.equal(miss.find((r) => r.state === "b").pass, false);
});

test("collectProbes gathers selectors and style props; needsAxe", () => {
  const file = { checks: [
    { kind: "style", selector: "h1", prop: "color" }, { kind: "style", selector: "h1", prop: "font-size" },
    { kind: "box", selector: "nav", prop: "w", of: { selector: "html", prop: "w" } }, { kind: "axe" },
  ] };
  assert.deepEqual(collectProbes(file), [
    { selector: "h1", props: ["color", "font-size"] }, { selector: "nav", props: [] }, { selector: "html", props: [] },
  ]);
  assert.equal(needsAxe(file), true);
  assert.equal(needsAxe({ checks: [] }), false);
});

test("count: above expected FAILs with the default op, > at equality FAILs, <= and != edges", () => {
  // d capture: exactly 1 <main> and 1 <h1>, 16 a[href]; m capture has 10 a[href].
  assert.equal(run({ kind: "count", selector: "main", value: 0 }).pass, false); // count 1 above expected 0, default ==
  assert.equal(run({ kind: "count", selector: "a[href]", value: 10 }).pass, false); // 16 above expected 10
  assert.equal(run({ kind: "count", selector: "a[href]", value: 10 }, m).pass, true);
  assert.equal(run({ kind: "count", selector: "main", op: ">", value: 1 }).pass, false); // 1 > 1 is false
  assert.equal(run({ kind: "count", selector: "main", op: ">", value: 0 }).pass, true);
  assert.equal(run({ kind: "count", selector: "main", op: "<=", value: 1 }).pass, true);
  assert.equal(run({ kind: "count", selector: "main", op: "<=", value: 0 }).pass, false);
  assert.equal(run({ kind: "count", selector: "main", op: "!=", value: 2 }).pass, true);
  assert.equal(run({ kind: "count", selector: "main", op: "!=", value: 1 }).pass, false);
  assert.equal(run({ kind: "count", selector: "main", op: "~=", value: 1 }).pass, false); // unknown op
});

test("index: picks the nth match (a[href] 0 is the skip link, 1 is the logo link)", () => {
  // DOM order in components/site: skip link first (href #main), then the PillNav logo (href #top, text "DA").
  assert.equal(run({ kind: "attr", selector: "a[href]", name: "href", equals: "#main" }).pass, true);
  assert.equal(run({ kind: "attr", selector: "a[href]", index: 1, name: "href", equals: "#top" }).pass, true);
  assert.equal(run({ kind: "attr", selector: "a[href]", index: 1, name: "href", equals: "#main" }).pass, false);
  assert.equal(run({ kind: "text", selector: "a[href]", index: 1, equals: "DA" }).pass, true);
  assert.equal(run({ kind: "text", selector: "a[href]", index: 0, equals: "DA" }).pass, false);
  assert.equal(run({ kind: "box", selector: "a[href]", index: 1, prop: "w", op: "<", value: 50 }).pass, true);
  assert.equal(run({ kind: "text", selector: "a[href]", index: 99, equals: "x" }).pass, false);
});

test("browser args: shell metacharacters stay one literal argument, nothing is run", () => {
  const evil = 'a" & echo PWNED & "b';
  const args = buildArgs("s", ["open", evil, "%PATH%", "x|y<z>^w\nq"]);
  assert.deepEqual(args, ["--session", "s", "--json", "open", evil, "%PATH%", "x|y<z>^w\nq"]);
  const data = ab("s", ["open", evil, "%PATH%", "a|b<c>d^e"], "in", { bin: fake });
  assert.deepEqual(data.argv, ["--session", "s", "--json", "open", evil, "%PATH%", "a|b<c>d^e"]);
  assert.equal(data.stdin, "in");
});

test("browser: a hung agent-browser call throws on timeout", () => {
  assert.throws(() => ab("s", ["hang"], undefined, { bin: fake, timeout: 400 }), /timed out/);
});
