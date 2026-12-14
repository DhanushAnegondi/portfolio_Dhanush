// Passage retrieval for the chat (docs/v4/SPEC.md "Retrieval"). Pure, deterministic, no external service.
//
// BM25 (k1 1.2, b 0.75) over the story chunks that scripts/build-kb.mjs emits as KB_CHUNKS. A chunk is scored on
// three fields folded into one weighted term frequency: its text x1, its title x3 and its tags x2. Text, title and
// query go through one tokenizer: lowercase, split on anything that is not a letter or digit, drop a small stopword
// list, then a light stemmer (plural, -ing, -ed, trailing e).
//
// The query is every user turn of the conversation; the latest turn counts double. A fixed synonym map adds related
// terms at half weight, so "AI" also finds LLM, RAG and agent work and a direct hit always outranks a synonym hit.
//
// The result is at most 6 chunks, at most 2 per file, at most 14,000 characters in total. Files come first: the best
// chunk of each file is taken in rank order, and only then the second chunk of a file, so a broad question ("AI in
// production") reaches six different stories instead of three files with two chunks each. The chosen chunks are
// returned in rank order. Ties keep corpus order, so the same input always gives the same output. Nothing here touches
// the model or the network.

// A role or project-set mention in a question ("in his current role", "at Rocket", "his projects") says where to look, not
// what to look for. It is cut out of the query terms (so "current" and "role" cannot flood BM25) and instead lifts the
// chunks of that role by ROLE_BOOST. A mild lift: a chunk of another role with a much better topical match still wins.
export const ROLE_BOOST = 1.35;
export const ROLE_FLOOR = 0.7;
const PREP = String.raw`(?:(?:at|in|on|for|with|during|from|of|under)\s+)?`;
const POSS = String.raw`(?:(?:his|her|their|the)\s+)?`;
export const ROLE_CUES = [
  { role: "current-role", strip: true, re: new RegExp(String.raw`\b${PREP}${POSS}(?:current|present|latest|newest)\s+(?:role|job|position|employer|company|client|engagement|team)\b`, "gi") },
  { role: "rocket-cdm", strip: true, re: new RegExp(String.raw`\b${PREP}(?:rocket(?:['’]s|\s+companies|\s+cdm)?(?!\s+(?:science|launch|ship|fuel|engine))|core digital media|cdm)\b`, "gi") },
  { role: "cognizant-etrade", strip: true, re: new RegExp(String.raw`\b${PREP}cognizant\b`, "gi") },
  { role: "cognizant-etrade", strip: false, re: /\be\*?trade\b/gi },
  { role: "indiana-university-hubmap", strip: true, re: new RegExp(String.raw`\b${PREP}indiana(?:\s+university)?\b`, "gi") },
  { role: "projects", strip: true, re: new RegExp(String.raw`\b${POSS}(?:(?:personal|side|academic|learning|portfolio)\s+projects?|projects)\b`, "gi") },
];

// {text, roles}: the turn without its role phrases, and the roles it named.
export function splitRoles(turn) {
  let text = String(turn ?? "");
  const roles = new Set();
  for (const { role, strip, re } of ROLE_CUES) {
    re.lastIndex = 0;
    if (!re.test(text)) continue;
    roles.add(role);
    if (strip) text = text.replace(re, " ");
  }
  return { text, roles };
}

export const LIMITS = { topK: 6, perFile: 2, maxChars: 14000, k1: 1.2, b: 0.75, titleWeight: 3, tagWeight: 2, latestWeight: 2 };

// A synonym hit counts a quarter of a direct hit. Measured on the v4 corpus: at one half, the RAG-heavy personal projects
// (many mentions of rag, llm, agent) crowd the production AI stories out of the top 6 for "AI in production".
const SYNONYM_WEIGHT = 0.25;

