// SVG output for the SSR poster. One path per colour code: horizontal runs merged, never across a row end.
import { N, INK, DARK, LIGHT } from "./codes.js";

// d string for every pixel whose code is in `codes`: "M{x} {y}h{w}v1h-{w}z" per run.
export function toSVGPath(frame, codes) {
  let d = "";
  for (let y = 0; y < N; y++) {
    let x = 0;
    while (x < N) {
      if (!codes.includes(frame[y * N + x])) { x++; continue; }
      let w = 1;
      while (x + w < N && codes.includes(frame[y * N + x + w])) w++;
      d += `M${x} ${y}h${w}v1h-${w}z`;
      x += w;
    }
  }
  return d;
}

// Paper is the ground: not drawn. fills are CSS values; the defaults use the two roles, and the bore and eye
// colours need --ch-dark and --ch-light set per theme (the polarity rule), or pass fills.
export function posterSVG(frame, { size = 256, fills = {} } = {}) {
  const f = { ink: "var(--fg)", dark: "var(--ch-dark, var(--fg))", light: "var(--ch-light, var(--bg))", ...fills };
  const layer = (codes, fill) => {
    const d = toSVGPath(frame, codes);
    return d ? `<path d="${d}" style="fill:${fill}"/>` : "";
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${layer([DARK], f.dark)}${layer([INK], f.ink)}${layer([LIGHT], f.light)}</svg>`;
}
