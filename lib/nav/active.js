// Which section the dock marks current (DESIGN.md "Dock (D08)"). Pure: the dock feeds it the latest
// IntersectionObserver entry per section; no DOM, no timers.
import { SECTIONS } from "./sections.js";

// The five dock links in page order. The hero is not a dock item (owner rule, D08).
export const DOCK_SECTIONS = Object.freeze(SECTIONS.filter((s) => s.id !== "top"));

// A thin band across the middle 10% of the viewport; a section is "current" while it crosses it.
// The band is shorter than the 96px phone section gap, so one section owns it at a time; the gap keeps the last pick.
export const BAND_MARGIN = "-45% 0px -45% 0px";

// A section whose top is within this many px of the root scroll-padding-top line counts as resting on it (a jump, a hash load
// or a restored scroll lands there; fractional device pixels and Lenis easing can leave a pixel or two).
export const ANCHOR_TOLERANCE = 3;

// Pure: the id of the first section (in page order) whose top is within ANCHOR_TOLERANCE of `line`, else null.
// tops: [{ id, top }] viewport tops (getBoundingClientRect().top); line: the computed scroll-padding-top in px.
export function anchoredId(tops, line) {
  for (const t of tops) if (Math.abs(t.top - line) <= ANCHOR_TOLERANCE) return t.id;
  return null;
}

// Pure: a deep link or Back names a dock section in the URL hash; it is current when its top sits between the line and `limit`
// (the band's top edge, px): the page landed on it, even if the layout above it moved a little after the browser scrolled.
// A hash that names a section scrolled far away, or a non-dock id, gives null. tops: [{ id, top }] of the dock sections.
export function hashIntent(hash, tops, limit) {
  const id = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  const t = tops.find((x) => x.id === id);
  return t && t.top >= -ANCHOR_TOLERANCE && t.top < limit ? id : null;
}

// Window event the dock and the palette fire on a jump: detail { id }. The dock keeps that id current until the
// next user scroll input (wheel, touch move, scroll keys, scrollbar press) or history navigation.
export const JUMP_EVENT = "nav:jump";

// entries: [{ id, isIntersecting, visible }] with `visible` the px of the section inside the band.
// order: every observed id in page order. current: the id chosen last time (kept through a gap).
// atTop: the page is at its very top; the first section (the hero) is reported even when a later
// section already sits in the band. atBottom: the page is at its very end; the last section wins even
// when it is too short to reach the band (atBottom beats atTop). Ties go to the later section in page order (the one being scrolled into).
// intent: the id of a dock or palette jump still in force (see JUMP_EVENT); it beats the band and both page ends,
// because a short section above a long one (Contact above Now) never reaches the band. Unknown ids are ignored.
// anchored: the id of the dock section whose top rests on the scroll-padding line (see ANCHOR_TOLERANCE); it needs no event, so it
// covers deep links, history restoration and taps. It beats the band and the top edge; an intent and the bottom edge beat it.
export function pickActive(entries, { order, atTop = false, atBottom = false, current = null, intent = null, anchored = null }) {
  if (intent && order.includes(intent)) return intent;
  if (atBottom) return order.length ? order[order.length - 1] : null;
  if (anchored && order.includes(anchored)) return anchored;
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
