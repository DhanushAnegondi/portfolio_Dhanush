// Pure core of the repo-tree extractor (V7c, D23). Entries in, display rows out. No I/O, no network.
// entries: [{path: "src" | "src/app", type: "dir" | "file"}], top level plus one level below each dir.
import { defaultBlocklist, isBlockedName } from "./names.js";

export const MAX_DEPTH = 2;
export const MAX_ROWS = 12;
export const CHILDREN_PER_DIR = 2;

export const isHiddenName = (name) => name.startsWith(".") && name !== ".github";

const cleanPath = (p) => String(p).replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");
const order = (a, b) => {
  if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
  const x = a.name.toLowerCase();
  const y = b.name.toLowerCase();
  return x < y ? -1 : x > y ? 1 : a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
};

// True when a path may be shown: within the depth cap, no dot segment (except .github), no blocked name.
export function isKeptPath(path, blocklist = defaultBlocklist()) {
  const segs = cleanPath(path).split("/");
  return segs.length <= MAX_DEPTH && segs.every((s) => s && !isHiddenName(s) && !isBlockedName(s, blocklist));
}

export function shapeTree(entries, { blocklist = defaultBlocklist() } = {}) {
  const byPath = new Map();
  for (const e of entries) {
    if (e.type !== "dir" && e.type !== "file") continue;
    const path = cleanPath(e.path);
    if (!isKeptPath(path, blocklist) || byPath.has(path)) continue;
    const segs = path.split("/");
    byPath.set(path, { name: segs.at(-1), path, depth: segs.length, type: e.type });
  }
  const found = [...byPath.values()];
  // A child counts only when its parent is a kept dir.
  const all = found.filter((r) => r.depth === 1 || byPath.get(r.path.split("/")[0])?.type === "dir");
  const tops = all.filter((r) => r.depth === 1).sort(order);
  const childrenOf = (top) =>
    all.filter((r) => r.depth === 2 && r.path.startsWith(`${top.path}/`)).sort(order);
  // Row allocation: 12 or more top-level entries fill the cap alone. Otherwise the leftover budget is
  // spent on up to CHILDREN_PER_DIR children per dir, walking dirs in order.
  const shown = [];
  if (tops.length >= MAX_ROWS) {
    shown.push(...tops.slice(0, MAX_ROWS));
  } else {
    let budget = MAX_ROWS - tops.length;
    for (const top of tops) {
      shown.push(top);
      if (top.type !== "dir") continue;
      const kids = childrenOf(top).slice(0, Math.min(CHILDREN_PER_DIR, budget));
      budget -= kids.length;
      shown.push(...kids);
    }
  }
  const hidden = all.length - shown.length;
  if (hidden > 0) shown.push({ type: "more", name: `+${hidden} more`, hidden, depth: 1, path: null });
  return shown;
}
