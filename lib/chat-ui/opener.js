// What the input holds when the panel is opened by assistant:open. It only pre-fills: a send costs one of
// the visitor's 3 questions, so the visitor decides.
import { MAX_CHARS } from "../chat/widgetState.js";

export function openerToInput(detail, projects = []) {
  if (!detail || typeof detail !== "object") return "";
  if (detail.source === "project-card" && typeof detail.project === "string" && detail.project) {
    const hit = Array.isArray(projects) ? projects.find((p) => p.slug === detail.project) : null;
    return `What is the ${hit?.title || detail.project} project?`;
  }
  if (detail.source === "palette" && typeof detail.text === "string") return detail.text.slice(0, MAX_CHARS);
  return "";
}
