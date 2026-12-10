// Section reveal config as data (DESIGN.md Motion: "section head and first block fade up 12px once").
// Keys are the section ids (lib/nav/sections.js). The hero (id "top"), the dock and any unknown id have no
// entry, so they never hide. Reduced motion returns null: content stays visible from first paint, no tween.
import { REDUCED } from "./reduced.js";

const FADE_UP = {
  y: 12,
  once: true,
  durToken: "--dur-4",
  durFallbackMs: 560,
  ease: "0.23,1,0.32,1", // --ease-out
  startAt: 0.88,
  start: "top 88%",
};

const entry = () => Object.freeze({ ...FADE_UP });

export const REVEALS = Object.freeze({
  experience: entry(),
  projects: entry(),
  stack: entry(),
  contact: entry(),
  now: entry(),
});

export function revealFor(id, { reduced = false } = {}) {
  if (reduced && REDUCED.reveals === "none") return null;
  return Object.hasOwn(REVEALS, id) ? REVEALS[id] : null;
}

// A block already inside the first 88% of the viewport is never hidden.
export function startsBelowFold(top, innerHeight, startAt) {
  return top >= innerHeight * startAt;
}
