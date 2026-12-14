// V14: pure timeline logic (lib/home/timeline.js). Expectations are hand-written entries and literals
// derived from DESIGN.md "Experience timeline (D42)" and D14, not from running the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
// Late imports so a missing module fails each test on its own.
const tl = () => import("../../lib/home/timeline.js");
const content = () => import("../../lib/home/content.js");

test("sideFor: alternates, first entry on the left", async () => {
  const { sideFor } = await tl();
  assert.deepEqual([0, 1, 2, 3, 4].map(sideFor), ["left", "right", "left", "right", "left"]);
});

test("groupByYear: one group per start year, newest first order kept, sides alternate across groups", async () => {
  const { groupByYear } = await tl();
  const entries = [
    { title: "a", start: "2025-09" },
    { title: "b", start: "2025-02" },
    { title: "c", start: "2024-05" },
    { title: "d", start: "2022" },
  ];
  const g = groupByYear(entries);
  assert.deepEqual(g.map((x) => x.year), ["2025", "2024", "2022"]);
  assert.deepEqual(g.map((x) => x.entries.map((e) => e.title)), [["a", "b"], ["c"], ["d"]]);
  assert.deepEqual(g.flatMap((x) => x.entries.map((e) => e.side)), ["left", "right", "left", "right"]);
});

test("groupByYear: does not mutate its input and keeps every field", async () => {
  const { groupByYear } = await tl();
  const entries = [{ title: "a", start: "2025-09", current: true, bullets: ["x"] }];
  const g = groupByYear(entries);
  assert.equal("side" in entries[0], false);
  assert.equal(g[0].entries[0].current, true);
  assert.deepEqual(g[0].entries[0].bullets, ["x"]);
});

test("groupByYear: empty input gives no groups", async () => {
  const { groupByYear } = await tl();
  assert.deepEqual(groupByYear([]), []);
});

test("monogram: first letter of the name", async () => {
  const { monogram } = await tl();
  assert.equal(monogram("Rocket Companies, Core Digital Media"), "R");
  assert.equal(monogram("Cognizant, client E*Trade"), "C");
  assert.equal(monogram(""), "");
});

test("isConfidential: only the current role titled Confidential client", async () => {
  const { isConfidential } = await tl();
  assert.equal(isConfidential({ type: "role", title: "Confidential client", current: true }), true);
  assert.equal(isConfidential({ type: "role", title: "Confidential client" }), true);
  assert.equal(isConfidential({ type: "role", title: "Rocket Companies, Core Digital Media" }), false);
  assert.equal(isConfidential({ type: "degree", title: "M.S. Data Science", school: "Indiana University Bloomington" }), false);
  assert.equal(isConfidential({}), false);
});

test("real timeline: year groups from the real entries, sides alternate", async () => {
  const { getTimeline } = await content();
  const { groupByYear } = await tl();
  const g = groupByYear(getTimeline());
  assert.deepEqual(g.map((x) => x.year), ["2025", "2024", "2023", "2022", "2020"]);
  assert.deepEqual(g.flatMap((x) => x.entries.map((e) => e.side)), ["left", "right", "left", "right", "left"]);
});

test("markFor (D14): own mark only for Indiana University (role and M.S.); the confidential role, Rocket, Cognizant (illegible wordmark) get none", async () => {
  const { getTimeline } = await content();
  const { markFor } = await tl();
  const byTitle = Object.fromEntries(getTimeline().map((e) => [e.title, markFor(e)]));
  assert.equal(byTitle["Confidential client"], null);
  assert.equal(byTitle["Rocket Companies, Core Digital Media"], null);
  assert.equal(byTitle["Indiana University, HuBMAP"], "/logos/indiana-university.svg");
  assert.equal(byTitle["Cognizant, client E*Trade"], null);
  assert.equal(byTitle["M.S. Data Science"], "/logos/indiana-university.svg");
  assert.equal(Object.keys(byTitle).length, 5);
});

test("isConfidential on the real entries: exactly the first, current role", async () => {
  const { getTimeline } = await content();
  const { isConfidential } = await tl();
  const flags = getTimeline().map((e) => isConfidential(e));
  assert.deepEqual(flags, [true, false, false, false, false]);
});

test("markFor: no client or related-brand logo path is ever returned", async () => {
  const { getTimeline } = await content();
  const { markFor } = await tl();
  for (const e of getTimeline()) {
    const src = markFor(e);
    assert.ok(src === null || /^\/logos\/indiana-university\.svg$/.test(src), `${e.title} -> ${src}`);
  }
});

test("markFor: every returned file exists under public/", async () => {
  const { getTimeline } = await content();
  const { markFor } = await tl();
  for (const e of getTimeline()) {
    const src = markFor(e);
    if (src) assert.ok(existsSync(join(ROOT, "public", src)), src);
  }
});

// D49 (one number per role) is retired for content/experience.md by the owner's request for stronger highlights
// (2026-12-14). What replaces it: every number in a role's highlights appears in that role's kb file or in
// kb/profile.md (where the production-AI figures are kept), so an invented number still fails. The private
// kb/NOTES.md and kb/PROVENANCE.md are not corpus: they are local-only and absent in CI.
const readKb = (p) => readFileSync(join(ROOT, p), "utf8").replace(/\r\n/g, "\n");
// A figure: digits with their thousands commas, decimal point and a glued suffix (%, +, M, K), e.g. 16.2M, 41%, 200+.
const FIGURES = /\d[\d,]*(?:\.\d+)?[%+MKkB]*/g;
const figuresOf = (text) => [...new Set(text.match(FIGURES) || [])].map((f) => f.replace(/[.,]$/, ""));
const ungrounded = (bullets, corpus) => figuresOf(bullets.join(" ")).filter((f) => !corpus.includes(f));

test("every number in a role's highlights is grounded in that role's kb file or kb/profile.md", async () => {
  const { getTimeline } = await content();
  const files = readKb("content/experience.md").match(/^derived_from:\n((?:  - .+\n)+)/m)[1].match(/kb\/[^\s]+/g);
  assert.equal(files.length, 4);
  const roles = getTimeline().filter((x) => x.type === "role");
  const profile = readKb("kb/profile.md");
  roles.forEach((e, i) => {
    const bad = ungrounded(e.bullets, `${readKb(files[i])}\n${profile}`);
    assert.deepEqual(bad, [], `${e.title}: not in ${files[i]} or kb/profile.md`);
  });
  // The rule is not vacuous: the highlights do carry figures, and the figure reader sees the shapes used.
  assert.ok(roles.every((e) => figuresOf(e.bullets.join(" ")).length >= 1));
  assert.deepEqual(figuresOf("16.2M rows, 41%, 200+ GB, 2.2 million, 5+ TB, 3+ hours."), ["16.2M", "41%", "200+", "2.2", "5+", "3+"]);
});

test("the grounding check catches an invented number and a figure borrowed from another role's file", async () => {
  const rocket = readKb("kb/experience/rocket-cdm.md");
  assert.deepEqual(ungrounded(["I cut load time by 87.3% across 6,431 jobs."], rocket), ["87.3%", "6,431"]);
  assert.deepEqual(ungrounded(["Resolved 41% of questions."], rocket), [], "a grounded figure passes");
  // 200+ is a Cognizant figure: it is not in the Rocket file, so a Rocket bullet using it is ungrounded.
  assert.ok(!rocket.includes("200+"));
  assert.deepEqual(ungrounded(["Handled 200+ GB a day."], rocket), ["200+"]);
});
