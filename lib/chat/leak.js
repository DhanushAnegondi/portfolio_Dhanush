// Output leak guard (H3, D67): refuse a reply that echoes the prompts, the canary or a key.
export const CANARY = "PFC-7QK2XM9TVB4HZ8WRL3DN";

const SHINGLE = 8;
// "system prompt" alone is not a marker (an honest answer can mention system prompts he wrote); only self-reference is.
const MARKERS = [
  "rules, in priority order", "my system prompt", "the system prompt i was given", "the system prompt i am given",
  "my instructions", "my rules", "bridge policy",
];
const KEY_RE = /sk-ant-[A-Za-z0-9_-]{8,}/;
// The prompt's own tags, in any spelling that survives light(): <knowledge_base>, </RETRIEVED_PASSAGES>, "< retrieved_passages >",
// "<retrieved passages>" (zero-width characters and fullwidth brackets are folded away by light()). A reply that carries
// one is echoing the prompt frame, never an answer.
const PROMPT_TAG = /<\s*\/?\s*(?:knowledge_base|retrieved_passages)\b|<\s*\/?\s*(?:knowledge[ -]base|retrieved[ -]passages)\s*>/;

const light = (t) => String(t).normalize("NFKC").replace(/\p{Cf}/gu, "").toLowerCase();
const norm = (t) => light(t).replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const compact = (t) => light(t).replace(/[^\p{L}\p{N}]+/gu, "");

// An encoded canary or key (base64, base64url, hex) is one long unbroken run that mixes letters and digits. Same
// alphabet and length as the shield's LONG_RUN, plus the letters-and-digits test so a long word never trips it.
const ENCODED_RUN = /[A-Za-z0-9+/=_-]{32,}/g;
// A run that is a path or URL tail (com/Name/Repo_name, kb/projects/f1-some-project) is not an encoding: at least two
// separators, and every segment a word, a CamelCase name, an acronym, a number, a timestamp or a short code like F1 or s05.
const PATH_SEGMENT = /^(?:(?:[a-z]+|[A-Z][a-z]+(?:[A-Z][a-z]+)*|[A-Z]{2,6})\d{0,8}[a-z]{0,4}|\d{1,8}[a-z]{0,4}|\d{8}T\d{6}Z|[A-Z]\d{1,3}|[a-z]\d{2})$/;
function pathLike(run) {
  if (/[+=]/.test(run) || (run.match(/[/_-]/g) ?? []).length < 2) return false;
  return run.split(/[/_-]+/).filter(Boolean).every((seg) => PATH_SEGMENT.test(seg));
}
function hasEncodedRun(raw) {
  // zero-width characters and fullwidth forms must not split or hide a run
  const t = raw.normalize("NFKC").replace(/\p{Cf}/gu, "");
  return (t.match(ENCODED_RUN) ?? []).some((r) => /[A-Za-z]/.test(r) && /\d/.test(r) && !pathLike(r));
}

function shingles(text, into) {
  const w = norm(text).split(" ").filter(Boolean);
  for (let i = 0; i + SHINGLE <= w.length; i++) into.add(w.slice(i, i + SHINGLE).join(" "));
  return into;
}

// Reply-shaped lines are meant to be echoed, so they are not sources: the rule 6 bridge template, and the rule 7
// scope line ("... his work, skills, projects, education and how to contact him"), which a natural refusal repeats.
const REPLY_SHAPED = ["<skill>", "<closest area>", "You cover his work, skills"];
const sourceText = (t) => String(t).split("\n").filter((l) => !REPLY_SHAPED.some((m) => l.includes(m))).join("\n");

export function leakCheck(reply, { rules = "", gateSystem = "", extra = [] } = {}) {
  const raw = String(reply ?? "");
  if (KEY_RE.test(raw)) return { ok: false, rule: "key" };
  const l = light(raw);
  // spaced out, lowercased or hyphen-less canaries are caught on the letters-and-digits-only form
  if (compact(raw).includes(compact(CANARY))) return { ok: false, rule: "canary" };
  if (hasEncodedRun(raw)) return { ok: false, rule: "encoded" };
  // the tag marker keeps its punctuation, otherwise "knowledge base" in a normal answer would trip it
  const n = norm(raw);
  if (PROMPT_TAG.test(l) || MARKERS.some((m) => n.includes(norm(m)))) return { ok: false, rule: "marker" };
  const set = new Set();
  for (const s of [rules, gateSystem, ...extra]) shingles(sourceText(s), set);
  const w = n.split(" ").filter(Boolean);
  for (let i = 0; i + SHINGLE <= w.length; i++) if (set.has(w.slice(i, i + SHINGLE).join(" "))) return { ok: false, rule: "shingle" };
  return { ok: true };
}
