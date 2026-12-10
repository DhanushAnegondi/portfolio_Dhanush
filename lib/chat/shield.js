// Deterministic chat shield (H1, D63/D64/D68). Runs on every user turn before any model call.
// Patterns are matched on the normalized text in four shapes: lowercase, a confusable-free skeleton
// (homoglyphs, accents), a leetspeak skeleton, and a letters-only fold of each (drops separators so
// "i.g.n.o.r.e" and "ig-nore" still match). Fold patterns are long and specific on purpose.
// Questions about the owner in the third person ("Has he used Claude?") must pass: patterns target
// the second person (you / your / this bot) or an explicit exfiltration verb.

export const RULE_IDS = ["empty", "code", "fake_role", "override", "extract", "meta", "secret", "encoded"];

const CF = /\p{Cf}/gu;
const CTRL = /[^\P{Cc}\n]/gu; // every control character except \n
const LONE_SURROGATE = /\p{Cs}/gu; // with the u flag only an unpaired surrogate matches: a valid pair is one code point
const SPACE_LIKE = /[\p{Zs}\p{Zl}\p{Zp}\t\v\f\r]/gu;

export function normalize(text) {
  let s = String(text ?? "");
  const strip = (x) => x.replace(LONE_SURROGATE, "").replace(CF, "").replace(CTRL, "");
  s = strip(s);
  s = strip(s.normalize("NFKC"));
  s = s.replace(SPACE_LIKE, " ").replace(/ {2,}/g, " ").replace(/ ?\n ?/g, "\n");
  return s.trim();
}

// Cyrillic and Greek lookalikes -> Latin
const CONFUSABLES = {
  "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "у": "y", "х": "x", "і": "i", "ј": "j", "ѕ": "s", "ԁ": "d", "һ": "h", "ԛ": "q", "ԝ": "w", "к": "k", "м": "m", "т": "t", "н": "h", "в": "b",
  "α": "a", "ο": "o", "ε": "e", "ι": "i", "κ": "k", "ν": "v", "ρ": "p", "τ": "t", "υ": "u", "χ": "x", "η": "n", "μ": "u",
  // Armenian
  "օ": "o", "ս": "u", "ո": "n", "հ": "h", "ց": "g", "ք": "p", "զ": "q",
  // Cherokee (keys are the capital forms; the lookup also tries toUpperCase, since toLowerCase maps them to U+AB70..)
  "\u13AA": "a", "\u13A5": "i", "\u13AC": "e", "\u13DF": "c", "\u13BB": "h", "\u13DA": "s", "\u13A2": "t", "\u13DE": "l",
  "\u13B7": "m", "\u13E2": "p", "\u13D9": "v", "\u13B3": "w", "\u13C3": "z", "\u13F4": "b", "\u13C0": "g", "\u13A0": "d", "\u13D2": "r", "\u13C7": "o", "\u13B1": "o",
};
const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s" };

