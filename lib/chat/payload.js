// The widget's UI history carries things /api/chat must never see: the greeting (the API requires
// the history to start with the visitor), error lines, and questions that failed (their reply never
// came, so keeping them would break alternation on the next send).
export function toApiMessages(uiMessages) {
  const out = [];
  for (const m of uiMessages) {
    if (m.kind === "error" || m.failed) continue;
    if (out.length === 0 && m.role !== "user") continue;
    out.push({ role: m.role, content: m.content });
  }
  return out;
}
