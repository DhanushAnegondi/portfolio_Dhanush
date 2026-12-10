// Parse a CSS time value ("560ms", "0.56s", ".56s") to milliseconds. getComputedStyle returns custom
// properties as authored text, so parseFloat alone reads "0.56s" as 0.56 ms. Unparsable or negative input
// returns `fallback`; a real "0s" returns 0.
export function toMs(value, fallback = 0) {
  if (typeof value !== "string") return fallback;
  const m = /^(\d*\.?\d+)(ms|s)?$/.exec(value.trim());
  if (!m) return fallback;
  const n = parseFloat(m[1]);
  return m[2] === "s" ? Number((n * 1000).toFixed(3)) : n;
}
