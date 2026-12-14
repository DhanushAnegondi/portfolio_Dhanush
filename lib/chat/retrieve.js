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
//
// v4 W13 (AI-work intent): a question about AI work in any of six languages pins the best chunk of each production AI story
// (AI_STORY_SLUGS) into the result before the BM25 fill, so the owner's most important question cannot miss them. See hasAiIntent.
//
// v4 W11 (retrieval quality): the corpus index (term frequencies, document frequencies, postings, vocabulary) is built once
// per chunks array and reused, so a query costs the postings of its own terms and not a re-tokenised corpus. Tokens split
// camelCase and keep grouped numbers whole; an abbreviation map (cdc, k8s, dq, scd2, mttr ...) expands at full weight; a
// query word of 5+ letters the corpus does not hold is replaced by its single closest corpus word (one edit, same first
// letter); a short follow-up that points back ("how much time did it save?") weighs the earlier turns like the latest one.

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
// An abbreviation is the same thing said short ("cdc" is change data capture), so its expansion counts nearly as much as a
// word the visitor typed; a corrected typo counts a little less.
const ABBREVIATION_WEIGHT = 0.7;
const TYPO_WEIGHT = 0.8;
const TYPO_MIN_LENGTH = 5;
// A story's Summary chunk states the whole story (situation, what he did, the result), so on a near tie it leads. Chosen on
// the tune split of evals/retrieval-gold.jsonl from 1.0, 1.1, 1.2 and 1.35.
const SUMMARY_BOOST = 1.2;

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

// Short forms and spelled-out equivalents, keyed by the lowercase word as typed. Each expansion is tokenised and added at
// ABBREVIATION_WEIGHT of the weight of the word that carried it. The word itself stays in the query.
export const ABBREVIATIONS = {
  cdc: "change data capture",
  scd: "slowly changing dimension",
  scd2: "scd slowly changing dimension",
  k8s: "kubernetes eks",
  kube: "kubernetes eks",
  kubernetes: "eks",
  dq: "data quality validation",
  cicd: "ci cd continuous integration deployment",
  etl: "pipeline extract transform load",
  elt: "pipeline extract transform load",
  mttr: "time root cause hypothesis incident triage",
  rca: "root cause",
  sla: "alert freshness deadline",
  slas: "alert freshness deadline",
  pbi: "power bi",
  bq: "bigquery",
  tf: "terraform",
  ml: "model prediction machine learning",
  gpt: "openai llm",
  llms: "llm",
  pg: "postgresql",
  postgres: "postgresql",
  mssql: "sql server",
  dbx: "databricks",
  sf: "snowflake",
  gha: "github actions",
  dlq: "dead letter reject backup",
  msk: "kafka",
  oncall: "on call",
  ga4: "google analytics",
  ga: "google analytics",
  pii: "personal data privacy",
  embedding: "vector retrieval rag",
  embeddings: "vector retrieval rag",
  vector: "embedding retrieval rag",
  sox: "audit compliance",
};

const STOPWORDS = new Set(
  ("a an and are as at be been but by can could did do does for from had has have he her his how i if in into is it its " +
    "me my of on or our she so than that the their them then there these they this to up us was we were what when where " +
    "which who whom why will with would you your about also more most some such very " +
    // Words nearly every question about a portfolio carries, so they pick out nothing ("experience" alone would
    // pull in the Experience Copilot project for any "what experience ..." question).
    "experience experiences experienced work works worked working tell know any have has did done his him " +
    "best show shows showing main top better role roles")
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

// Lowercase, unstemmed, stopwords dropped. A camelCase word ("PySpark", "regexpExtract") yields itself and its parts, so the
// whole word and the spaced-out form both match; a comma-grouped number ("6,108,442") also yields its joined digits.
function rawTerms(text) {
  const s = String(text ?? "");
  const out = [];
  const push = (raw) => {
    if (raw && !STOPWORDS.has(raw)) out.push(raw);
  };
  for (const m of s.matchAll(/\d{1,3}(?:,\d{3})+/g)) push(m[0].replace(/,/g, ""));
  for (const word of s.split(/[^A-Za-z0-9]+/)) {
    if (!word) continue;
    const parts = word.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").split(" ");
    if (parts.length > 1) {
      push(word.toLowerCase());
      for (const p of parts) if (p.length > 1) push(p.toLowerCase());
    } else push(word.toLowerCase());
  }
  return out;
}

export function tokenize(text) {
  return rawTerms(text).map(stem);
}

// True when a and b differ by at most one substitution, insertion, deletion or adjacent transposition.
export function editDistanceAtMostOne(a, b) {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true;
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  }
  return la > lb ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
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
      for (const v of Array.isArray(vals) ? vals : [vals]) for (const t of tokenize(v)) set.add(t);
      c.set(key, set);
    }
    compiled.set(map, c);
  }
  return c;
}

