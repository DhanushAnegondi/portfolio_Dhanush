// The "From: ..." list shown under an answer (docs/v4/SPEC.md "Streaming stages"): up to 4 distinct story files
// among the retrieved chunks, in rank order. Titles come from kb frontmatter only and pass the same banned-name scrub
// as replies; a file whose title, slug or role would not pass is left out, never shown masked.
import { hasBannedText } from "./claimCheck.js";

export const MAX_SOURCES = 4;

export function toSources(chunks, max = MAX_SOURCES) {
  const seen = new Set();
  const out = [];
  for (const c of Array.isArray(chunks) ? chunks : []) {
    if (!c?.slug || seen.has(c.slug)) continue;
    seen.add(c.slug);
    if (hasBannedText(`${c.slug}\n${c.title}\n${c.role}`)) continue;
    out.push({ slug: c.slug, title: c.title, role: c.role });
    if (out.length >= max) break;
  }
  return out;
}
