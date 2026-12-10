// Scan of a tree JSON file (V7c, D23). Reports only booleans, never the matched name.
import { BANNED_TOKENS, BANNED_NAMES, KB_BANNED_NAMES, RETIRED_NAMES } from "../chat/banned.js";
import { defaultBlocklist, isBlockedName } from "./names.js";

const rawNames = () => [...new Set([...BANNED_TOKENS, ...BANNED_NAMES, ...KB_BANNED_NAMES, ...RETIRED_NAMES])].map((n) => n.toLowerCase());

function anyString(value, test) {
  if (typeof value === "string") return test(value);
  if (Array.isArray(value)) return value.some((v) => anyString(v, test));
  if (value && typeof value === "object") return Object.values(value).some((v) => anyString(v, test));
  return false;
}

// filterHit: some string value contains a blocked name in any variant (banned plus employer and client).
// rawHit: the raw file text contains a decoded banned name.
export function scanTreeJson(text) {
  const blocklist = defaultBlocklist();
  const lc = String(text).toLowerCase();
  return {
    filterHit: anyString(JSON.parse(text), (s) => isBlockedName(s, blocklist)),
    rawHit: rawNames().some((n) => lc.includes(n)),
  };
}
