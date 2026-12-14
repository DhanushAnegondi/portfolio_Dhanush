// Where the log scrolls (pure). While steps stream it follows the bottom. When a reply arrives it shows the
// top of the new turn (or the question above it, see below), 12px of air above, so the first lines are not hidden under the answer's tail.
// Reduced motion: never smooth.
export const TURN_AIR = 12;

// When the visitor's question (questionTop) and the first ANSWER_PEEK px of the answer (offsetTop) fit the
// viewport together, the question stays at the top; otherwise the answer's own top does.
export const ANSWER_PEEK = 48;

export function scrollPlan({ loading, lastRole, offsetTop, reduced, questionTop, viewport }) {
  if (loading || lastRole !== "assistant") return { mode: "bottom" };
  const anchored = Number.isFinite(questionTop) && Number.isFinite(viewport) && questionTop <= offsetTop && offsetTop - questionTop + ANSWER_PEEK <= viewport;
  return { mode: "turn", top: Math.max(0, (anchored ? questionTop : offsetTop) - TURN_AIR), smooth: !reduced };
}