// Directed: a query term adds its entries. Multi-word entries are split into terms by the tokenizer.
export const SYNONYMS = {
  ai: ["llm", "rag", "agent", "assistant", "genai"],
  genai: ["ai", "llm", "rag", "agent", "assistant"],
  llm: ["ai", "rag", "agent", "assistant", "genai"],
  rag: ["ai", "llm", "agent", "assistant", "retrieval"],
  agent: ["ai", "llm", "assistant"],
  assistant: ["ai", "llm", "agent"],
  gcp: ["bigquery", "google cloud", "google analytics", "search console", "cloud storage"],
  google: ["gcp", "bigquery", "google analytics", "search console"],
  bigquery: ["gcp", "google cloud"],
  streaming: ["kafka", "kinesis"],
  kafka: ["streaming", "kinesis"],
  kinesis: ["streaming", "kafka"],
  quality: ["dbt", "test", "validation", "gate"],
  validation: ["quality", "dbt", "gate"],
  cdc: ["dms", "debezium", "change data capture"],
  dms: ["cdc", "debezium"],
  debezium: ["cdc", "dms"],
  performance: ["tuning", "spark", "optimization"],
  tuning: ["performance", "spark"],
  spark: ["performance", "tuning"],
};

const STOPWORDS = new Set(
  ("a an and are as at be been but by can could did do does for from had has have he her his how i if in into is it its " +
    "me my of on or our she so than that the their them then there these they this to up us was we were what when where " +
    "which who whom why will with would you your about also more most some such very " +
    // Words nearly every question about a portfolio carries, so they pick out nothing ("experience" alone would
    // pull in the Experience Copilot project for any "what experience ..." question).
    "experience experiences experienced work works worked working tell know any have has did done his him " +
    "best show shows showing main strongest top better")
    .split(" ")
);

const UNDOUBLE = /[^lsz]/;

// Light stemmer: plural, -ing, -ed, then a trailing e, so pipelines / pipeline and migrated / migrating / migrate meet.
export function stem(word) {
  let w = word;
  if (w.length <= 3) return w;
  if (w.endsWith("ies") && w.length > 4) w = `${w.slice(0, -3)}y`;
  else if (w.endsWith("sses")) w = w.slice(0, -2);
  else if (w.endsWith("s") && !w.endsWith("ss") && !w.endsWith("us") && !w.endsWith("is")) w = w.slice(0, -1);
  const strip = (n) => {
    w = w.slice(0, -n);
    const last = w.at(-1);
    if (w.length > 2 && last === w.at(-2) && UNDOUBLE.test(last)) w = w.slice(0, -1);
  };
  if (w.endsWith("ing") && w.length - 3 >= 3) strip(3);
  else if (w.endsWith("ed") && w.length - 2 >= 3) strip(2);
  if (w.endsWith("e") && w.length > 3) w = w.slice(0, -1);
  return w;
}

export function tokenize(text) {
  const out = [];
  for (const raw of String(text ?? "").toLowerCase().split(/[^a-z0-9]+/)) {
    if (!raw || STOPWORDS.has(raw)) continue;
    out.push(stem(raw));
  }
  return out;
}

// Stemmed key -> stemmed expansion terms, built once per map.
const compiled = new WeakMap();
function compile(map) {
  let c = compiled.get(map);
  if (!c) {
    c = new Map();
    for (const [k, vals] of Object.entries(map)) {
      const key = tokenize(k)[0];
      if (!key) continue;
      const set = c.get(key) ?? new Set();
      for (const v of vals) for (const t of tokenize(v)) set.add(t);
      c.set(key, set);
    }
    compiled.set(map, c);
  }
  return c;
}

