// Where the log scrolls (pure). While steps stream it follows the bottom. When a reply arrives it shows the
// top of the new turn, 12px of air above, so the first lines are not hidden under the answer's tail.
// Reduced motion: never smooth.
export const TURN_AIR = 12;

export function scrollPlan({ loading, lastRole, offsetTop, reduced }) {
  if (loading || lastRole !== "assistant") return { mode: "bottom" };
  return { mode: "turn", top: Math.max(0, offsetTop - TURN_AIR), smooth: !reduced };
}
