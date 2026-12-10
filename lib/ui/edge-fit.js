// Edge fitting for floating layers (tooltip, hover card). `main` clips overflow-x, so a layer is bounded by
// main's box cut to the viewport, less `edge` each side; with no main the viewport alone. Pure: callers pass
// measured numbers and apply the result (maxWidth = hi - lo, then marginLeft = edgeShift).
export function edgeBounds({ mainLeft = 0, mainRight = Infinity, clientWidth, edge }) {
  return {
    lo: Math.max(0, mainLeft) + edge,
    hi: Math.min(clientWidth, mainRight) - edge,
  };
}

// Sideways shift (px) that keeps a box of `width` centred on `center` inside lo..hi.
export function edgeShift({ center, width, lo, hi }) {
  const left = center - width / 2;
  return Math.max(lo - left, Math.min(0, hi - (left + width)));
}
