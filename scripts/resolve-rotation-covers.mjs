// Fills `cover` for real rows in content/rotation.json from Spotify's public oEmbed endpoint
// (no key, no API account). Placeholder rows are never fetched; with only placeholders it does nothing.
// Run once by hand after the owner adds tracks: node scripts/resolve-rotation-covers.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const JSON_PATH = new URL("../content/rotation.json", import.meta.url);

export async function resolveCovers(rows, fetchFn = fetch) {
  let changed = false;
  const out = [];
  for (const row of rows) {
    if (row.placeholder || row.cover || !row.url) {
      out.push(row);
      continue;
    }
    try {
      const res = await fetchFn("https://open.spotify.com/oembed?url=" + encodeURIComponent(row.url));
      const data = res.ok ? await res.json() : null;
      if (data && typeof data.thumbnail_url === "string") {
        out.push({ ...row, cover: data.thumbnail_url });
        changed = true;
        continue;
      }
    } catch {
      // leave the cover null; the card shows a typographic tile
    }
    out.push(row);
  }
  return { rows: out, changed };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const rows = JSON.parse(readFileSync(JSON_PATH, "utf8"));
  if (rows.every((r) => r.placeholder)) {
    console.log("All rows are placeholders: nothing to resolve. Add real tracks to content/rotation.json first.");
  } else {
    const { rows: next, changed } = await resolveCovers(rows);
    if (changed) writeFileSync(JSON_PATH, JSON.stringify(next, null, 2) + "\n");
    console.log(changed ? "Covers written to content/rotation.json." : "No covers resolved; nothing changed.");
  }
}