// {query, roles}. query: term -> weight. Earlier turns weigh 1, the latest turn weighs latestWeight; synonyms add
// SYNONYM_WEIGHT of their source. roles: the roles any turn named (see ROLE_CUES).
function buildQuery(userTurns, synonyms) {
  const turns = (Array.isArray(userTurns) ? userTurns : []).map((t) => String(t ?? ""));
  const direct = new Map();
  const roles = new Set();
  turns.forEach((t, i) => {
    const w = i === turns.length - 1 ? LIMITS.latestWeight : 1;
    const split = splitRoles(t);
    split.roles.forEach((r) => roles.add(r));
    for (const term of tokenize(split.text)) direct.set(term, (direct.get(term) ?? 0) + w);
  });
  const query = new Map(direct);
  const syn = compile(synonyms);
  for (const [term, w] of direct) {
    for (const s of syn.get(term) ?? []) {
      if (direct.has(s)) continue;
      query.set(s, Math.max(query.get(s) ?? 0, w * SYNONYM_WEIGHT));
    }
  }
  return { query, roles };
}

function weightedTerms(chunk) {
  const tf = new Map();
  let len = 0;
  const add = (tokens, w) => {
    for (const t of tokens) {
      tf.set(t, (tf.get(t) ?? 0) + w);
      len += w;
    }
  };
  add(tokenize(chunk.text), 1);
  add(tokenize(chunk.title), LIMITS.titleWeight);
  add(tokenize((chunk.tags ?? []).join(" ")), LIMITS.tagWeight);
  return { tf, len };
}

// chunks: [{id, slug, role, title, tags, text}], userTurns: string[] (oldest first). Returns chunks in rank order.
export function retrieve(chunks, userTurns, { synonyms = SYNONYMS, topK = LIMITS.topK, perFile = LIMITS.perFile, maxChars = LIMITS.maxChars } = {}) {
  if (!Array.isArray(chunks) || chunks.length === 0) return [];
  const { query, roles } = buildQuery(userTurns, synonyms);
  if (query.size === 0 && roles.size === 0) return [];

  const docs = chunks.map(weightedTerms);
  const n = docs.length;
  const avg = docs.reduce((s, d) => s + d.len, 0) / n || 1;
  const df = new Map();
  for (const d of docs) for (const t of d.tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);

  const { k1, b } = LIMITS;
  const scored = [];
  const raw = [];
  docs.forEach((d, i) => {
    let score = 0;
    for (const [term, qw] of query) {
      const f = d.tf.get(term);
      if (!f) continue;
      const idf = Math.log(1 + (n - df.get(term) + 0.5) / (df.get(term) + 0.5));
      score += qw * idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / avg)));
    }
    raw.push(score);
  });
  // Role lift. A question that only names a role ("What did he do at Rocket?") has no terms: that role's chunks, summaries
  // first. Otherwise a chunk of a named role scores ROLE_BOOST times its match plus ROLE_FLOOR of the best match
  // in the corpus, so "Which projects best show his data engineering work?" reaches project chunks that lack the generic
  // words "data engineer".
  const top = Math.max(0, ...raw);
  raw.forEach((score, i) => {
    if (roles.has(chunks[i].role)) {
      if (query.size === 0) score = String(chunks[i].id ?? "").endsWith("#summary") ? 1 : 0.9;
      else score = score * ROLE_BOOST + ROLE_FLOOR * top;
    }
    if (score > 0) scored.push({ i, score });
  });
  scored.sort((x, y) => y.score - x.score || x.i - y.i);

  const taken = new Set();
  const perSlug = new Map();
  let chars = 0;
  // pass 1 allows one chunk per file, pass 2 up to perFile
  for (let allowed = 1; allowed <= Math.max(1, perFile); allowed++) {
    for (const { i } of scored) {
      if (taken.size >= topK) break;
      if (taken.has(i)) continue;
      const c = chunks[i];
      if ((perSlug.get(c.slug) ?? 0) >= allowed) continue;
      const size = String(c.text ?? "").length;
      if (chars + size > maxChars) continue;
      taken.add(i);
      perSlug.set(c.slug, (perSlug.get(c.slug) ?? 0) + 1);
      chars += size;
    }
  }
  return scored.filter(({ i }) => taken.has(i)).map(({ i }) => chunks[i]);
}
