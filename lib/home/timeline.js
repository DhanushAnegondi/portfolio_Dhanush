// V14: pure timeline logic (no JSX, no Node imports, safe in a client component). Side assignment, year
// grouping and company marks for DESIGN.md "Experience timeline (D42)" and D14.

// Entries alternate, the newest on the left. Phones ignore the side (one column).
export const sideFor = (index) => (index % 2 === 0 ? "left" : "right");

// Groups consecutive entries by the year they start (`start` is "YYYY-MM" for a role, "YYYY" for a
// degree). The side runs across groups, so the zig-zag never restarts at a year pill. Input is not mutated.
export function groupByYear(entries) {
  const groups = [];
  entries.forEach((e, i) => {
    const year = String(e.start || "").slice(0, 4);
    if (!groups.length || groups.at(-1).year !== year) groups.push({ year, entries: [] });
    groups.at(-1).entries.push({ ...e, side: sideFor(i) });
  });
  return groups;
}

export const monogram = (name) => (name ? String(name).trim().charAt(0).toUpperCase() : "");

// D14: a mark is used only when it is the employer's or school's own mark. Rocket Mortgage is a related
// brand of Rocket Companies, so it is not used (monogram); Rocket has no mark in public/logos/.
// Cognizant's own file (public/logos/cognizant.svg) is a 5.3:1 wordmark that renders about 5px tall in
// the 24px tile, unreadable, so it gets a monogram too; add
// { name: /^Cognizant\b/, src: "/logos/cognizant.svg" } here to use it.
const OWN_MARKS = [{ name: /^Indiana University\b/, src: "/logos/indiana-university.svg" }];

// The own-mark path for a getTimeline() entry, else null (the caller draws a monogram).
export function markFor(entry) {
  const name = entry.type === "degree" ? entry.school : entry.title;
  const hit = name ? OWN_MARKS.find((m) => m.name.test(name)) : null;
  return hit ? hit.src : null;
}

// The current role is confidential: its display title is "Confidential client" and its mark is a lock.
export const isConfidential = (entry) => entry?.type === "role" && entry.title === "Confidential client";
