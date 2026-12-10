// Which section the dock marks current (DESIGN.md "Dock (D08)"). Pure: the dock feeds it the latest
// IntersectionObserver entry per section; no DOM, no timers.
import { SECTIONS } from "./sections.js";

// The five dock links in page order. The hero is not a dock item (owner rule, D08).
export const DOCK_SECTIONS = Object.freeze(SECTIONS.filter((s) => s.id !== "top"));

// A thin band across the middle 10% of the viewport; a section is "current" while it crosses it.
// The band is shorter than the 96px phone section gap, so one section owns it at a time; the gap keeps the last pick.
export const BAND_MARGIN = "-45% 0px -45% 0px";

// Window event the dock and the palette fire on a jump: detail { id }. The dock keeps that id current until the
// next user scroll input (wheel, touch, scroll keys, scrollbar press) or history navigation.
export const JUMP_EVENT = "nav:jump";

// entries: [{ id, isIntersecting, visible }] with `visible` the px of the section inside the band.
// order: every observed id in page order. current: the id chosen last time (kept through a gap).
// atTop: the page is at its very top; the first section (the hero) is reported even when a later
// section already sits in the band. atBottom: the page is at its very end; the last section wins even
// when it is too short to reach the band (atBottom beats atTop). Ties go to the later section in page order (the one being scrolled into).
// intent: the id of a dock or palette jump still in force (see JUMP_EVENT); it beats the band and both page ends,
// because a short section above a long one (Contact above Now) never reaches the band. Unknown ids are ignored.
export function pickActive(entries, { order, atTop = false, atBottom = false, current = null, intent = null }) {
  if (intent && order.includes(intent)) return intent;
  if (atBottom) return order.length ? order[order.length - 1] : null;
  if (atTop) return order.length ? order[0] : null;
  let best = null;
  let bestVisible = 0;
  let bestRank = -1;
  for (const entry of entries) {
    const rank = order.indexOf(entry.id);
    if (rank < 0 || !entry.isIntersecting || !(entry.visible > 0)) continue;
    if (entry.visible > bestVisible || (entry.visible === bestVisible && rank > bestRank)) {
      best = entry.id;
      bestVisible = entry.visible;
      bestRank = rank;
    }
  }
  return best ?? current;
}
