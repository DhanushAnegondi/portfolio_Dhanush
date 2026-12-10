// What each motion becomes under prefers-reduced-motion: reduce (DESIGN.md, Reduced motion).
export const REDUCED = Object.freeze({
  lenis: "off",
  reveals: "none",
  blurReveal: "plain-text",
  character: "static-frame",
  dockIndicator: "instant",
  cardFolder: "opacity-swap",
  timelineDisclosure: "instant",
  listFade: "static",
  themeSwitch: "instant",
  hoverCardChat: "instant",
  palette: "instant",
});

export function prefersReducedMotion(win) {
  if (!win || typeof win.matchMedia !== "function") return false;
  return win.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
