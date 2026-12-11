// Pure logic for the hero ASCII field (components/home/AsciiField.js). No DOM. Decorative only: the glyphs are
// code-like tokens, never a claim, a name or a number presented as a fact.

export const CELL = Object.freeze({ w: 10, h: 16 });

const TOKENS = [
  "SELECT", "FROM", "JOIN", "WHERE", "GROUP BY", "ON", "AS", "WITH", "{}", "[]", "()", "=>", "->", "|>", "::",
  "~", "0 1", "1 0", "&&", "||", "==", "!=", ";", "//", "/*", "*/", "<>", "def", "map", "fold", "scan", "emit",
  "0", "1", "{", "}", "...", "HAVING", "INSERT", "UPDATE", "CREATE", "UNION", "LIMIT", "ORDER", "table", "batch",
];

// Every whole word the field can show (tokens split on their inner spaces). A re-type only ever writes one of these.
export const WORDS = Object.freeze([...new Set(TOKENS.flatMap((t) => t.split(" ")))]);

// mulberry32: small seeded generator, enough for decoration.
function rng(seed) {
  let a = (seed | 0) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gridSize(w, h, cell = CELL) {
  if (!(w > 0) || !(h > 0) || !Number.isFinite(w) || !Number.isFinite(h)) return { cols: 0, rows: 0 };
  return { cols: Math.ceil(w / cell.w), rows: Math.ceil(h / cell.h) };
}

// A space-separated run of tokens at least `length` characters long (never empty).
export function tokenStream(seed, length) {
  const next = rng(seed);
  const want = Math.max(1, length | 0);
  let out = "";
  while (out.length < want) out += `${TOKENS[Math.floor(next() * TOKENS.length)]} `;
  return out;
}

// cols * rows single characters, row-major. Each row starts its own stream slice so rows differ.
export function buildGlyphs(cols, rows, seed) {
  if (!(cols > 0) || !(rows > 0)) return [];
  const next = rng(seed ^ 0x9e3779b9);
  const out = [];
  for (let r = 0; r < rows; r += 1) {
    const line = tokenStream(Math.floor(next() * 1e9), cols);
    for (let c = 0; c < cols; c += 1) out.push(line[c]);
  }
  return out;
}

export function startTyping(cols, rows) {
  return { cols, rows, typed: 0 };
}

// Types the next n cells, left to right, row by row. Returns a new state; never mutates.
export function nextCells(state, n) {
  const total = state.cols * state.rows;
  const end = Math.min(total, state.typed + Math.max(0, n | 0));
  const cells = [];
  for (let i = state.typed; i < end; i += 1) cells.push({ index: i, col: i % state.cols, row: Math.floor(i / state.cols) });
  return { cells, state: { ...state, typed: end }, done: end >= total };
}

// k random cell indices to re-type once the field is full.
export function retypeCells(total, k, seed) {
  if (!(total > 0)) return [];
  const next = rng(seed);
  const out = [];
  for (let i = 0; i < k; i += 1) out.push(Math.floor(next() * total));
  return out;
}

export function shouldAnimate(reducedMotion) {
  return !reducedMotion;
}

const smooth = (t) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

// Strength of the cell at (col, row), 0..1. All four edges fade to nothing over the outer 18% of each axis so the
// field has no visible box; the radial dimming (centre 0.35) sits behind the name.
export function fieldWeight(col, row, cols, rows) {
  const x = (col + 0.5) / cols;
  const y = (row + 0.5) / rows;
  const dx = (x - 0.5) / 0.3;
  const dy = (y - 0.42) / 0.22;
  const d = Math.min(1, Math.sqrt(dx * dx + dy * dy));
  const centre = 0.35 + 0.65 * smooth(d);
  const fade = smooth(Math.min(x, 1 - x) / 0.18) * smooth(Math.min(y, 1 - y) / 0.18);
  return centre * fade;
}

// A slow re-type swaps the whole run of non-space characters under `index` (same row) for another whole word of
// the same length, so no typo-like fragment appears. Returns { start, text }, or null when the cell is a space or
// no other word has that length. Never mutates `glyphs`.
export function retypeToken(glyphs, cols, index, seed) {
  if (!(cols > 0) || !(index >= 0) || index >= glyphs.length || glyphs[index] === " ") return null;
  const rowStart = Math.floor(index / cols) * cols;
  const rowEnd = Math.min(glyphs.length, rowStart + cols);
  let a = index;
  let b = index;
  while (a > rowStart && glyphs[a - 1] !== " ") a -= 1;
  while (b + 1 < rowEnd && glyphs[b + 1] !== " ") b += 1;
  const current = glyphs.slice(a, b + 1).join("");
  const options = WORDS.filter((w) => w.length === current.length && w !== current);
  if (!options.length) return null;
  return { start: a, text: options[Math.floor(rng(seed)() * options.length)] };
}
