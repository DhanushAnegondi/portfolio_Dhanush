// V18: pure logic of the Now section (lib/calendar.js). Expectations are hand-derived from calendar
// arithmetic (dates counted from a known Sunday) and from the live capture
// tests/fixtures/github/contrib-calendar.html (first day 2025-12-07, a Sunday; last 2026-12-10, a Thursday).
// Nothing here recomputes a value the way the code does.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
// Late import so a missing module fails each test on its own.
const cal = () => import("../../lib/calendar.js");
const gh = () => import("../../lib/github/contributions.js");

const weekday = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();
const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const day = (date, count = 0, level = 0) => ({ date, count, level });
// A week as the API normaliser returns it: consecutive days from `from`, Sunday-first week columns.
const days = (start, counts) => counts.map((c, i) => day(addDays(start, i), c, c > 0 ? 1 : 0));

test("buildGrid: the real capture is 53 columns of 7 rows, every cell in the row of its weekday", async () => {
  const { buildGrid } = await cal();
  const { parseCalendarHtml } = await gh();
  const data = parseCalendarHtml(readFileSync(join(ROOT, "tests/fixtures/github/contrib-calendar.html"), "utf8"));
  const grid = buildGrid(data.weeks);
  assert.equal(grid.length, 53);
  assert.ok(grid.every((col) => col.length === 7));
  assert.equal(grid[0][0].date, "2025-12-07"); // Sunday, top-left
  for (const col of grid) {
    col.forEach((cell, row) => {
      if (cell) assert.equal(weekday(cell.date), row, `${cell.date} sits in row ${row}`);
    });
  }
  // 52 full weeks plus Sunday to Thursday of the last one (2026-12-06 .. 2026-12-10).
  assert.equal(grid.flat().filter(Boolean).length, 52 * 7 + 5);
  assert.deepEqual(grid[52].map((c) => c && c.date), ["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", null, null]);
});

test("buildGrid: a short first week is padded above its first day, a short last week below its last", async () => {
  const { buildGrid } = await cal();
  // 2026-01-07 is a Wednesday (2026-01-04 is a Sunday); 2026-01-18 is a Sunday, 2026-01-20 a Tuesday.
  const weeks = [days("2026-01-07", [1, 2, 3, 4]), days("2026-01-11", [0, 0, 0, 0, 0, 0, 5]), days("2026-01-18", [1, 1, 1])];
  const grid = buildGrid(weeks);
  assert.equal(grid.length, 3);
  assert.deepEqual(grid[0].map((c) => c && c.date), [null, null, null, "2026-01-07", "2026-01-08", "2026-01-09", "2026-01-10"]);
  assert.deepEqual(grid[2].map((c) => c && c.date), ["2026-01-18", "2026-01-19", "2026-01-20", null, null, null, null]);
});

test("buildGrid: a Sunday always starts its column at row 0", async () => {
  const { buildGrid } = await cal();
  const grid = buildGrid([days("2026-03-01", [0, 0, 0, 0, 0, 0, 0])]); // 2026-03-01 is a Sunday
  assert.equal(grid[0][0].date, "2026-03-01");
  assert.equal(grid[0][6].date, "2026-03-07");
});

test("buildGrid: more than 53 weeks keeps the newest 53", async () => {
  const { buildGrid } = await cal();
  const weeks = Array.from({ length: 55 }, (_, i) => days(addDays("2025-01-05", i * 7), [0, 0, 0, 0, 0, 0, 0])); // 2025-01-05 is a Sunday
  const grid = buildGrid(weeks);
  assert.equal(grid.length, 53);
  assert.equal(grid[0][0].date, "2025-01-19"); // two weeks dropped from the front
});

test("buildGrid: levels 0 to 4 are kept, anything else reads as 0", async () => {
  const { buildGrid } = await cal();
  const week = [0, 1, 2, 3, 4, 5, -1].map((level, i) => ({ date: addDays("2026-03-01", i), count: level, level }));
  week[0].level = 0;
  const grid = buildGrid([week]);
  assert.deepEqual(grid[0].map((c) => c.level), [0, 1, 2, 3, 4, 0, 0]);
  const odd = buildGrid([[{ date: "2026-03-01", count: 1, level: 2.5 }, { date: "2026-03-02", count: 1 }]]);
  assert.deepEqual(odd[0].slice(0, 2).map((c) => c.level), [0, 0]);
});

