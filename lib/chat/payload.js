// The widget's UI history carries things /api/chat must never see: the greeting (the API requires
// the history to start with the visitor), error lines, and questions that failed (their reply never
// came, so keeping them would break alternation on the next send).
//
// Every assistant turn the server accepts carries the `sig` it issued with that reply. A turn with no
// sig cannot be verified, so it is never sent; its preceding question goes with it so roles still
// alternate. `sig` is stripped from user turns (the server ignores it there).
export function toApiMessages(uiMessages) {
  const out = [];
  for (const m of uiMessages) {
    if (m.kind === "error" || m.failed) continue;
    if (out.length === 0 && m.role !== "user") continue;
    if (m.role === "assistant") {
      if (typeof m.sig !== "string" || !m.sig) {
        if (out[out.length - 1]?.role === "user") out.pop();
        continue;
      }
      out.push({ role: "assistant", content: m.content, sig: m.sig });
    } else {
      out.push({ role: m.role, content: m.content });
    }
  }
  return out;
}
