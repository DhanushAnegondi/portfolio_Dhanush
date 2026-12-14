// The visible steps of one answer, driven only by real stream events (SPEC "Streaming stages"). A step is
// never added for something that did not happen. Pure: no React, no timers (pace.js delays display).
// steps: [{ key, status: "active" | "done", passages?, items? }], only the last one is active.
const FINISHED = (steps) => steps.map((s) => (s.status === "done" ? s : { ...s, status: "done" }));
const finite = (n) => Number.isInteger(n) && n > 0;

// The question is on its way: the first step is the visitor's own send, not a server claim.
export const startProgress = () => ({ steps: [{ key: "read", status: "active" }] });

const has = (p, key) => p.steps.some((s) => s.key === key);
const push = (p, step) => ({ steps: [...FINISHED(p.steps), { ...step, status: "active" }] });

export function advance(progress, event) {
  if (!progress || !event || typeof event !== "object") return progress;
  if (event.type === "stage") {
    const key = event.stage;
    if (key === "read" || has(progress, key)) return progress;
    if (key === "search") return push(progress, { key, ...(finite(event.passages) ? { passages: event.passages } : {}) });
    if (key === "write" || key === "verify") return push(progress, { key });
    return progress;
  }
  if (event.type === "sources" && !has(progress, "sources")) {
    const items = cleanSources(event.items);
    return items.length ? push(progress, { key: "sources", items }) : progress;
  }
  return progress;
}

// Title, slug and role as trimmed strings; no blanks, no repeated titles, at most 4 (the server's cap).
export function cleanSources(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const it of list) {
    const title = typeof it?.title === "string" ? it.title.trim() : "";
    if (!title || out.some((o) => o.title === title)) continue;
    out.push({ slug: typeof it.slug === "string" ? it.slug : "", title, role: typeof it.role === "string" ? it.role : "" });
    if (out.length === 4) break;
  }
  return out;
}

export function stepLabel(step) {
  switch (step.key) {
    case "read":
      return "Reading your question";
    case "search":
      return finite(step.passages) ? `Searching ${step.passages} passages across his roles and projects` : "Searching his roles and projects";
    case "sources":
      return `Found in ${step.items.length} ${step.items.length === 1 ? "document" : "documents"}`;
    case "write":
      return "Writing the answer";
    default:
      return "Checking each fact against his record";
  }
}

// The quiet line that replaces the live list once the answer is in. An answer that never searched
// (out of scope) has nothing to summarise, so no line.
export function summarize(progress, sources = []) {
  const search = progress?.steps.find((s) => s.key === "search");
  if (!search) return null;
  const n = sources.length;
  const passages = finite(search.passages) ? `${search.passages} ${search.passages === 1 ? "passage" : "passages"}` : "his documents";
  const line = `Searched ${passages}${n ? `, ${n} ${n === 1 ? "source" : "sources"}` : ""}`;
  return { line, steps: FINISHED(progress.steps) };
}
