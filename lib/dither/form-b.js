// Form B, the pipe mouth (DESIGN.md Character, Form B). Pure: no DOM. A frame is a 64x64 Uint8Array of codes.
import { N, PAPER, INK, DARK, LIGHT } from "./codes.js";
import { isPaper } from "./bayer.js";
import { R } from "./gaze.js";

export { N, PAPER, INK, DARK, LIGHT };

const idx = (x, y) => y * N + x;
const inside = (x, y, cx, cy, rx, ry) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ---- pipe: lightness layers, built once -------------------------------------------------------------
// k: lightness 0..16 per pixel, -1 for ground. bore: 0 outside, 1 interior, 2 rim.
let layers = null;
export function pipeLayers() {
  if (layers) return layers;
  const region = new Uint8Array(N * N); // 0 ground, 1 body, 2 edge, 3 face
  const bodyT = new Uint8Array(N * N);
  const bore = new Uint8Array(N * N);
  const k = new Int8Array(N * N).fill(-1);

  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    const face = inside(x, y, 40, 38, 20, 18);
    const edge = !face && inside(x, y, 38, 40, 20, 18);
    if (face) region[i] = 3;
    else if (edge) region[i] = 2;
    else {
      for (let t = 2; t <= 64; t++) {
        if (inside(x, y, 40 - 0.74 * t, 38 + 0.67 * t, 14, 13)) { region[i] = 1; bodyT[i] = t; break; }
      }
    }
    if (inside(x, y, 40, 39, 14, 12)) bore[i] = 1;
  }

  // 1-3: body, flange edge, flange face (later wins; regions are disjoint so order is only the rule order)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    if (region[i] === 1) {
      const u = ((x + 0.5 - 40) * 0.67 + (y + 0.5 - 38) * 0.74) / 14;
      k[i] = clamp(R(5 - 2 * u - (3 * bodyT[i]) / 64), 2, 6);
    } else if (region[i] === 2) {
      k[i] = 0;
    } else if (region[i] === 3) {
      const a = Math.atan2(y + 0.5 - 38, x + 0.5 - 40);
      k[i] = R(11 + 3 * Math.cos(a + Math.PI / 4));
    }
  }

  // 4: outlines. Off-buffer neighbours count as pipe, so the body runs off open.
  const outline = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    if (region[i] === 0) continue;
    let out = false, faceOut = false;
    for (const [dx, dy] of N4) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      if (region[idx(nx, ny)] === 0) out = true;
      if (region[i] === 3 && region[idx(nx, ny)] !== 3) faceOut = true;
    }
    if (out || faceOut) outline.push(i);
  }
  for (const i of outline) k[i] = 0;

  // 5: bolts, eight 2x2 blocks
  for (let n = 0; n < 8; n++) {
    const b = (n * Math.PI) / 4;
    const bx = Math.floor(40 + 17 * Math.cos(b) - 0.5), by = Math.floor(38 + 15 * Math.sin(b) - 0.5);
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) k[idx(bx + dx, by + dy)] = 0;
  }

  // 6: bore rim
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    if (bore[i] !== 1) continue;
    if (N4.some(([dx, dy]) => {
      const nx = x + dx, ny = y + dy;
      return nx >= 0 && ny >= 0 && nx < N && ny < N && bore[idx(nx, ny)] === 0;
    })) bore[i] = 2;
  }

  layers = { k, bore };
  return layers;
}

// The 64x64 mask: thresholded once, theme independent.
let mask = null;
export function pipeMask() {
  if (mask) return mask;
  const { k, bore } = pipeLayers();
  mask = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    if (bore[i] === 2) mask[i] = INK;
    else if (bore[i] === 1) mask[i] = DARK;
    else if (k[i] < 0) mask[i] = PAPER;
    else mask[i] = isPaper(k[i], x, y) ? PAPER : INK;
  }
  return mask;
}

// ---- eyes ---------------------------------------------------------------------------------------------
const EYE_SPANS = [[2, 4], [1, 5], [0, 6], [0, 6], [0, 6], [0, 6], [0, 6], [1, 5], [2, 4]]; // columns of X per row (7x9 bitmap)

function drawEye(out, ex, ey, ox, oy, shut) {
  if (shut) {
    const y = ey + 4;
    for (let c = 0; c <= 6; c++) out[idx(ex + c, y)] = LIGHT;
    return;
  }
  for (let r = 0; r < 9; r++) {
    const [a, b] = EYE_SPANS[r];
    const row = (ey + r) * N + ex;
    for (let c = a; c <= b; c++) out[row + c] = LIGHT;
  }
  for (let r = 3 + oy; r <= 5 + oy; r++) for (let c = 2 + ox; c <= 4 + ox; c++) out[idx(ex + c, ey + r)] = DARK;
}

