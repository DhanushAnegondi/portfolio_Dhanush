// Contribution calendar (DESIGN.md "Now and contributions"). Server component, ground only, no panel.
// Square 10px cells with 2px gaps, no radius, 53 week columns from 768px and the last 26 below (the first
// 27 columns are `hidden md:flex`). Level ladder (O1-E, owner): GitHub's greens, --cal-0 (the surface) to
// --cal-4, per theme in v3.css. Each cell carries its fetched date and count for the hover island
// (CalendarHover). The grid is aria-hidden and carries no focus stop; the text summary beside it holds the
// source's own total and the fetch time. When the source failed (D21) a plain profile link stands in, with no error text.
import { cn } from "@/lib/ui/cn";
import CalendarHover from "./CalendarHover";
import { PHONE_WEEKS, buildGrid, formatFetched, monthLabels, summarize } from "@/lib/calendar";

// Whole class names so Tailwind generates them.
const LEVEL = ["bg-cal-0", "bg-cal-1", "bg-cal-2", "bg-cal-3", "bg-cal-4"];

export function FetchedAt({ fetchedAt, className }) {
  const text = formatFetched(fetchedAt);
  if (!text) return null;
  return (
    <p data-fetched="" className={cn("m-0 font-mono text-mono text-fg-muted", className)}>
      Fetched <time dateTime={fetchedAt}>{text}</time>
    </p>
  );
}

function Grid({ data }) {
  const grid = buildGrid(data.weeks);
  const labels = new Map(monthLabels(grid).map((l) => [l.col, l.label]));
  const hiddenBefore = Math.max(0, grid.length - PHONE_WEEKS);
  return (
    <CalendarHover className="shrink-0 self-start">
      <div data-calendar-grid="" aria-hidden="true" className="flex gap-0.5">
        {grid.map((col, i) => (
          <div key={i} data-week="" className={cn("flex-col gap-0.5", i < hiddenBefore ? "hidden md:flex" : "flex")}>
            <span className="relative block h-5">
              {labels.has(i) && (
                <span data-month-label="" className="absolute left-0 top-0 whitespace-nowrap text-caption text-fg-muted">
                  {labels.get(i)}
                </span>
              )}
            </span>
            {col.map((cell, r) =>
              cell ? (
                <span
                  key={r}
                  data-cell=""
                  data-level={cell.level}
                  data-date={cell.date}
                  data-count={cell.count}
                  className={cn("block size-2.5", LEVEL[cell.level])}
                />
              ) : (
                <span key={r} className="block size-2.5" />
              ),
            )}
          </div>
        ))}
      </div>
    </CalendarHover>
  );
}

export default function ContributionCalendar({ view, fetchedAt, profile }) {
  if (view.kind !== "grid") {
    const href = view.href || profile?.href;
    if (!href) return null;
    return (
      <p className="m-0 text-body text-fg">
        The contribution calendar is on the GitHub profile:{" "}
        <a data-profile-link="" href={href} className="link inline-block py-0.5 [@media(pointer:coarse)]:py-2.5">
          {profile?.text || href}
        </a>
      </p>
    );
  }
  const summary = summarize(view.data);
  return (
    <div data-calendar="" className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
      <Grid data={view.data} />
      <div data-calendar-summary="" className="min-w-0">
        {summary.text && (
          <p className="m-0 text-body text-fg">
            {summary.lead} <span className="whitespace-nowrap">{summary.fromText}</span> and{" "}
            <span className="whitespace-nowrap">{summary.toText}</span>.
          </p>
        )}
        <FetchedAt fetchedAt={fetchedAt} className="mt-2" />
      </div>
    </div>
  );
}
