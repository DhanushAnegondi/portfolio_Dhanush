// Gaze vector, rounding R, pupil offsets, lean and easing (DESIGN.md Character, Hero Composition B).

// R(v) = sign(v) * round(|v|), half away from zero. Never returns -0.
export function R(v) {
  const r = Math.round(Math.abs(v));
  return v < 0 && r !== 0 ? -r : r;
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Eleven allowed pupil offsets: |ox| <= 1, |oy| <= 2, |ox| + |oy| <= 2. Both eyes share one.
export function pupilOffset(gx, gy) {
  const ox = clamp(R(gx), -1, 1);
  let oy = clamp(R(2 * gy), -2, 2);
  if (Math.abs(ox) + Math.abs(oy) === 3) oy -= Math.sign(oy);
  return { ox, oy };
}

// f is the lean amount 0..1: lx = R(2 f gx) in -2..2, ly = R(f gy) in -1..1.
export function leanOffset(f, gx, gy) {
  return { lx: clamp(R(2 * f * gx), -2, 2), ly: clamp(R(f * gy), -1, 1) };
}

// rect: the canvas's getBoundingClientRect() (left, top, width); target: {x, y} in the same CSS px, or null.
// origin = (left + 40 s, top + 38.5 s), s = width / 64; g = d / |d| * min(1, |d| / 100px).
export function gazeVector(rect, target) {
  if (!target || !(rect.width > 0)) return { gx: 0, gy: 0 };
  const s = rect.width / 64;
  const dx = target.x - (rect.left + 40 * s);
  const dy = target.y - (rect.top + 38.5 * s);
  const len = Math.hypot(dx, dy);
  if (len === 0) return { gx: 0, gy: 0 };
  const m = Math.min(1, len / 100);
  return { gx: (dx / len) * m, gy: (dy / len) * m };
}

// value += (target - value) * (1 - exp(-dt / 55ms)): about 90% in 120ms.
export function easeToward(value, target, dtMs) {
  return value + (target - value) * (1 - Math.exp(-dtMs / 55));
}