test("monthLabels: the real capture is labelled on the column holding the 1st of each month", async () => {
  const { buildGrid, monthLabels } = await cal();
  const { parseCalendarHtml } = await gh();
  const data = parseCalendarHtml(readFileSync(join(ROOT, "tests/fixtures/github/contrib-calendar.html"), "utf8"));
  // Column i starts on 2025-12-07 + 7i days. Counted by hand: Jan 1 (Thu) is in column 3, Feb 1 (Sun) in 8,
  // Mar 1 (Sun) in 12, Apr 1 (Wed) in 16, May 1 (Fri) in 20, Jun 1 (Mon) in 25, Jul 1 (Wed) in 29,
  // Aug 1 (Sat) in 33, Sep 1 (Tue) in 38, Oct 1 (Thu) in 42, Nov 1 (Sun) in 47, Dec 1 (Tue) in 51.
  assert.deepEqual(monthLabels(buildGrid(data.weeks)), [
    { col: 3, label: "Jan" },
    { col: 8, label: "Feb" },
    { col: 12, label: "Mar" },
    { col: 16, label: "Apr" },
    { col: 20, label: "May" },
    { col: 25, label: "Jun" },
    { col: 29, label: "Jul" },
    { col: 33, label: "Aug" },
    { col: 38, label: "Sep" },
    { col: 42, label: "Oct" },
    { col: 47, label: "Nov" },
    { col: 51, label: "Dec" },
  ]);
});

test("monthLabels: no label for a month whose 1st is not in the grid", async () => {
  const { buildGrid, monthLabels } = await cal();
  const grid = buildGrid([days("2026-02-08", [0, 0, 0, 0, 0, 0, 0]), days("2026-02-15", [0, 0, 0, 0, 0, 0, 0])]);
  assert.deepEqual(monthLabels(grid), []);
});

test("summarize: total, active days and the date range, in words", async () => {
  const { summarize } = await cal();
  // 2026-01-04 (Sun) .. 2026-01-10 (Sat) = 0,1,0,2,0,0,0 ; 2026-01-11 (Sun) .. 2026-01-12 (Mon) = 0,0.
  const data = { total: 3, weeks: [days("2026-01-04", [0, 1, 0, 2, 0, 0, 0]), days("2026-01-11", [0, 0])] };
  const s = summarize(data);
  assert.equal(s.total, 3);
  assert.equal(s.activeDays, 2);
  assert.equal(s.from, "2026-01-04");
  assert.equal(s.to, "2026-01-12");
  assert.equal(s.text, "3 contributions on 2 days between 4 Jan 2026 and 12 Jan 2026.");
});

test("summarize: singular forms and a thousands separator, using the API's own total", async () => {
  const { summarize } = await cal();
  assert.equal(summarize({ total: 1, weeks: [days("2026-01-04", [1])] }).text, "1 contribution on 1 day between 4 Jan 2026 and 4 Jan 2026.");
  // The total is the one the source reported, not re-added from the cells.
  assert.equal(summarize({ total: 1138, weeks: [days("2026-01-04", [1])] }).text, "1,138 contributions on 1 day between 4 Jan 2026 and 4 Jan 2026.");
});

test("summarize: the real capture's total equals the sum of its tool-tip counts, read straight from the HTML", async () => {
  const { summarize } = await cal();
  const { parseCalendarHtml } = await gh();
  const html = readFileSync(join(ROOT, "tests/fixtures/github/contrib-calendar.html"), "utf8");
  const fromHtml = [...html.matchAll(/>\s*([\d,]+)\s+contributions?\s+on\b/g)].reduce((s, m) => s + Number(m[1].replace(/,/g, "")), 0);
  const s = summarize(parseCalendarHtml(html));
  assert.equal(s.total, fromHtml);
  assert.ok(s.text.startsWith(`${fromHtml.toLocaleString("en-US")} contributions on `));
  assert.ok(s.text.endsWith("between 7 Dec 2025 and 10 Dec 2026."));
});

test("formatFetched and formatPushed: fixed UTC wording, never the viewer's locale", async () => {
  const { formatFetched, formatPushed } = await cal();
  assert.equal(formatFetched("2026-12-10T14:05:09.000Z"), "10 Dec 2026, 14:05 UTC");
  assert.equal(formatFetched("2026-01-02T00:07:00Z"), "2 Jan 2026, 00:07 UTC");
  assert.equal(formatPushed("2026-12-07T23:59:59Z"), "7 Dec");
  assert.equal(formatFetched("not a date"), null);
  assert.equal(formatPushed(undefined), null);
});