// bob = -R((1 + sin(2 pi t / 3200ms)) / 2): 0 or -1.
export function idleBob(tMs) {
  return -R((1 + Math.sin((2 * Math.PI * tMs) / 3200)) / 2) || 0;
}

// ---- hello bubble -------------------------------------------------------------------------------------
const BX = 28, BY = 2, BW = 35, BH = 17;
const TIP_X = 34.5, TIP_Y = 18.5; // tail tip pixel (34, 18), centre
const SPRITE = new Int8Array(BW * BH).fill(-1); // -1 not drawn, PAPER fill, INK outline and text
(function buildSprite() {
  const set = (x, y, v) => { SPRITE[(y - BY) * BW + (x - BX)] = v; };
  for (let y = 2; y <= 14; y++) for (let x = 28; x <= 62; x++) {
    if ((x === 28 || x === 62) && (y === 2 || y === 14)) continue;
    set(x, y, x === 28 || x === 62 || y === 2 || y === 14 ? INK : PAPER);
  }
  for (let x = 34; x <= 36; x++) set(x, 14, PAPER);
  set(33, 15, INK); for (let x = 34; x <= 36; x++) set(x, 15, PAPER); set(37, 15, INK);
  set(33, 16, INK); set(34, 16, PAPER); set(35, 16, PAPER); set(36, 16, INK);
  set(33, 17, INK); set(34, 17, PAPER); set(35, 17, INK);
  set(33, 18, INK); set(34, 18, INK);
  const GLYPHS = [
    ["X....", "X....", "X.XX.", "XX..X", "X...X", "X...X", "X...X"],
    [".....", ".....", ".XXX.", "X...X", "XXXXX", "X....", ".XXX."],
    [".XX..", "..X..", "..X..", "..X..", "..X..", "..X..", ".XXX."],
    [".XX..", "..X..", "..X..", "..X..", "..X..", "..X..", ".XXX."],
    [".....", ".....", ".XXX.", "X...X", "X...X", "X...X", ".XXX."],
  ];
  GLYPHS.forEach((g, i) => g.forEach((row, gy) => [...row].forEach((ch, gx) => { if (ch === "X") set(31 + 6 * i + gx, 5 + gy, INK); })));
})();

// cubic-bezier(0.23, 1, 0.32, 1), the --ease-out token, by bisection on x.
export function bubbleCurve(p) {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  const bez = (t, a, b) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
  let lo = 0, hi = 1;
  for (let i = 0; i < 32; i++) {
    const mid = (lo + hi) / 2;
    if (bez(mid, 0.23, 0.32) < p) lo = mid; else hi = mid;
  }
  return bez((lo + hi) / 2, 1, 1);
}

// p: eased progress 0..1. Scale 0.9 to 1 about the tail tip; the tip rises from y 36 to y 18. Nearest neighbour.
function drawBubble(out, p) {
  const s = 0.9 + 0.1 * p;
  const tipY = TIP_Y + 18 * (1 - p);
  const x0 = Math.max(0, Math.floor(TIP_X + (BX - TIP_X) * s) - 1);
  const x1 = Math.min(N - 1, Math.ceil(TIP_X + (BX + BW - TIP_X) * s) + 1);
  const y0 = Math.max(0, Math.floor(tipY + (BY - TIP_Y) * s) - 1);
  const y1 = Math.min(N - 1, Math.ceil(tipY + (BY + BH - TIP_Y) * s) + 1);
  for (let y = y0; y <= y1; y++) {
    const iy = Math.floor(TIP_Y + (y + 0.5 - tipY) / s) - BY;
    if (iy < 0 || iy >= BH) continue;
    for (let x = x0; x <= x1; x++) {
      const ix = Math.floor(TIP_X + (x + 0.5 - TIP_X) / s) - BX;
      if (ix < 0 || ix >= BW) continue;
      const v = SPRITE[iy * BW + ix];
      if (v >= 0) out[idx(x, y)] = v;
    }
  }
}

// ---- frame --------------------------------------------------------------------------------------------
export function createFrame() {
  return new Uint8Array(N * N);
}

export function restPose() {
  return { ox: 0, oy: 0, lx: 0, ly: 0, bob: 0, shut: false, bubble: null };
}

// pose: ox, oy pupil offset; lx, ly lean; bob 0 or -1; shut blink; bubble null or eased progress 0..1.
// Copies the mask, then writes the bore occupants and the bubble. Same pose, same bytes.
export function drawFrame(out, pose = restPose()) {
  out.set(pipeMask());
  const ey = 34 + pose.ly + pose.bob;
  drawEye(out, 30 + pose.lx, ey, pose.ox, pose.oy, pose.shut);
  drawEye(out, 43 + pose.lx, ey, pose.ox, pose.oy, pose.shut);
  if (pose.bubble !== null && pose.bubble !== undefined) drawBubble(out, pose.bubble);
  return out;
}
