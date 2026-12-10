// V21: the command palette's rows (DESIGN.md "Command palette (D15)"): sections, projects, then the
// GitHub, LinkedIn and email links. Pure ESM, no JSX. The "Ask the assistant" row is added by filterRows.
const LINK_ORDER = ["github", "linkedin", "email"];

export function buildRows({ sections = [], projects = [], links = [] } = {}) {
  const rows = [];
  for (const s of sections) {
    rows.push({ id: `section:${s.id}`, group: "Sections", label: s.label, kind: "Section", action: { type: "section", id: s.id } });
  }
  for (const p of projects) {
    rows.push({ id: `project:${p.slug}`, group: "Projects", label: p.title, kind: p.kind || "Project", action: { type: "project", slug: p.slug } });
  }
  const rank = (id) => (LINK_ORDER.includes(id) ? LINK_ORDER.indexOf(id) : LINK_ORDER.length);
  const usable = links.filter((l) => l && l.href);
  // Array.prototype.sort is stable, so unknown link ids keep their input order after the three known ones.
  for (const l of [...usable].sort((a, b) => rank(a.id) - rank(b.id))) {
    rows.push({ id: `link:${l.id}`, group: "Links", label: l.label, kind: l.id === "email" ? "Email" : "Profile", action: { type: "link", href: l.href } });
  }
  return rows;
}