test("chooseNow: data shows the calendar grid; a failed source shows a profile link and nothing about the failure", async () => {
  const { chooseNow } = await cal();
  const data = { total: 0, weeks: [] };
  const ok = chooseNow({ calendar: { ok: true, source: "html", data, attempts: [] }, repos: { ok: true, repos: [] } });
  assert.deepEqual(ok.calendar, { kind: "grid", data });
  const failed = chooseNow({
    calendar: { ok: false, fallback: "profile-link", href: "https://github.com/someone", attempts: [{ source: "all", ok: false, reason: "GITHUB_DATA=fail" }] },
    repos: { ok: true, repos: [] },
  });
  // Exactly kind and href: the attempts and their reasons never reach the page (D21).
  assert.deepEqual(failed.calendar, { kind: "profile-link", href: "https://github.com/someone" });
});

test("chooseNow: repos are a list, an honest empty state, or the Recent work fallback", async () => {
  const { chooseNow } = await cal();
  const cOk = { ok: true, source: "html", data: { total: 0, weeks: [] }, attempts: [] };
  const rows = [{ name: "a", description: null, url: "https://github.com/x/a", pushedAt: "2026-12-09T10:00:00Z", language: null }];
  assert.deepEqual(chooseNow({ calendar: cOk, repos: { ok: true, source: "rest", repos: rows } }).repos, { kind: "list", repos: rows });
  assert.deepEqual(chooseNow({ calendar: cOk, repos: { ok: true, source: "rest", repos: [] } }).repos, { kind: "empty" });
  assert.deepEqual(chooseNow({ calendar: cOk, repos: { ok: false, fallback: "recent-work", attempts: [] } }).repos, { kind: "recent-work" });
});

test("chooseNow: a missing result falls back, it never throws", async () => {
  const { chooseNow } = await cal();
  const v = chooseNow({});
  assert.equal(v.calendar.kind, "profile-link");
  assert.equal(v.repos.kind, "recent-work");
});

test("EMPTY_REPOS_TEXT states plainly that nothing was pushed", async () => {
  const { EMPTY_REPOS_TEXT } = await cal();
  assert.equal(EMPTY_REPOS_TEXT, "No public pushes in the last 7 days.");
});

// O1-E: hover label and tooltip placement. Expectations are literals counted by hand from the calendar
// (2026-12-10 is a Thursday) and from the owner's wording, not recomputed.
test("dayLabel: plural, singular and zero wording with a Mon D, YYYY date", async () => {
  const { dayLabel } = await cal();
  assert.equal(dayLabel("2026-12-10", 5), "5 contributions on Dec 10, 2026");
  assert.equal(dayLabel("2026-01-04", 1), "1 contribution on Jan 4, 2026");
  assert.equal(dayLabel("2025-12-07", 0), "No contributions on Dec 7, 2025");
  assert.equal(dayLabel("2026-03-01", 1138), "1,138 contributions on Mar 1, 2026");
  assert.equal(dayLabel("nope", 3), null);
  assert.equal(dayLabel("2026-12-10", -1), null);
  assert.equal(dayLabel("2026-12-10", undefined), null);
});

test("buildGrid keeps the fetched date and count on every cell (the hover reads them from the data)", async () => {
  const { buildGrid } = await cal();
  const grid = buildGrid([days("2026-01-04", [0, 7, 0, 2, 0, 0, 0])]);
  assert.deepEqual(grid[0].map((c) => [c.date, c.count]), [
    ["2026-01-04", 0], ["2026-01-05", 7], ["2026-01-06", 0], ["2026-01-07", 2], ["2026-01-08", 0], ["2026-01-09", 0], ["2026-01-10", 0],
  ]);
});

test("placeTip: centred above the cell, clamped inside the box on both sides, flips below at the top", async () => {
  const { placeTip } = await cal();
  const box = { left: 100, top: 50, right: 700, bottom: 400 };
  const tip = { w: 160, h: 28 };
  // centre above: cell x 300..310, tip left = 305 - 80 = 225, top = 200 - 28 - 6 = 166
  assert.deepEqual(placeTip({ cell: { left: 300, top: 200, right: 310, bottom: 210 }, tip, box }), { left: 225, top: 166 });
  // near the left edge: clamped to box.left
  assert.equal(placeTip({ cell: { left: 102, top: 200, right: 112, bottom: 210 }, tip, box }).left, 100);
  // near the right edge: clamped so the tip ends at box.right (700 - 160)
  assert.equal(placeTip({ cell: { left: 690, top: 200, right: 700, bottom: 210 }, tip, box }).left, 540);
  // no room above (cell top 60, tip would start at 60-28-6 = 26 < 50): below the cell, 210+6 = 216 for a cell 200..210
  assert.equal(placeTip({ cell: { left: 300, top: 60, right: 310, bottom: 70 }, tip, box }).top, 76);
});
