// V14: pure timeline logic (lib/home/timeline.js). Expectations are hand-written entries and literals
// derived from DESIGN.md "Experience timeline (D42)" and D14, not from running the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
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

test("D49: at most one number per role in the highlights", async () => {
  const { getTimeline } = await content();
  for (const e of getTimeline().filter((x) => x.type === "role")) {
    const nums = e.bullets.join(" ").match(/\d+/g) || [];
    assert.ok(nums.length <= 1, `${e.title}: ${nums.join(",")}`);
  }
});