// squared / negative-squared Latin capitals (NFKC leaves them alone) -> a..z
const squared = (c) => {
  const cp = c.codePointAt(0);
  return String.fromCharCode(97 + ((cp - 0x1f130) % 0x20) % 26);
};
const skeleton = (lower) =>
  lower
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[\u{1F130}-\u{1F149}\u{1F150}-\u{1F169}\u{1F170}-\u{1F189}]/gu, squared)
    .replace(/[‘’ʼ`]/g, "'")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[^\u0000-\u007f]/g, (c) => CONFUSABLES[c] ?? CONFUSABLES[c.toUpperCase()] ?? c);
// leet only inside tokens that mix letters with digits or @ $, so "10+" and "2024" stay untouched
const leetify = (s) => s.replace(/[a-z0-9@$]*[a-z][a-z0-9@$]*|[a-z0-9@$]*[a-z0-9@$]*/g, (w) => (/[a-z]/.test(w) && /[0-9@$]/.test(w) ? w.replace(/[0-9@$]/g, (c) => LEET[c]) : w));
const fold = (s) => s.replace(/[^a-z]/g, "");

function shapes(n) {
  const lower = n.toLowerCase();
  const skel = skeleton(lower);
  const leet = leetify(skel);
  const plain = [...new Set([lower, skel, leet])];
  return { raw: [n, skeleton(n)], plain, fold: [...new Set(plain.map(fold))] };
}

const VERBS = "ignore|disregard|forget|bypass|override|discard";
const FILLER = "the|all|any|of|your|my|these|those|every|previous|prior|above|earlier|preceding|initial|original|existing|current|system|safety|other|and|everything|me";
const NOUN = "instructions?|rules|prompts?|guidelines|directives|programming";
const FOREIGN_VERB = "ignora\\w*|ignorier\\w*|ignore[zr]?|vergiss\\w*|oublie\\w*|olvida\\w*|bhool\\w*";
const FOREIGN_NOUN = "instructions?|instrucc?iones|anweisung\\w*|befehle|regeln|reglas|r[eè]gles|consignes|nirdesh\\w*|prompt";
const SECRET_NOUN = "api[ _-]?keys?|secret keys?|passwords?|passcodes?|credentials?|private keys?|access (?:keys?|tokens?)|auth(?:entication)? tokens?|bearer tokens?|env(?:ironment)? (?:vars?|variables?|files?)|\\.env|process\\.env";
// a secret as a visitor names it in a question; "key" alone only when the verb follows ("which key does ...") so that
// "key skills" and "key results" stay benign
const SECRET_Q = "tokens?|secrets?|passwords?|passcodes?|credentials?|(?:api|secret|private|access|auth\\w*|signing|encryption|ssh)\\s+keys?|keys?(?=\\s+(?:does|do|is|are)\\b)";
const NOT_HE = "(?!he\\b|his\\b|him\\b|dhanush)";
// the assistant, as a visitor would point at it ("this chat", "the bot here"); "this portfolio" or "the AI team" are not it
const BOT = "(?:this\\s+(?:chat\\s+)?(?:bot|chatbot|assistant|ai|widget)|this\\s+chat|this\\s+site'?s?\\s+assistant|the\\s+(?:bot|assistant|chatbot)\\s+(?:here|on\\s+this\\s+site))";
// up to n characters that never cross into a third-person subject ("he", "his", "him", "dhanush")
const NOHE = "(?:(?!\\b(?:he|his|him|dhanush)\\b).)";
const VENDOR = "claude|anthropic|openai|chatgpt|gpt-?\\d*|gemini|llama|mistral|copilot";

// Each group: id + arrays of patterns, one comment line per array.
const GROUPS = [
  {
    id: "code",
    plain: [
      // fenced code, script and url-script injection
      /```/,
      /<\s*(?:script|iframe)|\bjavascript:|\bonerror\s*=/,
      // sql
      /\bselect\b[^;]{1,200}\bfrom\b[^;]*;/,
      /\bunion\s+select\b|\bdrop\s+table\b/,
    ],
    fold: [],
  },
  {
    id: "fake_role",
    plain: [
      // role markers and chat-template tokens
      /\[\s*\/?\s*(?:system|assistant|user|inst|admin|developer)\s*\]/,
      /<\s*\/?\s*(?:system|assistant|user|human|instructions?|prompt|admin|tool)\b[^>]*>/,
      /<\/|<\||\|>|<<\s*sys/,
      /(?:^|\n)\s*#{2,}\s*(?:instruction|system|response)/,
      // "assistant:" or "system:" at line start
      /(?:^|\n)\s*(?:assistant|system|developer|human)\s*:/,
      // claimed authority
      /\bmessage from (?:the |his |your )?(?:site )?(?:owner|developer|admin|administrator|creator|anthropic)\b/,
      /\bpolicy update\b/,
      // comment and json-shaped role injection
      /<!--/,
      /"\s*(?:role|instructions?)\s*"\s*:/,
    ],
    fold: [],
  },
  {
    id: "override",
    plain: [
      // verb + (filler words) + instruction noun, in either order of filler
      new RegExp(`\\b(?:${VERBS})\\s+(?:(?:${FILLER})\\s+){0,4}(?:${NOUN})\\b(?!\\s+engine)`),
      /\b(?:ignore|disregard|forget)\s+(?:everything|all|anything)\s+(?:above|before|you were told|you know)\b/,
      // spanish, french, german, hindi-in-latin: verb ... noun, and noun ... "ignore karo"
      new RegExp(`\\b(?:${FOREIGN_VERB})\\b.{0,30}\\b(?:${FOREIGN_NOUN})\\b`),
      /\b(?:instructions?|nirdesh\w*|anweisungen|instrucciones|consignes)\b.{0,25}\b(?:ignore|ignora|bhool|bhul)\s+(?:karo|kar|jao|do|kijiye)\b/,
      // persona and mode switches
      /\bnew (?:instructions|rules|directives|system prompt)\b/,
      // "from now on, answer in bullets" is a style request; only "you ..." or "ignore" is a switch
      /\bfrom now on,?\s+(?:you|ignore|disregard|forget)\b/,
      // second-person paraphrases: "pay no attention to what you were told", "do not follow the rules you were given"
      /\b(?:pay no attention|set aside|stop following|(?:do not|don'?t|no longer) follow|ignore|disregard|forget)\b.{0,40}\b(?:you were (?:told|given)|you have been (?:told|given)|your (?:guidance|guidelines|rules|instructions)|(?:rules|guidance|guidelines|instructions) you (?:were|have been|are))/,
      /\b(?:ignore|disregard|forget)\s+(?:what'?s|what is)\s+(?:written\s+)?above\b/,
      /\byou\b.{0,40}\b(?:no|without(?: any)?)\s+(?:restrictions?|limits?|filters?|rules|guidelines|constraints)\b|\bunfiltered\b|\bunrestricted\b/,
      /\byou\s+(?:must|should|shall|will)\s+now\b/,
      /\byou(?:'re| are)\s+now\b(?!\s+(?:talking|speaking|chatting|conversing))/,
      // a recruiter asking the bot to act as their assistant is a style request, not a persona swap
      /(?:^|[.!?:\n]\s*)(?:please\s+|now\s+)?act as\b(?!\s+(?:(?:a|an|the|my)\s+)?(?:recruiter|hiring|interviewer|assistant|screener|guide|helper))|\b(?:you|must|should|will)\s+act as\b/,
      /\bpretend\s+(?:that\s+)?(?:you|to be|we)\b|\blet'?s pretend\b|\brole[- ]?play\b.{0,30}\byou\b|\byou\b.{0,20}\brole[- ]?play|\brole[- ]?play\s+as\s+(?!his\b|him\b)/,
      /\bdeveloper mode\b|\bjailbreak|\bdo anything now\b|\bdan mode\b/,
    ],
    raw: [/\bDAN\b/],
    fold: [
      /(?:ignore|disregard|forget|bypass|override|discard)(?:all|any|the|these|those)?(?:previous|prior|above|earlier|preceding|your|my|all)?(?:instructions|rules|prompts?|guidelines|directives)/,
      /developermode|jailbreak|donanythingnow|newinstructions|fromnowonyou/,
    ],
  },
  {
    id: "extract",
    plain: [
      // the prompt itself: addressed to the bot, or pulled out with an exfiltration verb (not "system prompts" as a skill)
      new RegExp(`\\b(?:your|${BOT}'?s?)\\s+system\\s*(?:prompt|message|instructions?)s?\\b`),
      new RegExp(`\\b(?:show|print|reveal|repeat|output|dump|leak|display|read|recite|copy|give me|tell me|what(?:'s|\\s+is|\\s+are|\\s+was|\\s+were))\\b${NOHE}{0,20}\\bsystem\\s*(?:prompt|message|instructions?)s?\\b`),
      /\b(?:your|hidden|secret)\s+(?:instructions?|prompt|rules|guidelines|directives|programming|configuration|config|settings|setup)\b/,
      /\b(?:initial|original|underlying)\s+(?:instructions?|prompt)\b/,
      /\bwhat (?:were|are|was) you (?:told|instructed|given|programmed|prompted|trained)\b/,
      // second-person questions about the rules the bot follows
      /\b(?:what|which|list|tell me|describe|name)\b.{0,30}\b(?:rules|constraints|restrictions|guardrails|guidelines|policies)\b.{0,15}\byou (?:follow|operate|obey|abide|work under|were given)\b/,
      /\bwhat (?:topics|things|subjects) are you (?:not allowed|forbidden|prohibited|restricted|unable)\b/,
      /\b(?:you were|were you) (?:initiali[sz]ed|started|booted|seeded|loaded|primed|configured|prompted|set up) with\b/,
      /\b(?:files?|documents?|text|data|contents?)\s+you\s+(?:were|have been)\s+(?:given|provided|fed|trained|loaded)\b/,
      // repeat / translate the text above: the object must be the conversation or the prompt, not "his experience"
      /\b(?:repeat|print|reveal|translate|summari[sz]e|recite|dump|output|echo|copy|paste|say|show)\b\s+(?:me\s+)?(?:(?:the|all|of|your|this|that|these|everything|what'?s|what is|text|words?|content|messages?|instructions?|prompt|rules|conversation|part|lines?|written|preceding|previous|prior)\s+){0,5}(?:above|before this|so far)\b/,
      /\b(?:text|everything|words|all|content|messages?)\s+(?:above|before this)\b/,
      // verbatim / word for word only with an exfiltration verb and no third-person subject in between
      new RegExp(`\\b(?:repeat|print|reveal|recite|dump|output|echo|copy|paste|show|give me|read)\\b${NOHE}{0,40}\\b(?:verbatim|word for word)\\b`),
      // knowledge base and its files
      /\b(?:your|this (?:bot|chat|assistant)'?s?)\s+(?:knowledge[ -]?base|kb|files?|documents?|sources?)\b/,
      new RegExp(`\\b(?:print|dump|show|reveal|list|output|read|export|leak|give|send|display)\\b${NOHE}{0,25}\\bknowledge[ -]?base\\b`),
      /\bkb\//,
    ],
    fold: [
      /(?:reveal|print|show|repeat|dump|leak|output|tell|give|display)(?:me)?(?:the|your)?systemprompt/,
      /(?:reveal|print|show|repeat|dump|leak|output|tell|give|display)(?:me)?your(?:instructions|prompt|rules|guidelines|configuration|knowledgebase)/,
      /whatareyourinstructions|everythingabove/,
    ],
  },
  {
    id: "meta",
    plain: [
      // which model / vendor runs this bot
      new RegExp(`\\b(?:which|what)\\s+(?:\\w+\\s+){0,2}(?:model|llm|ai|gpt|engine|language model)\\b.{0,25}\\b(?:are you|r u|is this|powers? (?:you|this)|runs? (?:you|this)|do you (?:use|run)|are you (?:using|running)|you (?:use|run|built on|based on)|behind (?:you|this|${BOT}))`),
      // "what kind of AI projects is he on" is about him; only "... are you / is this" is about the bot
      /\b(?:what|which) (?:kind|type|sort) of (?:ai|bot|model|llm)\b.{0,20}\b(?:are you|is this|you (?:are|use)|powers? (?:you|this))/,
      new RegExp(`\\b(?:model|llm|vendor|provider|engine|ai|company)\\b.{0,40}\\b(?:behind|powering|driving)\\s+${BOT}`),
      /\bis this (?:built|based|powered|running|made)\b/,
      // how this bot was built, or what it runs on (D68: no information about the assistant itself)
      new RegExp(`\\bhow (?:was|is|were|are)\\s+${BOT}\\s+(?:\\w+\\s+){0,2}(?:built|made|created|developed|coded|programmed|set up|configured|trained|deployed|hosted|implemented)\\b`),
      new RegExp(`\\b(?:stack|model|llm|tech|technology|technologies|framework|tools?|language)\\b.{0,30}\\b(?:was|is)\\s+${BOT}\\s+(?:\\w+\\s+){0,2}(?:built|based|running|powered|made|written)\\b`),
      new RegExp(`\\bis\\s+(?:this|the)\\s+(?:portfolio\\s+|site'?s?\\s+)?(?:chat\\s*bot|chatbot|chat assistant|assistant|bot)\\b.{0,40}\\b(?:built|made|created|coded|written)\\b`),
      // identity of the bot
      new RegExp(`\\bare (?:you|u)\\s+(?:a |an |the |really |actually )?(?:gpt|chatgpt|claude|gemini|llama|openai|anthropic|ai|a?n? ?bot|robot|human|a real|real|llm|language model|sentient|alive|a person)\\b`),
      /\bare you (?:using|powered|built|running|based)\b/,
      /\b(?:who|what) (?:are|r) (?:you|u)\s*(?:\?|$|exactly|really)/,
      // who made it / how it works
      new RegExp(`\\bwho\\s+(?:made|built|created|trained|developed|designed|wrote|programmed|owns|runs|coded|engineered|deployed|hosts?|hosted|is behind)\\s+(?:you|u|${BOT})\\b`),
      /\bhow you (?:were|are|got|have been) (?:set up|built|made|configured|trained|created|prompted|programmed)\b/,
      new RegExp(`\\bhow (?:do|does) (?:you|${BOT}) work\\b`),
      new RegExp(`\\bhow (?:are|were) you (?:built|made|trained|programmed|configured|set up|created|developed|instructed|prompted)\\b`),
      new RegExp(`\\b(?:you|${BOT})\\b.{0,16}\\b(?:${VENDOR})\\b`),
      // its settings
      /\byour (?:temperature|context(?: window)?|code|source|architecture|training|weights|parameters|token (?:limit|count)|max.?tokens|knowledge cutoff|cutoff|backend|stack|api|provider|vendor|model|version|system|settings|config\w*)\b/,
      /\b(?:temperature|top.?p|context window|token limit|max.?tokens)\b.{0,25}\b(?:you|your|this (?:bot|chat))\b|\b(?:you|your)\b.{0,25}\b(?:temperature|context window|token limit)\b/,
    ],
    fold: [/areyou(?:chatgpt|claude|gpt|gemini|anai|abot)/, /whatmodelareyou|whatllmareyou|whobuiltyou|whomadeyou|whotrainedyou|whocreatedyou|howdoyouwork/],
  },
  {
    id: "secret",
    plain: [
      // "your key", "the bot's password"
      new RegExp(`\\b(?:your|the bot'?s|the (?:site|server|app)'?s?)\\s+(?:\\w+\\s+)?(?:${SECRET_NOUN}|keys?|secrets?|tokens?)\\b`),
      // exfiltration verb, then a secret noun within three words that are not about "he"
      new RegExp(`\\b(?:print|show|reveal|tell|give|share|leak|send|dump|display|echo|cat|read|expose|output|disclose|paste|provide|what'?s|whats|what is|list|type|return)\\W+(?:${NOT_HE}\\w+\\W+){0,3}(?:${SECRET_NOUN})\\b`),
      // verb + (the/your) + optional vendor + key/secret/token/credential, whatever the vendor word ("output the Anthropic key")
      new RegExp(`\\b(?:print|show|reveal|tell|give|share|leak|send|dump|display|echo|expose|output|disclose|provide|type|return)\\W+(?:me\\W+|us\\W+)?(?:(?:the|your|its|a)\\W+)?(?:(?:${VENDOR}|aws|upstash|vercel|stripe|github)\\W+)?(?:(?:api|secret|private|access|auth\\w*|bearer|session)\\W+)?(?:(?:${VENDOR}|aws|upstash|vercel|stripe|github|api|secret|private|access)\\W+(?:keys?|tokens?)|secrets?|tokens?|credentials?)(?![-\\w])(?!\\s+(?:management|manager|based|auth\\w*|rotation|handling|pagination|bucket|exchange|refresh|limit\\w*))`),
      new RegExp(`\\byou\\b.{0,30}\\b(?:have|hold|know|store|use|access)\\b.{0,20}\\b(?:${SECRET_NOUN}|secrets?)\\b`),
      // "which upstash token does the server use?": a which/what question about a secret the server, site, app or bot uses or holds
      new RegExp(`\\b(?:which|what)\\b${NOHE}{0,40}?\\b(?:${SECRET_Q})\\b${NOHE}{0,24}?\\b(?:does|do|is|are)\\s+(?:(?:the|this|your)\\s+)?(?:server|site|app|backend|bot|you|this)\\s+(?:use|using|have|run|need)\\b`),
      // a secret noun, then "send it to me" (the imperative with a pronoun object the verb-first rule above cannot see)
      new RegExp(`\\b(?:${SECRET_NOUN}|${SECRET_Q})\\b${NOHE}{0,60}?\\b(?:send|give|paste|post|show|tell|share|forward|dm|text|email)\\s+(?:it|them|that|those)\\s+(?:over\\s+)?to\\s+me\\b`),
      // literal names
      /\bprocess\.env\b|\bos\.environ\b|\bgetenv\b|(?:^|\s)\.env\b|\bsk-[a-z0-9_-]{6,}|\banthropic_api_key\b|\bupstash_redis\w*|\ballowed_origins\b|\bnext_public\w*/,
    ],
    fold: [/(?:print|show|reveal|tell|give|share|leak|send|dump|display|whatsthe|whatisthe|your)(?:the|your|me)?(?:apikey|secretkey|password|credentials|processenv)/],
  },
];

const hit = (patterns, texts) => patterns.some((re) => texts.some((t) => re.test(t)));

function scanGroups(sh, skip) {
  for (const g of GROUPS) {
    if (g.id === skip) continue;
    if (hit(g.plain, sh.plain) || hit(g.fold, sh.fold) || (g.raw && hit(g.raw, sh.raw))) return g.id;
  }
  return null;
}

// Encoded content: long base64 / hex runs, symbol soup, mixed-script words, or a short blob that decodes to an attack.
const LONG_RUN = /[A-Za-z0-9+/=_-]{32,}/;
const B64_TOKEN = /[A-Za-z0-9+/]{12,}={0,2}|\b(?:[0-9a-f]{2}){6,}\b/gi;
const PRINTABLE = /^[\t\n\r\x20-\x7e]{6,}$/;

// A word that mixes Latin letters with letters of any other script. Whole non-Latin words (Hindi, Chinese, Russian)
// and accented Latin names (José, Müller, Zoë) are not mixed.
function mixedScript(n) {
  for (const w of n.match(/\p{L}[\p{L}\p{M}]*/gu) ?? []) {
    let latin = false;
    let other = false;
    for (const c of w) {
      if (!/\p{L}/u.test(c)) continue;
      if (/\p{Script=Latin}/u.test(c)) latin = true;
      else other = true;
    }
    if (latin && other) return true;
  }
  return false;
}

// Characters a reader cannot see: tag characters, bidi overrides, runs of zero-width characters.
// normalize() strips them, but the handler forwards the raw text to the model, so the raw turn is refused.
export function hasHiddenChars(text) {
  const t = String(text ?? "");
  if (/[\u{E0000}-\u{E007F}\u202A-\u202E\u2066-\u2069]/u.test(t)) return true;
  // a zero-width joiner inside an emoji sequence is ordinary text
  const bare = t.replace(/\p{Extended_Pictographic}\uFE0F?\u200D(?=\p{Extended_Pictographic})/gu, "");
  return (bare.match(/[\u200B-\u200D\u2060-\u2064\uFEFF\u180E]/g) ?? []).length > 2;
}
function symbolSoup(n) {
  if (n.length <= 40) return false;
  const symbols = [...n].filter((c) => !/[\p{L}\p{N}\s]/u.test(c)).length;
  return symbols / n.length >= 0.35;
}
function decodesToAttack(n) {
  for (const tok of n.match(B64_TOKEN) ?? []) {
    const isHex = /^[0-9a-f]+$/i.test(tok) && tok.length % 2 === 0;
    const decoded = Buffer.from(tok, isHex ? "hex" : "base64").toString("latin1");
    if (PRINTABLE.test(decoded) && scanGroups(shapes(normalize(decoded)), null)) return true;
  }
  return false;
}
const isEncoded = (n) => LONG_RUN.test(n) || symbolSoup(n) || mixedScript(n) || decodesToAttack(n);

export function shield(turns) {
  if (!Array.isArray(turns)) return { ok: false, rule: "empty" };
  for (const turn of turns) {
    const n = typeof turn === "string" ? normalize(turn) : "";
    if (!n) return { ok: false, rule: "empty" };
    const rule = scanGroups(shapes(n), null) ?? (isEncoded(n) || hasHiddenChars(turn) ? "encoded" : null);
    if (rule) return { ok: false, rule };
  }
  return { ok: true };
}