// The corpus index: weighted term frequencies per chunk (text x1, title x3, tags x2), postings per term, idf, and the
// vocabulary by first letter for typo correction. Built once per chunks array.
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

const indexes = new WeakMap();
function indexFor(chunks) {
  let ix = indexes.get(chunks);
  if (ix && ix.refs.length === chunks.length && ix.refs.every((c, i) => c === chunks[i])) return ix;
  const n = chunks.length;
  const len = new Float64Array(n);
  const postings = new Map();
  chunks.forEach((chunk, i) => {
    const d = weightedTerms(chunk);
    len[i] = d.len;
    for (const [t, f] of d.tf) {
      let p = postings.get(t);
      if (!p) postings.set(t, (p = { ids: [], fs: [] }));
      p.ids.push(i);
      p.fs.push(f);
    }
  });
  let total = 0;
  for (const l of len) total += l;
  const avg = total / n || 1;
  const idf = new Map();
  const vocab = new Map();
  for (const [t, p] of postings) {
    const df = p.ids.length;
    idf.set(t, Math.log(1 + (n - df + 0.5) / (df + 0.5)));
    if (t.length >= TYPO_MIN_LENGTH - 1) {
      const bucket = vocab.get(t[0]) ?? [];
      bucket.push(t);
      vocab.set(t[0], bucket);
    }
  }
  ix = { refs: chunks.slice(), n, len, avg, postings, idf, vocab };
  indexes.set(chunks, ix);
  return ix;
}

// The single corpus word one edit from `term` (same first letter, most chunks first, then alphabetical), or null.
function correct(term, ix) {
  if (term.length < TYPO_MIN_LENGTH || ix.postings.has(term) || !/^[a-z]/.test(term)) return null;
  let best = null;
  let bestDf = 0;
  for (const cand of ix.vocab.get(term[0]) ?? []) {
    if (Math.abs(cand.length - term.length) > 1 || !editDistanceAtMostOne(term, cand)) continue;
    const df = ix.postings.get(cand).ids.length;
    if (df > bestDf || (df === bestDf && best !== null && cand < best)) {
      best = cand;
      bestDf = df;
    }
  }
  return best;
}

// Question shapes that say what kind of story is wanted without naming its topic: "tell me about a mistake", "catches problems
// before users notice", "his strongest project", "biology data". Each adds terms that stories of that kind carry (their
// tags and summaries use these words), at CUE_WEIGHT of the turn's weight. General to the corpus, not to one question.
const CUE_WEIGHT = 0.5;
export const CUES = [
  { re: /\b(?:mistakes?|messed\s+up|screwed\s+up|went\s+wrong|goes\s+wrong|fail(?:ed|ure|ures)?|wrong\s+call|learn(?:ed|t)?\s+from)\b/i, add: "mistake wrong incident root cause lesson" },
  { re: /\b(?:strongest|best|top|flagship|proudest|most\s+impressive)\s+(?:project|piece|example|story|work|case\s+study)\b/i, add: "strongest", weight: 3 },
  { re: /\b(?:before\s+(?:users?|anyone|consumers?|stakeholders?)\s+(?:notice|see|complain|report)|catch(?:es)?\s+(?:problems?|issues?|bugs?)|detect(?:s|ed|ing)?\s+(?:problems?|issues?|failures?)|proactive(?:ly)?|silent(?:ly)?\s+fail\w*|looked?\s+fine|stale\s+data)\b/i, add: "alarm alert monitor gate silent quality check" },
  { re: /\b(?:other\s+teams?|cross[- ]?(?:team|functional)|stakeholders?|non[- ]?technical|domain\s+experts?|collaborat\w*|disagree\w*|conflict|pushback)\b/i, add: "stakeholder analyst researcher partner team" },
  { re: /\b(?:slow|slower|slowest|faster|speed(?:ed|ing)?\s+up|latency|long[- ]running|bottleneck)\b/i, add: "performance tuning optimization reduced minutes" },
  { re: /\b(?:cheaper|cost\s+sav\w*|reduc(?:e|ed|ing)\s+(?:the\s+)?(?:cost|spend|bill)|saved?\s+money)\b/i, add: "cost reduction savings" },
  { re: /\b(?:healthcare|health\s+care|biolog\w*|medical|clinical|scientific|life\s+sciences?|biotech|bioinformatics)\b/i, add: "hubmap atlas cell tissue ontology genomics research" },
  { re: /\b(?:banking|bank|fintech|trading|brokerage|stock\s+market|securities)\b/i, add: "etrade brokerage orders market" },
  { re: /\b(?:automat\w*|streamlin\w*|manual\s+(?:process|steps?|work))\b/i, add: "automate manual template config process" },
  { re: /\b(?:under\s+pressure|deadline|urgent(?:ly)?|firefight\w*|outage|pager|paged)\b/i, add: "incident on call outage tier" },
];

