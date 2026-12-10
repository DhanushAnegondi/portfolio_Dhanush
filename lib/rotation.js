// On rotation (D19): which row shows now, when it changes, and whether the card may render at all.
// Pure: no clock reads, so the server and the client agree for the same time.
export const BUCKET_MS = 300000;

export function bucketIndex(nowMs, n) {
  if (!(n > 0)) return null;
  return Math.floor(nowMs / BUCKET_MS) % n;
}

export function delayToNext(nowMs) {
  return BUCKET_MS - (nowMs % BUCKET_MS);
}

export function hasPlaceholder(rows) {
  return rows.some((r) => r.placeholder === true);
}

// The server gate: no placeholder ever reaches production HTML (G0 item 8, D19).
export function gateRows(rows, vercelEnv) {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  if (vercelEnv === "production" && hasPlaceholder(rows)) return null;
  return rows;
}
