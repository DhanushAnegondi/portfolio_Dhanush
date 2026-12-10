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
  assert.equal(monogram("Talanton Technologies, Liberty Mutual engagement"), "T");
  assert.equal(monogram("JNTU Hyderabad"), "J");
  assert.equal(monogram(""), "");
});

test("real timeline: six year groups 2025 2024 2023 2022 2020 2017, sides L R L R L R", async () => {
  const { getTimeline } = await content();
  const { groupByYear } = await tl();
  const g = groupByYear(getTimeline());
  assert.deepEqual(g.map((x) => x.year), ["2025", "2024", "2023", "2022", "2020", "2017"]);
  assert.deepEqual(g.flatMap((x) => x.entries.map((e) => e.side)), ["left", "right", "left", "right", "left", "right"]);
});

test("markFor (D14): own mark only for Indiana University (role and M.S.); Talanton, Rocket, Cognizant (illegible wordmark), JNTU get none", async () => {
  const { getTimeline } = await content();
  const { markFor } = await tl();
  const byTitle = Object.fromEntries(getTimeline().map((e) => [e.title, markFor(e)]));
  assert.equal(byTitle["Talanton Technologies, Liberty Mutual engagement"], null);
  assert.equal(byTitle["Rocket Companies, Core Digital Media"], null);
  assert.equal(byTitle["Indiana University, HuBMAP"], "/logos/indiana-university.svg");
  assert.equal(byTitle["Cognizant, client E*Trade"], null);
  assert.equal(byTitle["M.S. Data Science"], "/logos/indiana-university.svg");
  assert.equal(byTitle["B.E. Electronics and Communication"], null);
});

test("markFor: never the Liberty Mutual or Rocket Mortgage logos (client and related brand)", async () => {
  const { getTimeline } = await content();
  const { markFor } = await tl();
  for (const e of getTimeline()) {
    const src = markFor(e);
    assert.ok(src === null || !/liberty-mutual|rocket-mortgage/.test(src), `${e.title} -> ${src}`);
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