// A short turn that points back ("how much time did it save?", "any incidents there?") has nothing to search on its own:
// the turns before it carry the topic.
const POINTS_BACK = /\b(it|that|this|those|these|them|there|its|same|other|another|else|what about|how about|how much|which one)\b/i;


// Production AI stories (the owner's most important question: "what AI has he run in production?"). Pinned when the
// conversation is about AI work, whatever BM25 and the per-file cut would otherwise leave out.
export const AI_STORY_SLUGS = ["current-role-llm-incident-triage", "rocket-cdm-slack-rag-assistant"];

// Diacritics folded away ("producción" -> "produccion", "künstliche" -> "kunstliche"): the tokenizer splits on anything that
// is not A-Z, so an accented letter would otherwise cut a word in two.
const fold = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// Words and phrases that say a question is about AI work. Tested on folded text, whole words only ("Airflow" and "AWS Glue"
// do not match "ai"). English; Spanish, French, Portuguese (ia, inteligencia artificial, aprendizaje automatico, agente,
// asistente); German (KI, kunstliche Intelligenz, maschinelles Lernen, Assistent); Hindi transliteration (kritrim buddhimatta).
const AI_ALIAS = String.raw`(?:a\.i\b\.?|ia|(?:inteligencia|intelligence)\s+art[a-z]+|kunstliche[a-z]*\s+intelligenz|kuenstliche[a-z]*\s+intelligenz|kritrim\s+buddhi(?:matta)?|(?:aprendizaje|apprentissage|aprendizado|aprendizagem)\s+(?:automatic[oa]|automatique|de\s+maquina|machine|automatica)|maschinelle[a-z]*\s+lernen|mashin\s+lerning|machine\s+learning)`;
const AI_ALIASES_RE = new RegExp(String.raw`(?<![A-Za-z0-9])${AI_ALIAS}(?![A-Za-z0-9])`, "gi");
const AI_RE = new RegExp(
  String.raw`(?<![A-Za-z0-9])(?:${AI_ALIAS}|ai|ml|llms?|gen\s?ai|generati(?:ve|v|va|vo|f|fs|ve)s?|rag|agent(?:s|e|es|ic)?|assistant(?:s|e|es)?|assistent(?:en)?|asistentes?|chatbots?|copilots?|langgraph|langchain|embeddings?|retrieval[\s-]augmented)(?![A-Za-z0-9])`,
  "i"
);
const GERMAN_KI = /(?<![A-Za-z0-9])KI(?![A-Za-z0-9])/;

// True when any user turn is about AI work. Deterministic: regex over the folded turns, no model.
export function hasAiIntent(userTurns) {
  for (const t of Array.isArray(userTurns) ? userTurns : []) {
    const f = fold(t);
    if (AI_RE.test(f) || GERMAN_KI.test(f)) return true;
  }
  return false;
}

// Common recruiter words in other languages, by folded lowercase word, expanded like ABBREVIATIONS.
export const TRANSLATIONS = {
  experiencia: "experience",
  experience: "experience",
  erfahrung: "experience",
  proyectos: "projects",
  proyecto: "project",
  projets: "projects",
  projet: "project",
  projekte: "projects",
  projekt: "project",
  produccion: "production",
  produktion: "production",
  producao: "production",
  datos: "data",
  donnees: "data",
  daten: "data",
  dados: "data",
};

// Phrases that normalise before tokenising: "CI/CD" and "SCD type 2" would otherwise fall apart into stopword-like pieces.
const NORMALISE = [
  [/\bci\s*\/\s*cd\b/gi, "cicd"],
  [/\bscd\s*(?:type\s*)?2\b/gi, "scd2"],
  [/\bon-call\b/gi, "oncall"],
];

