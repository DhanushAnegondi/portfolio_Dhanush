// V18: pure logic for the Now section. No JSX, no Next, no I/O, so `node --test` imports it.
// Input is the normalised calendar from lib/github/contributions.js:
//   { total, weeks: Array<Array<{ date: 'YYYY-MM-DD', count, level }>> }  (Sunday-first week columns)
// Dates are read and written in UTC, so the server and any viewer agree on the same day.

export const WEEKS = 53;
export const PHONE_WEEKS = 26;
export const EMPTY_REPOS_TEXT = "No public pushes in the last 7 days.";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const utc = (date) => new Date(`${date}T00:00:00Z`);
const level = (l) => (Number.isInteger(l) && l >= 0 && l <= 4 ? l : 0);

// weeks -> columns of 7 rows, row 0 = Sunday. The row comes from the day's own weekday, never from its
// position in the week, so a short first or last week is padded with null on the right side.
export function buildGrid(weeks) {
  return (weeks || []).slice(-WEEKS).map((week) => {
    const col = Array.from({ length: 7 }, () => null);
    for (const d of week) col[utc(d.date).getUTCDay()] = { date: d.date, count: d.count, level: level(d.level) };
    return col;
  });
}

// Month names sit on the column that holds the 1st of the month. A month whose 1st is not in the grid
// (the first partial month) gets no label, so two labels are never closer than four columns.
export function monthLabels(grid) {
  const out = [];
  grid.forEach((col, i) => {
    const first = col.find((c) => c && c.date.endsWith("-01"));
    if (first) out.push({ col: i, label: MONTHS[utc(first.date).getUTCMonth()] });
  });
  return out;
}

const dmy = (date) => {
  const d = utc(date);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
// Hover label for one day: "5 contributions on Dec 10, 2026", "1 contribution on ...", "No contributions on ...".
// Date and count come from the fetched cell; anything malformed gives null so the caller shows nothing.
export function dayLabel(date, count) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date)) || !Number.isInteger(count) || count < 0) return null;
  const d = utc(date);
  if (Number.isNaN(d.getTime())) return null;
  const when = `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
  if (count === 0) return `No contributions on ${when}`;
  return `${plural(count, "contribution", "contributions")} on ${when}`;
}

// Tooltip position (viewport px) for a cell: centred above it with a 6px gap, clamped to `box` on both
// sides, flipped below the cell when there is no room above. cell and box are { left, top, right, bottom }.
export function placeTip({ cell, tip, box, gap = 6 }) {
  const centre = (cell.left + cell.right) / 2;
  const left = Math.max(box.left, Math.min(centre - tip.w / 2, box.right - tip.w));
  const above = cell.top - tip.h - gap;
  return { left, top: above >= box.top ? above : cell.bottom + gap };
}

const plural = (n, one, many) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

// The source's own total, the count of days with a contribution, and the date range, as one sentence
// for the text that sits beside the (aria-hidden) grid.
export function summarize(data) {
  const cells = (data?.weeks || []).flat();
  const from = cells.length ? cells[0].date : null;
  const to = cells.length ? cells[cells.length - 1].date : null;
  const activeDays = cells.filter((c) => c.count > 0).length;
  const total = data?.total ?? 0;
  const lead = `${plural(total, "contribution", "contributions")} on ${plural(activeDays, "day", "days")} between`;
  const fromText = from ? dmy(from) : null;
  const toText = to ? dmy(to) : null;
  const text = from ? `${lead} ${fromText} and ${toText}.` : "";
  // lead, fromText and toText let the page keep each date on one line; text is the same sentence whole.
  return { total, activeDays, from, to, lead, fromText, toText, text };
}

const valid = (iso) => {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : new Date(t);
};

export function formatFetched(iso) {
  const d = valid(iso);
  if (!d) return null;
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${hh}:${mm} UTC`;
}

export function formatPushed(iso) {
  const d = valid(iso);
  return d ? `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}` : null;
}

// The fail-vs-data choice (D21). A source that failed carries `attempts` and reasons; the view keeps only
// what the page may show, so a failure can never leak into the markup as text.
export function chooseNow({ calendar, repos } = {}) {
  const cal = calendar?.ok ? { kind: "grid", data: calendar.data } : { kind: "profile-link", href: calendar?.href ?? null };
  let rep;
  if (!repos?.ok) rep = { kind: "recent-work" };
  else if (repos.repos.length === 0) rep = { kind: "empty" };
  else rep = { kind: "list", repos: repos.repos };
  return { calendar: cal, repos: rep };
}