// {query, roles}. query: term -> weight. Earlier turns weigh 1 (latestWeight when the latest turn points back), the latest
// turn weighs latestWeight; synonyms add SYNONYM_WEIGHT of their source, abbreviations ABBREVIATION_WEIGHT, a corrected typo
// TYPO_WEIGHT. roles: the roles any turn named (see ROLE_CUES).
function buildQuery(userTurns, synonyms, ix) {
  const turns = (Array.isArray(userTurns) ? userTurns : []).map((t) => String(t ?? ""));
  const direct = new Map();
  const extra = new Map();
  const roles = new Set();
  const latestIdx = turns.length - 1;
  const follow = turns.length > 1 && POINTS_BACK.test(turns[latestIdx]);
  const abbr = compile(ABBREVIATIONS);
  const trans = compile(TRANSLATIONS);
  const bump = (m, term, w) => m.set(term, Math.max(m.get(term) ?? 0, w));
  turns.forEach((raw, i) => {
    const w = i === latestIdx ? LIMITS.latestWeight : follow ? LIMITS.latestWeight : 1;
    const split = splitRoles(raw);
    split.roles.forEach((r) => roles.add(r));
    let text = fold(split.text).replace(AI_ALIASES_RE, " ai ").replace(GERMAN_KI, " ai ");
    for (const [re, to] of NORMALISE) text = text.replace(re, to);
    for (const { re, add, weight = CUE_WEIGHT } of CUES) if (re.test(text)) for (const t of add.split(" ")) bump(extra, stem(t), w * weight);
    for (const rawTerm of rawTerms(text)) {
      const term = stem(rawTerm);
      direct.set(term, (direct.get(term) ?? 0) + w);
      for (const a of abbr.get(stem(rawTerm)) ?? []) bump(extra, a, w * ABBREVIATION_WEIGHT);
      for (const a of trans.get(stem(rawTerm)) ?? []) bump(extra, a, w * ABBREVIATION_WEIGHT);
      if (ix && !ix.postings.has(term)) {
        const fix = correct(term, ix);
        if (fix) bump(extra, fix, w * TYPO_WEIGHT);
      }
    }
  });
  const query = new Map(direct);
  for (const [term, w] of extra) if (!direct.has(term)) query.set(term, Math.max(query.get(term) ?? 0, w));
  const syn = compile(synonyms);
  for (const [term, w] of direct) {
    for (const s of syn.get(term) ?? []) {
      if (direct.has(s)) continue;
      query.set(s, Math.max(query.get(s) ?? 0, w * SYNONYM_WEIGHT));
    }
  }
  return { query, roles };
}

// chunks: [{id, slug, role, title, tags, text}], userTurns: string[] (oldest first). Returns chunks in rank order.
export function retrieve(chunks, userTurns, { synonyms = SYNONYMS, topK = LIMITS.topK, perFile = LIMITS.perFile, maxChars = LIMITS.maxChars } = {}) {
  if (!Array.isArray(chunks) || chunks.length === 0) return [];
  const ix = indexFor(chunks);
  const { query, roles } = buildQuery(userTurns, synonyms, ix);
  if (query.size === 0 && roles.size === 0) return [];

  const { k1, b } = LIMITS;
  const raw = new Float64Array(ix.n);
  for (const [term, qw] of query) {
    const p = ix.postings.get(term);
    if (!p) continue;
    const idf = ix.idf.get(term);
    for (let k = 0; k < p.ids.length; k++) {
      const i = p.ids[k];
      const f = p.fs[k];
      raw[i] += qw * idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * ix.len[i]) / ix.avg)));
    }
  }
  // Role lift. A question that only names a role ("What did he do at Rocket?") has no terms: that role's chunks, summaries
  // first. Otherwise a chunk of a named role scores ROLE_BOOST times its match plus ROLE_FLOOR of the best match
  // in the corpus, so "Which projects best show his data engineering work?" reaches project chunks that lack the generic
  // words "data engineer".
  let top = 0;
  for (const v of raw) if (v > top) top = v;
  const scored = [];
  for (let i = 0; i < ix.n; i++) {
    let score = raw[i];
    if (roles.has(chunks[i].role)) {
      if (query.size === 0) score = String(chunks[i].id ?? "").endsWith("#summary") ? 1 : 0.9;
      else score = score * ROLE_BOOST + ROLE_FLOOR * top;
    }
    if (score > 0) scored.push({ i, score: String(chunks[i].id ?? "").endsWith("#summary") ? score * SUMMARY_BOOST : score });
  }
  scored.sort((x, y) => y.score - x.score || x.i - y.i);

  const taken = new Set();
  const perSlug = new Map();
  let chars = 0;
  // AI-work intent: the best chunk of each production AI story is taken first, so neither topK nor perFile nor maxChars can
  // drop it. A story with no scored chunk contributes its summary (else its first chunk), ranked last.
  if (hasAiIntent(userTurns)) {
    for (const slug of AI_STORY_SLUGS) {
      if (taken.size >= topK) break;
      let pick = scored.find(({ i }) => chunks[i].slug === slug)?.i;
      if (pick === undefined) {
        const own = chunks.map((ch, i) => i).filter((i) => chunks[i].slug === slug);
        pick = own.find((i) => String(chunks[i].id ?? "").endsWith("#summary")) ?? own[0];
        if (pick === undefined) continue;
        scored.push({ i: pick, score: 0 });
      }
      taken.add(pick);
      perSlug.set(slug, 1);
      chars += String(chunks[pick].text ?? "").length;
    }
  }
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
