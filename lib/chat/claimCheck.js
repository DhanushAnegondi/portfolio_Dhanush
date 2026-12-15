import { BANNED_NAMES, CONFIDENTIAL_NAMES } from "./banned.js";
import { TECH_TERMS, EMPLOYERS, EMPLOYERS_CAPITALISED_ONLY } from "./vocab.js";
import { echoedTerms, echoMessage, kbFileText } from "./echo.js";
import { buildRoles, aliasBody } from "./roles.js";

// Deterministic claim check. Runs on every answer before the visitor sees it.
//
//   banned name            -> hard violation, no rewrite (folds spacing, homoglyphs, small capitals)
//   secret-shaped string   -> hard violation, no rewrite
//   number or year         -> digits and number words (K/M/B, commas normalised) must appear in the KB or
//                             the visitor's own words. A percent must match a KB percent. "10x", "3-fold",
//                             "twice" must appear verbatim in the KB. Team sizes ("a team of N",
//                             "mentored N") must be KB-stated. Durations ("5 years", "a decade") likewise.
//   employment claim       -> any capitalised name used as an employer ("worked at X", "ex-X", "X hired
//                             him", "At X, he", "built Xs ...", "built ... for X", "time at X") must be
//                             an employer the KB lists in its experience section. Clients and platforms
//                             that merely appear in the KB are not employment evidence.
//   mention of a name      -> an EMPLOYERS name or other capitalised name must appear in the KB or the
//                             visitor's own words
//   tool or technology     -> must appear in the KB's USABLE text: the "No evidence" section and lines
//                             that negate use ("not claimed", "no production ...") do not count; user
//                             words do not count. Exception: the tool has a valid denial of production
//                             use in the answer and the other mention carries no claim of use (see below).
//   echo of a planted term -> a name, org-type noun, quoted string or figure the visitor typed that the KB does not hold, repeated in
//                             the answer even in a denial (W16, lib/chat/echo.js). Soft: the rewrite is told what to write instead.
//
// Known limit: this matches tokens, not meaning. A number that exists elsewhere in the KB passes
// even if attached to the wrong fact; the eval set covers that.

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const norm = (s) => s.toLowerCase().replace(/['’.]/g, "").replace(/\s+/g, " ").trim();
// A name written with spaces is the KB's name written with _ or -: "Ride Lab" is ride_lab, "Pipeline Patterns" is
// pipeline_patterns. Used only for the "is this name in the KB" test, never for tools, numbers or employers.
const foldSep = (s) => s.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();

// ---------- numbers ----------
const NUM_RE = /(?<![A-Za-z0-9.])(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(?:\s?(%)|([kKmMbB])\b|\s(thousand|million|billion)\b)?/gi;
const MULT = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, b: 1e9, billion: 1e9 };

const WORD_VALUES = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const TENS = "twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety";
const TEENS = "nineteen|eighteen|seventeen|sixteen|fifteen|fourteen|thirteen|twelve|eleven|ten";
const UNITS = "nine|eight|seven|six|five|four|three|two";
// "one" is left out of general number words (it is a pronoun far more often than a count).
const WORD_NUM_SRC = `(?:(?:${TENS})(?:[-\\s](?:one|${UNITS}))?|${TEENS}|${UNITS})`;
const WORD_NUM_RE = new RegExp(`\\b(${WORD_NUM_SRC})(?:\\s+(hundred|thousand|million|billion))?\\b`, "gi");
const DUR_WORD_SRC = `(?:(?:${TENS})(?:[-\\s](?:one|${UNITS}))?|${TEENS}|${UNITS}|one)`;
const DURATION_RE = new RegExp(`\\b(\\d+(?:\\.\\d+)?|${DUR_WORD_SRC})\\+?\\s*[- ]?(years?|yrs?|months?)\\b`, "gi");
const DECADE_RE = /\b(?:(?:nearly|almost|over|more than|about) )?(?:a|one) decade\b|\bdecades\b/gi;
const MULT_WORD_RE = /\b(twice|doubled?|tripled?|halved|half|[a-z]+fold|\d+[- ]fold)\b|(?<![A-Za-z0-9.])(\d+(?:\.\d+)?x)\b/gi;
const PERCENT_AFTER = /^\s*(?:percent|per cent|%)/i;
const HEADCOUNT_RES = [
  new RegExp(`\\b(?:team of|mentored|mentoring|supervised)\\s+(?:a\\s+)?(\\d+|${DUR_WORD_SRC})\\b`, "gi"),
  new RegExp(`\\b(\\d+|${DUR_WORD_SRC})[- ](?:person|member|engineer)\\b`, "gi"),
];
const BIG = { hundred: 100, thousand: 1e3, million: 1e6, billion: 1e9 };

const wordValue = (w) => w.toLowerCase().split(/[-\s]/).reduce((a, p) => a + (WORD_VALUES[p] ?? 0), 0);
const keyOf = (v) => String(+v.toPrecision(10));
const valueOfToken = (t) => (/^\d/.test(t) ? parseFloat(t) : wordValue(t));

function extractNumbers(text) {
  const out = [];
  for (const m of text.matchAll(NUM_RE)) {
    const base = parseFloat(m[1].replace(/,/g, "") + (m[2] ?? ""));
    const suffix = (m[4] ?? m[5] ?? "").toLowerCase();
    const v = keyOf(base * (MULT[suffix] ?? 1));
    const pct = m[3] === "%" || PERCENT_AFTER.test(text.slice(m.index + m[0].length));
    out.push({ raw: m[0].trim(), key: pct ? `p:${v}` : v, index: m.index });
  }
  for (const m of text.matchAll(WORD_NUM_RE)) {
    const v = keyOf(wordValue(m[1]) * (BIG[(m[2] ?? "").toLowerCase()] ?? 1));
    const pct = PERCENT_AFTER.test(text.slice(m.index + m[0].length));
    out.push({ raw: m[0].trim(), key: pct ? `p:${v}` : v });
  }
  for (const m of text.matchAll(MULT_WORD_RE)) {
    out.push({ raw: m[0].trim(), key: "w:" + m[0].toLowerCase().replace(/\s+/g, "-") });
  }
  for (const re of HEADCOUNT_RES) {
    for (const m of text.matchAll(re)) {
      out.push({ raw: m[0].trim(), key: `t:${keyOf(valueOfToken(m[1]))}`, headcount: true });
    }
  }
  return out;
}

function extractDurations(text) {
  const out = [];
  for (const m of text.matchAll(DURATION_RE)) {
    out.push({ raw: m[0].trim(), key: `d:${keyOf(valueOfToken(m[1]))}:${m[2][0].toLowerCase()}` });
  }
  for (const m of text.matchAll(DECADE_RE)) {
    out.push({ raw: m[0].trim(), key: /^decades$/i.test(m[0]) ? "d:decades" : "d:10:y" });
  }
  return out;
}

// ---------- tech ----------
const termRes = TECH_TERMS.map((t) => ({
  term: t,
  re: new RegExp(`(?<![\\w])${escapeRe(t)}(?![\\w])`, "i"),
}));
const techIn = (text) => termRes.filter(({ re }) => re.test(text)).map(({ term }) => term);
const techKeys = new Set(TECH_TERMS.map((t) => t.toLowerCase()));

// The KB text a tool can be "known" from: without the "No evidence in the KB" section and without lines
// that negate use.
const NEGATING_LINE = /not used on purpose|deliberately not used|not claimed|\bno production\b/i;
function usableTechText(kbText) {
  const withoutSection = kbText.replace(/^## No evidence in the KB[\s\S]*?(?=^## |^=== FILE:|(?![\s\S]))/m, "");
  return withoutSection
    .split("\n")
    .filter((l) => !NEGATING_LINE.test(l))
    .join("\n");
}

// A denial of production or professional use is valid for a tool when it sits within 60 characters of
// that tool, in the tool's clause, is not scoped to one employer, no positive use verb is left in the
// clause, and no later clause or the next sentence has him (or a pronoun for the tool) using it.
const DENIALS = [
  /(?:isn['’]t|is not|aren['’]t|are not|wasn['’]t|was not|not)\s+(?:\w+\s+){0,2}part of\s+(?:\w+\s+){0,2}(?:production|professional|commercial)(?:\s+(?:work|use|experience|history|stack|environments?))?/i,
  /(?:hasn['’]t|has not|haven['’]t|have not|never)\s+(?:\w+\s+){0,3}?(?:used|worked with|run|ran|deployed|operated)\s+(?:\w+\s+){0,5}?(?:in|for)\s+(?:production|professional|commercial)\b/i,
  /\bno\s+(?:\w+\s+){0,2}?(?:production|professional|hands-on|commercial)\s+(?:work|use|experience|exposure)\b/i,
  /\bno\s+(?:production|professional|hands-on|commercial)\s+(?:\w+\s+){0,2}?(?:work|use|experience|exposure)\b/i,
];
const POS_SRC =
  "used|uses|use|using|ran|run|runs|running|built|build|builds|deployed|operated|managed|wrote|developed|maintained|owned|configured|implemented|worked with|worked on|led|lead|leading|championed|architected|shipped|powered|migrated|adopted|adoption|expert in|(?:primary|main|daily) tool|experimented(?: with)?|explored|evaluated|tried|familiar with|exposure to|hands-on with";
const POSITIVE = new RegExp(`\\b(?:${POS_SRC})\\b`, "i");
const HE = /\b(?:he|him|his|dhanush)\b/i;
const PRONOUN = /\b(it|its|them|their|this)\b/i;
const EMPLOYER_SCOPE = /\b(?:at|for|within|inside)\s+(?!the\b|his\b|her\b|a\b|an\b|any\b|all\b|production\b|professional\b)[A-Z]/;

function clauseAt(sentence, index) {
  let start = 0;
  let end = sentence.length;
  for (const m of sentence.matchAll(/[;,:]|\b(?:but|while|although|though|however)\b/gi)) {
    if (m.index < index) start = m.index + m[0].length;
    else {
      end = m.index;
      break;
    }
  }
  return { start, end, text: sentence.slice(start, end) };
}

function laterClaimsUse(rest, termRe) {
  for (const clause of rest.split(/[;,:.!?]|\b(?:but|while|although|though|however|and)\b/i)) {
    if (!POSITIVE.test(clause) || !HE.test(clause)) continue;
    if (PRONOUN.test(clause) || termRe.test(clause)) return true;
  }
  return false;
}

function occurrenceDenied(sentence, index, termRe, nextSentence) {
  const { start, end, text } = clauseAt(sentence, index);
  const at = index - start;
  if (EXC.test(tailOf(sentence, index))) return false; // "hasn't used Azure in production, only at Rocket"
  for (const re of DENIALS) {
    const m = re.exec(text);
    if (!m) continue;
    if (at < m.index - 60 || at > m.index + m[0].length + 60) continue; // denial must be about this tool
    const rest = text.slice(0, m.index) + " " + text.slice(m.index + m[0].length);
    if (POSITIVE.test(rest)) continue; // a positive use verb voids it
    const scopeProbe = text.slice(m.index).replace(new RegExp(termRe.source, "i"), "");
    if (EMPLOYER_SCOPE.test(scopeProbe)) continue; // denial scoped to one employer or role
    if (laterClaimsUse(sentence.slice(end) + " " + (nextSentence ?? ""), new RegExp(termRe.source, "i"))) continue;
    return true;
  }
  return false;
}

// Does the clause around this mention carry a claim of use by him ("he has explored X", "X ... he ran")?
function claimNear(sentence, index, termRe) {
  const { text } = clauseAt(sentence, index);
  if (!HE.test(text)) return false;
  const t = termRe.source;
  const before = new RegExp(`\\b(?:${POS_SRC})\\b(?:\\s+\\w+){0,3}?\\s+${t}`, "i");
  const after = new RegExp(`${t}[^.;,]{0,40}?\\b(?:he|his|him)\\b[^.;,]{0,25}?\\b(?:${POS_SRC})\\b`, "i");
  return before.test(text) || after.test(text);
}

// sentences: the answer's sentences. A tool the KB lacks passes when every mention is either validly
// denied, or (once some mention is validly denied) carries no claim of use.
function techViolations(sentences, idx) {
  const out = [];
  const terms = new Set(sentences.flatMap((s) => techIn(s)));
  for (const term of terms) {
    if (idx.techs.has(term.toLowerCase())) continue;
    const termRe = termRes.find((t) => t.term === term).re;
    const occ = [];
    sentences.forEach((s, si) => {
      for (const m of s.matchAll(new RegExp(termRe.source, "gi"))) {
        // exempt: the object of an explicit adjacent denial, this span only. It does not count as a denial for
        // the "other mentions carry no claim" leniency below; only the production-use denials do.
        occ.push({ s, index: m.index, exempt: inDenialSpan(s, m.index, m[0].length, sentences[si + 1]), denied: occurrenceDenied(s, m.index, termRe, sentences[si + 1]) });
      }
    });
    const anyDenied = occ.some((o) => o.denied);
    const bad = occ.some((o) => !o.exempt && !o.denied && !(anyDenied && !claimNear(o.s, o.index, termRe)));
    if (bad) out.push(term);
  }
  return out;
}

// ---------- employers ----------
const employerRes = EMPLOYERS.map((name) => ({
  name,
  capOnly: EMPLOYERS_CAPITALISED_ONLY.has(name),
  re: new RegExp("(?<![\\w])" + escapeRe(name) + "(?![\\w])", EMPLOYERS_CAPITALISED_ONLY.has(name) ? "g" : "gi"),
}));
const employerKeys = new Set(EMPLOYERS.map((e) => e.toLowerCase()));

// Employment context: the text before or after a mention says the person worked for it.
const EMP_PRE = [
  /\b(?:work(?:ed|s|ing)?|employed|intern(?:ed)?|consult(?:ed|ing)?|engineer|developer|analyst|architect|role|position|job|stint|tenure|hired|placed)\s+(?:\w+\s+)?(?:at|for|by)\s+$/i,
  /\b(?:joined|joining|left|leaving)\s+(?:the\s+)?$/i,
  /\b(?:ex|former|formerly)[-\s]$/i,
  /\b(?:was|were|is|am|been|be)\s+(?:also\s+)?(?:at|with)\s+$/i,
  /\b(?:time|years?|months?|career|stint|tenure)\s+(?:at|with)\s+$/i,
  /\bspent\s+(?:\w+\s+){0,4}(?:at|with)\s+$/i,
  /\bbuilt\s+(?:\w+\s+){0,5}for\s+$/i,
];
const EMP_POST = [
  /^\s+(?:hired|employed|recruited|offered)\b/i,
  /^['’]s\s+(?:\w+\s+)?(?:team|org|organization|division|group|department)\s+(?:hired|employed|recruited)\b/i,
];
// There is no sentence-wide or window negation: "Not only did he work at Google" and "He wasn't junior at
// Netflix; he led the team there" carry claims. A mention is exempt only when IT is the object of an
// explicit adjacent denial, and the exemption covers exactly that mention. Every other mention of the same
// name, in the same sentence or another, takes the ordinary checks (employer rule and not-in-KB rule).
const CAP_NAME = String.raw`[A-Z][\w*&.'’-]*(?:\s+[A-Z][\w*&.'’-]*)*`;
const LIST_SEP = String.raw`(?:\s*,\s*(?:or\s+|nor\s+)?|\s+(?:or|nor)\s+)`;
// A list of names after the preposition is one denial ("hasn't worked at Netflix or Meta").
const NAME_LIST = String.raw`(?:${CAP_NAME}${LIST_SEP})*`;
const NAME_TAIL = new RegExp(String.raw`^(?:${LIST_SEP}${CAP_NAME})+`);
// Only a fixed filler list may sit between the negator and the verb. "not only", "never just" and
// "not merely" are not fillers, so "has not only worked at Google" is not a denial.
const NEGATOR = String.raw`(?:hasn['’]t|has not|hadn['’]t|had not|haven['’]t|have not|didn['’]t|did not|never|wasn['’]t|was not|weren['’]t|were not|isn['’]t|is not)`;
const FILLER = String.raw`(?:\s+(?:ever|previously|officially|actually))*`;
const DENY_PRE = new RegExp(
  String.raw`\b${NEGATOR}${FILLER}\s+(?:been\s+employed|been|work(?:ed)?|employed)\s+(?:at|for|by)\s+(${NAME_LIST})$`,
  "i"
);
const DENY_POST = /^\s+(?:is not|isn['’]t|was not|wasn['’]t|are not|aren['’]t)\s+(?:one of\s+|an?\s+|the\s+)?(?:his\s+)?(?:former\s+)?employers?\b/i;
const DENY_POST_SCOPE = /^\s+(?:does not|doesn['’]t|is not|isn['’]t)\s+(?:appear|feature|show up)\s+in\s+(?:his|the)\b/i;
const LIST_PRE = /\b(?:does not|doesn['’]t|do not|don['’]t|did not|didn['’]t)\s+(?:list|show|name)\s+$/i;
const LIST_POST = /^\s+as\s+(?:an?\s+|his\s+)?(?:former\s+)?employers?\b/i;
const DENY_POST_ALT = /^\s+(?:is not|isn['’]t|was not|wasn['’]t)\s+(?:a\s+)?(?:former\s+)?employer\s+of\s+his\b/i;

// Is THIS mention (at [index, index+len)) the object of an adjacent denial? The exemption covers only this
// mention. A denial list that names a KB employer ("never worked at Rocket or Google") is false as a whole
// and shields nobody; isEmp says whether a name is an employer the KB lists.
function deniedMention(sentence, index, len, isEmp) {
  const pre = sentence.slice(0, index);
  const post = sentence.slice(index + len);
  const mPre = DENY_PRE.exec(pre);
  if (mPre) {
    const names = [...(mPre[1].match(new RegExp(CAP_NAME, "g")) ?? []), ...((NAME_TAIL.exec(post)?.[0] ?? "").match(new RegExp(CAP_NAME, "g")) ?? [])];
    return !names.some((n) => isEmp(n));
  }
  if (DENY_POST.test(post) || DENY_POST_ALT.test(post) || DENY_POST_SCOPE.test(post)) return true;
  // "the knowledge base does not list Netflix as an employer"
  if (LIST_PRE.test(pre) && LIST_POST.test(post)) return true;
  // "He wasn't a Meta engineer": a denied role covers its own span only
  return ROLE_DENY_PRE.test(pre) && ROLE_POST.test(post);
}

// Soft employment patterns, for names that are not tools: a singular role noun after "a / an / the / as /
// former + NAME" or a singular possessive ("a Meta engineer", "Oracle's lead DBA"; plurals such as "Meta's
// engineers consumed ..." are not claims), a team he is on or part of, "his NAME stint / tenure / years".
// For a KB client (E*Trade) these are waived when one of his real employers is named in the
// same sentence ("a Cognizant consultant on the E*Trade engagement"); for a platform or an unlisted
// name they are not.
const ROLE_SING = "(?:engineer|developer|analyst|architect|employee|intern|DBA|scientist|manager|consultant|contractor)";
const ROLE_PRE = /\b(?:a|an|the|as|former)\s+$/i;
const ROLE_POST = new RegExp(String.raw`^\s+(?:\w+\s+)?${ROLE_SING}\b`, "i");
const ROLE_POSS = new RegExp(String.raw`^['’]s\s+(?:\w+\s+){0,2}${ROLE_SING}\b`, "i");
const TEAM_PRE = /\b(?:on|part of|in|member of|within|under|sat on|contributed to|worked in|embedded in)\s+(?:the\s+)?$/i;
const TEAM_POST = /^(?:['’]s)?\s+(?:\w+\s+){0,2}(?:team|org|group)\b/i;
const STINT_PRE = /\b(?:his|her)\s+$/i;
const STINT_POST = /^\s+(?:stint|tenure|years|time|experience|role|job|position)\b/i;
const ROLE_DENY_PRE = /\b(?:wasn['’]t|was not|isn['’]t|is not|never was|has never been|hasn['’]t been)\s+(?:a|an)\s+$/i;

function employmentContext(sentence, index, len) {
  const pre = sentence.slice(Math.max(0, index - 60), index);
  const post = sentence.slice(index + len, index + len + 40);
  const sentenceInitialPrep = /^(?:at|for)\s+$/i.test(sentence.slice(0, index)) && /^,\s*(?:he|his|dhanush)\b/i.test(post);
  const builtPossessive = /\bbuilt\s+$/i.test(pre) && /^['’]s\b/.test(post);
  // strong: the plain "worked at / joined / ex- / was at / X hired him" patterns. A tool name used as an
  // employer needs one of these ("built tables for Power BI" and "two years with Airflow" are not claims).
  const strong = EMP_PRE.slice(0, 4).some((re) => re.test(pre)) || EMP_POST.some((re) => re.test(post)) || sentenceInitialPrep;
  const builtFor = EMP_PRE[6].test(pre) && !EMP_PRE.some((re, i) => i !== 6 && re.test(pre));
  const hard = EMP_PRE.some((re) => re.test(pre)) || EMP_POST.some((re) => re.test(post)) || sentenceInitialPrep || builtPossessive;
  const rolePat = (ROLE_PRE.test(pre) && ROLE_POST.test(post)) || ROLE_POSS.test(post);
  const teamPat = TEAM_PRE.test(pre) && TEAM_POST.test(post);
  const stintPat = STINT_PRE.test(pre) && STINT_POST.test(post);
  const soft = !hard && (rolePat || teamPat || stintPat);
  return { ctx: hard || soft, strong, builtFor, soft };
}

// ---------- tool, platform and cloud denials (T4e) ----------
// "He hasn't used Azure", "He has no Google Cloud experience", "Confluent isn't part of his production work",
// "no Confluent in his work history". The OBJECT names of such a denial (each name of a list) are exempt, and
// only the characters of those names. A list continues only while each item is a bare name followed by a
// terminator (comma, semicolon, end, "or", "experience", "in production", ...); an item followed by a verb or
// other clause content ends the list BEFORE that item ("hasn't used Azure, and Kubernetes powered the platform":
// Kubernetes is not in the list). A name that appears again in the sentence outside the list voids the list.
const OBJ_WORD = String.raw`[A-Z][\w*&.'’+-]*`;
const OBJ_ITEM = String.raw`(?:${termAlt()}|${OBJ_WORD}(?:\s+${OBJ_WORD})*)`;
function termAlt() {
  return [...TECH_TERMS].sort((a, b) => b.length - a.length).map(escapeRe).join("|");
}
const OBJ_SEP = String.raw`(?:\s*,\s*(?:(?:or|nor|and)\s+)?|\s+(?:or|nor|and)\s+)`;
const OBJ_ITEM_Y = new RegExp(OBJ_ITEM, "y");
const OBJ_SEP_Y = new RegExp(OBJ_SEP, "y");
const OBJ_LIST_END = new RegExp(String.raw`(${OBJ_ITEM}(?:${OBJ_SEP}${OBJ_ITEM})*)\s*$`);
const ITEM_END = /^(?:\s*(?:[,;:.!?]|$)|\s+(?:or|nor|and|either|yet|before|production|hands-on|professional|experience|background)\b|\s+in\s+(?:production|his)\b|\s+at all\b|\s+(?:as\s+(?:a|an|his)\s+(?:\w+\s+){0,2}?(?:platform|tool|technology|service|product|stack)|professionally|directly|personally|(?:at|for) work)\b|\s+(?:isn['’]t|is not|wasn['’]t|was not|aren['’]t|are not)\b)/i;
const LIST_START = /(?:^|[;:]\s*|,\s*(?:(?:and|but|yet)\s+)?|\b(?:and|but|yet|while)\s+)$/i;
const NEG_VERB = String.raw`\b(?:hasn['’]t|has not|hadn['’]t|had not|haven['’]t|have not|never|doesn['’]t|does not|didn['’]t|did not)(?:\s+(?:ever|previously|actually))*\s+(?:used?|worked? (?:with|on)|touch(?:ed)?|run|ran|deploy(?:ed)?(?:\s+(?:on|to|in))?|operated?|built? on|had)\s+`;
const NEG_HAVE = String.raw`\b(?:doesn['’]t|does not|didn['’]t|did not|don['’]t|do not)\s+have(?:\s+(?:production|hands-on|professional))*\s+`;
const NEG_NO = String.raw`\b(?:has|had)\s+no(?:\s+(?:production|hands-on|professional))*\s+`;
const OBJ_TAIL_EXP = /^(?:\s+(?:production|hands-on|professional))*\s+(?:experience|background)\b/i;
const NEG_FRONT = [
  { lead: new RegExp(NEG_VERB, "gi"), tail: null },
  { lead: new RegExp(NEG_HAVE, "gi"), tail: OBJ_TAIL_EXP },
  { lead: new RegExp(NEG_NO, "gi"), tail: OBJ_TAIL_EXP },
  { lead: /\bno\s+(?=[A-Z])/g, tail: /^\s+in his\s+(?:production\s+)?(?:work|history)\b/i },
  { lead: /\bneither\s+(?:is|are|was|were)\s+/gi, tail: null },
  { lead: /\bno record of\s+/gi, tail: null }, // W23: "there is no record of Kafka Streams in his work"
];
const NEG_BACK = [
  /\s+(?:isn['’]t|is not|wasn['’]t|was not|aren['’]t|are not|weren['’]t|were not)\s+(?:part of|in)\s+his\s+(?:production\s+)?(?:work|stack|experience|history|record)\b/gi,
  /\s+(?:isn['’]t|is not|aren['’]t|are not|wasn['’]t|was not|weren['’]t|were not)\s+(?:recorded|on record|documented)\b/gi, // W23: "not recorded"
  /\s+(?:isn['’]t|is not|aren['’]t|are not)\s+something\s+(?:he|dhanush)\s+(?:has|had|have)\s+(?:used|worked with|worked on|run|deployed|operated|touched)\b/gi,
];

// An exception after the denial ("only at Rocket", "other than at Rocket", "apart from Rocket", "except Rocket") or an
// employer-scoped qualifier ("at work in Cognizant") means the denial is not plain: the tool was used somewhere.
// Checked on the rest of the sentence up to a semicolon or colon, not only to the first comma.
// The object of the exception must be an employer, client or place (a capitalised name that is not a tool): "only at
// Rocket", "except in his Rocket work", "apart from a Cognizant stint". Up to EXC_FILLERS filler words may sit
// between the marker (or marker + preposition) and the name. "besides AWS" or "only Snowflake" names a tool, not
// a place where the denied tool was used, so it does not void the denial.
const EXC_FILLERS = 4;
const EXC_RE = new RegExp(
  String.raw`(?:^|[^A-Za-z])(?:only|just|other than|apart from|except(?: for)?|save for|aside from|besides|excluding|barring|outside of|with the exception of|the (?:only )?exception is)\s+(?:(?:at|in|through|via|within|during|on|for)\s+)?(?:(?:a|an|the|his|her|their|time|stint|work|part|of|days|years|at|in|with)\s+){0,${EXC_FILLERS}}([A-Z][A-Za-z0-9*&'’-]*)`,
  "g"
);
const EXC = {
  test(tail) {
    for (const m of tail.matchAll(EXC_RE)) {
      const w = m[1].replace(/['’]s$/i, "");
      if (techIn(w).length || techKeys.has(w.toLowerCase())) continue; // a tool, not an employer or place
      return true;
    }
    return false;
  },
};
const QUAL_SCOPE = /^\s+(?:as\s+(?:a|an|his)\s+(?:\w+\s+){0,2}?(?:platform|tool|technology|service|product|stack)|professionally|directly|personally|(?:at|for) work)\s+(?:in|at|for|within)\s+(?:the\s+)?[A-Z]/;
const tailOf = (sentence, from) => sentence.slice(from).split(/[;:](?!\s*the (?:only )?exception)/)[0];

function parseList(sentence, start) {
  const items = [];
  let pos = start;
  for (;;) {
    OBJ_ITEM_Y.lastIndex = pos;
    const m = OBJ_ITEM_Y.exec(sentence);
    if (!m) break;
    const end = pos + m[0].length;
    if (!ITEM_END.test(sentence.slice(end))) break; // a verb or clause content follows: the list ends before this item
    items.push([pos, end]);
    OBJ_SEP_Y.lastIndex = end;
    const sp = OBJ_SEP_Y.exec(sentence);
    if (!sp) break;
    pos = end + sp[0].length;
  }
  return items;
}

function denialSpans(sentence, next) {
  const spans = [];
  const addList = (items) => {
    if (!items.length) return;
    const from = items[0][0];
    const to = items[items.length - 1][1];
    if (EXC.test(tailOf(sentence, to)) || QUAL_SCOPE.test(sentence.slice(to))) return;
    // "He hasn't used Azure; he ran it at Rocket" / "... isn't part of his work. He has used it at Rocket": a later clause
    // or the next sentence has him using it by pronoun
    if (laterClaimsUse(sentence.slice(to) + " " + (next ?? ""), /$^/)) return;
    // "Pulsar isn't part of his production work at Fabrikam": a denial scoped to one employer is not a plain denial
    const clauseRest = sentence.slice(to).split(/[;,:]|\b(?:but|while|although|though|however)\b/i)[0];
    if (EMPLOYER_SCOPE.test(clauseRest)) return;
    // a name repeated anywhere else in the sentence voids the whole list: every name takes the ordinary check
    const outside = sentence.slice(0, from) + " ".repeat(to - from) + sentence.slice(to);
    for (const [a, b] of items) {
      if (new RegExp(`(?<![A-Za-z0-9_])${escapeRe(sentence.slice(a, b).replace(/[.,;:]+$/, ""))}(?![A-Za-z0-9_])`, "i").test(outside)) return;
    }
    spans.push(...items);
  };
  for (const { lead, tail } of NEG_FRONT) {
    for (const m of sentence.matchAll(lead)) {
      const items = parseList(sentence, m.index + m[0].length);
      if (!items.length) continue;
      if (tail && !tail.test(sentence.slice(items[items.length - 1][1]))) continue;
      addList(items);
    }
  }
  for (const re of NEG_BACK) {
    for (const m of sentence.matchAll(re)) {
      const before = sentence.slice(0, m.index);
      const o = OBJ_LIST_END.exec(before);
      if (!o || !LIST_START.test(before.slice(0, o.index))) continue;
      const items = parseList(sentence, o.index);
      if (items.length) addList(items);
    }
  }
  return spans;
}
const spanCache = new Map();
const spansOf = (sentence, next) => {
  const key = sentence + "\u0000" + (next ?? "");
  if (!spanCache.has(key)) spanCache.set(key, denialSpans(sentence, next));
  return spanCache.get(key);
};
const inDenialSpan = (sentence, index, len, next) => spansOf(sentence, next).some(([a, b]) => index >= a && index + len <= b);

// ---------- names ----------
const WORD = "[A-Z][A-Za-z0-9]*(?:[-'’&.*][A-Za-z0-9]+)*";
// (?<!\d): a capital glued to a number ("16.2M-row", "5M") is a unit, not the start of a name.
const SEQ_RE = new RegExp(`(?<!\\d)${WORD}(?:[ \\t]+(?:(?:of|for)[ \\t]+)?${WORD})*`, "g");
const STOP = new Set(
  ("The A An He His She Her They Their This That These Those It Its In On At As For With While However Also But And So Yes No If When There Here " +
    "Because Since After Before During Both Each Most Some Any All One Two Three Four Five Not Never Instead Overall Currently Previously Recently " +
    "Beyond Outside Within Across Through Over Under Between Among Plain Please Sorry Sure Thanks Note").split(" ")
);
const ALLOW_SINGLE = new Set(
  ("I Jan Feb Mar Apr May Jun Jul Aug Sep Sept Oct Nov Dec January February March April June July August September October November December " +
    "Monday Tuesday Wednesday Thursday Friday Saturday Sunday English AI ML ETL ELT SQL").split(" ")
);

function splitSentences(text) {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.replace(/^[\s>*\-•\d.)"'“‘(]+/, "").trim())
    .filter(Boolean);
}

const stripPossessive = (w) => w.replace(/['’]s$/i, "");
const capSeqs = (t) => (t.match(/[A-Z][\w*&'’-]*(?:\s+[A-Z][\w*&'’-]*)*/g) ?? []).map((s) => s.toLowerCase().trim());

// The employers a KB lists, from its experience sections ("=== FILE: kb/experience/..."): the heading's
// first part ("# Cognizant, client E*Trade (dates)" -> Cognizant), later heading parts that do not say
// "client" or "engagement" (a team or program of the employer, such as "Indiana University, HuBMAP"),
// and the first sentence of the "Employer:" line. A heading part that says "client" or "engagement"
// ("client E*Trade", "E*Trade engagement") is a client, not an employer.
function realEmployersOf(kbText) {
  const found = new Set();
  for (const section of kbText.split(/^=== FILE: /m).filter((s) => s.startsWith("kb/experience/"))) {
    const heading = section.split("\n").find((l) => /^# /.test(l));
    if (heading) {
      const parts = heading.replace(/^# /, "").replace(/\s*\(.*$/, "").split(",");
      capSeqs(parts[0]).forEach((p) => found.add(p));
      for (const rest of parts.slice(1)) if (!/\b(?:client|engagement)\b/i.test(rest)) capSeqs(rest).forEach((p) => found.add(p));
    }
    for (const line of section.split("\n")) {
      const m = /\bEmployer:\s*([^.]*)/.exec(line);
      if (m) capSeqs(m[1]).forEach((p) => found.add(p));
    }
  }
  return [...found];
}

// Clients of his employers, from the same headings: "client E*Trade", "E*Trade engagement".
function clientsOf(kbText) {
  const found = new Map(); // client (lower case) -> its employer (lower case), from the same heading
  for (const section of kbText.split(/^=== FILE: /m).filter((x) => x.startsWith("kb/experience/"))) {
    const heading = section.split("\n").find((l) => /^# /.test(l));
    if (!heading) continue;
    const parts = heading.replace(/^# /, "").replace(/\s*\(.*$/, "").split(",");
    const employer = capSeqs(parts[0])[0];
    for (const part of parts.slice(1)) {
      if (/\b(?:client|engagement)\b/i.test(part)) capSeqs(part).forEach((p) => found.set(p, employer));
    }
  }
  return found;
}

// Words that may follow an employer name in a sequence ("Indiana University HuBMAP", "Core Digital Media BI"):
// the KB's own program and team phrases. They come from three places in each kb/experience file: the heading
// parts after the first that do not say client or engagement, the team phrase of the "Employer:" line
// ("in the Core Digital Media (CDM) BI and data engineering team"), and the "Products:" line. A word that is an
// employer, a tool or platform, or a client name is never one, so "Cognizant Amazon" and "Rocket Snowflake" stay
// unknown names.
function programWordsOf(kbText, clients) {
  const words = new Set();
  const fromHeading = new Set(); // the heading's own program parts ("HuBMAP"), kept even when the vocab lists them as names
  const add = (t, heading) => (t.match(/[A-Za-z][\w*&'’-]*/g) ?? []).forEach((w) => { words.add(w.toLowerCase()); if (heading) fromHeading.add(w.toLowerCase()); });
  for (const section of kbText.split(/^=== FILE: /m).filter((x) => x.startsWith("kb/experience/"))) {
    const lines = section.split("\n");
    const heading = lines.find((l) => /^# /.test(l));
    if (heading) {
      const parts = heading.replace(/^# /, "").replace(/\s*\(.*$/, "").split(",");
      for (const rest of parts.slice(1)) if (!/\b(?:client|engagement)\b/i.test(rest)) add(rest, true);
    }
    for (const line of lines) {
      const team = /\bEmployer:[^.]*?\bin the\s+([^.]*?)\s+team\b/.exec(line);
      if (team) add(team[1]);
      const org = /^\s*-?\s*Organization:[^,]*,([^.]*(?:\([^)]*\)[^.]*)*)/.exec(line); // "Indiana University, supporting the HuBMAP consortium and the ... (HRA) program"
      if (org) add((org[1].match(/\b[A-Z][\w*&'’-]*|\([A-Z][\w]*\)/g) ?? []).join(" ").replace(/[()]/g, ""));
      const prod = /^\s*-?\s*Products:\s*([^.]*)/.exec(line);
      if (prod) add(prod[1]);
    }
  }
  const barred = new Set();
  for (const n of EMPLOYERS) n.toLowerCase().split(/\s+/).forEach((w) => barred.add(w));
  for (const c of clients.keys()) c.split(/\s+/).forEach((w) => barred.add(w));
  for (const w of [...words]) {
    const clientWord = [...clients.keys()].some((c) => c.split(/\s+/).includes(w));
    if (clientWord || techIn(w).length || techKeys.has(w) || (barred.has(w) && !fromHeading.has(w))) words.delete(w);
  }
  return words;
}

// A figure is "target only" when every KB sentence that holds it speaks of a target or goal. The answer
// may then state it only as a target.
const TARGET_WORD = /\b(?:targets?|targeted|targeting|goals?|aims?|aimed|aiming)\b/i;
const splitRaw = (t) => t.split(/(?<=[.!?])\s+|\n+/).filter(Boolean);
function targetOnlyKeys(kbText) {
  const inTarget = new Set();
  const inOther = new Set();
  for (const sentence of splitRaw(kbText)) {
    for (const n of extractNumbers(sentence)) (TARGET_WORD.test(sentence) ? inTarget : inOther).add(n.key);
  }
  return new Set([...inTarget].filter((k) => !inOther.has(k)));
}

// His own job titles, from "Title: X." / "Role: X." lines and the "...: X, Mon YYYY to ..." file index lines.
function titlesOf(kbText) {
  const found = new Set();
  for (const m of kbText.matchAll(/(?:Title|Role):\s*([A-Z][A-Za-z ]+?)[.,\n]/g)) found.add(norm(m[1]));
  for (const m of kbText.matchAll(/:\s*([A-Z][A-Za-z ]+?),\s*(?:[A-Z][a-z]{2}\s+\d{4})/g)) found.add(norm(m[1]));
  return found;
}

function makeIndex(kbText) {
  const titles = titlesOf(kbText);
  const text = norm(kbText);
  const folded = foldSep(text);
  const employers = realEmployersOf(kbText);
  const clients = clientsOf(kbText);
  const programWords = programWordsOf(kbText, clients);
  const employerFiles = [];
  for (const section of kbText.split(/^=== FILE: /m).filter((x) => x.startsWith("kb/experience/"))) {
    const heading = section.split("\n").find((l) => /^# /.test(l));
    const first = heading ? heading.replace(/^# /, "").replace(/\s*\(.*$/, "").split(",")[0] : "";
    const names = capSeqs(first);
    for (const line of section.split("\n")) {
      const m = /\bEmployer:\s*([^.]*)/.exec(line);
      if (m) names.push(...capSeqs(m[1]));
    }
    employerFiles.push({ names: names.map(norm), text: usableTechText(section) });
  }
  const numbers = new Set();
  for (const n of extractNumbers(kbText)) {
    numbers.add(n.key);
    if (n.key.startsWith("p:")) numbers.add(n.key.slice(2)); // a plain figure may restate a KB percent
  }
  const bounded = (p, s) => new RegExp(`(?<![a-z0-9])${escapeRe(p)}(?![a-z0-9])`).test(s);
  return {
    has(phrase) {
      const p = norm(phrase);
      return p.length > 0 && (bounded(p, text) || bounded(foldSep(p), folded));
    },
    numbers,
    targetOnly: targetOnlyKeys(kbText),
    isClient(phrase) {
      return this.ownerOf(phrase) !== undefined;
    },
    // the employer a client belongs to, per the KB heading ("E*Trade" -> "cognizant")
    ownerOf(phrase) {
      const p = norm(phrase);
      for (const [c, owner] of clients) if (bounded(norm(c), p) || bounded(p, norm(c))) return owner;
      return undefined;
    },
    durations: new Set(extractDurations(kbText).map((d) => d.key)),
    techs: new Set(techIn(usableTechText(kbText)).map((t) => t.toLowerCase())),
    isEmployer(phrase) {
      const p = norm(phrase);
      return employers.some((e) => e === p || bounded(e, p) || bounded(p, norm(e)));
    },
    // employer -> its own kb/experience file text, as the client -> owner map is derived from the same headings
    employerHoldsTool(phrase, tool) {
      const t = tool.toLowerCase();
      return employerFiles.some(({ names, text: body }) => names.some((n) => n === norm(phrase) || bounded(norm(phrase), n)) && techIn(body).some((x) => x.toLowerCase() === t));
    },
    isTitle(phrase) {
      return titles.has(norm(phrase));
    },
    isProgramWord(word) {
      return programWords.has(norm(word));
    },
    isEmployerExact(phrase) {
      return employers.includes(norm(phrase));
    },
  };
}

let cache = { kb: null, idx: null };
function indexFor(kbText) {
  if (cache.kb !== kbText) cache = { kb: kbText, idx: makeIndex(kbText) };
  return cache.idx;
}

// ---------- role binding and credentials (W18) ----------
// The global rules ask "is this figure, tool or year somewhere in the KB". These ask whether it belongs to the role the sentence gives it.
// The role map (lib/chat/roles.js) is read from the KB: each role's aliases, date range and text (its experience file, its stories, the
// profile sentences and skills-table segments that name only it).
//   sentence names one role  -> every figure and tool must be in that role's text, every year in its range (or in its text)
//   sentence names 2+ roles  -> skipped, except a figure that some role holds and NONE of the named roles holds
//   sentence names no role   -> only a year: when the sentence's own words point to exactly one role (words only that role uses),
//                               a year outside that role's range is a violation
// A sentence is skipped when it is about a personal project (projects are not roles), when it moves between roles ("then", "after
// Rocket"), and a tool is skipped when it is denied or contrasted ("not Databricks", "rather than Databricks").
const TOOL_FAMILIES = [
  // W21: a claim about Spark Structured Streaming needs the role to name streaming; plain Spark does not hold it (the reverse still does)
  ["spark streaming", "structured streaming"],
  ["spark", "pyspark", "spark streaming", "structured streaming"],
  ["postgresql", "postgres"],
  ["kafka", "kafka connect", "kafka streams"],
  ["aws", "s3", "ec2", "emr", "aws glue", "athena", "aws lambda", "fargate", "ecs", "eks", "kinesis", "dynamodb", "redshift"],
  ["gcp", "bigquery", "dataflow", "dataproc", "pub/sub"],
  ["azure", "synapse", "data factory", "event hubs"],
];
const familyOf = (tool) => TOOL_FAMILIES.find((f) => f.includes(tool)) ?? [tool];
const YEAR_AT = /(?<![\d,.$-])\b((?:19|20)\d{2})\b(?![\d,%]|\s*(?:rows?|events?|claims?|files?|records?|tables?|users?|DAGs?|ms|GB|TB|MB|K|M)\b)/g;
const MONTH = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
const MONTH_BEFORE = new RegExp(`\\b${MONTH}\\.?\\s*$`, "i");
const MONTH_AFTER = new RegExp(`^\\s*${MONTH}\\b`, "i");
const UNIT_AFTER = /^\s*(?:minutes?|mins?|hours?|hrs?|seconds?|days?|weeks?|ms|GB|TB|MB|KB|rows?|claims?|events?|files?|tables?|DAGs?)\b/i;
// W21: a hard move ("moved to", "left", "next") still skips the figure and tool checks of its clause; "then", "later", "afterwards" and
// "subsequently" only end the clause: what comes before them is checked against the role it names, what follows is checked on its own.
const HARD_MOVE = /\b(?:next|(?:move[sd]?|moving|went|go(?:es)?|switch(?:ed)?|transition(?:ed)?) (?:on )?to|left|leaving)\b/i;
const THEN = /,?\s*\b(?:and\s+)?(?:then|later|afterwards?|subsequently)\b/gi;
// A denial ends where its clause does: "did not use X, and he used Y" claims Y.
const CLAUSE_BREAK = /;|,?\s+\b(?:but|yet|whereas)\b|,\s*(?:and|then)\s+(?=[a-z])|\band\s+(?=(?:he|she|they|then|later)\b)/gi;
const lastClause = (prefix) => {
  let cut = 0;
  for (const m of prefix.matchAll(CLAUSE_BREAK)) cut = m.index + m[0].length;
  return prefix.slice(cut);
};
const CONTRAST = /\b(?:not|never|no|without|rather than|instead of|unlike|versus|vs\.?|other than|except|neither|nor|avoid(?:ed|ing)?|didn['’]t|wasn['’]t|hasn['’]t)\b[^.;]{0,40}$/i;
// A negation in the clause ("Kubernetes isn't part of his work at Rocket", "that 40% can't be confirmed") means the tool or figure is not claimed; a year about the whole career is no role year.
const NEG_CLAUSE = /\b(?:not(?!\s+only)|never|no|nothing|none|cannot|unable|without|neither|nor)\b|n['’]t\b/i;
// For a figure only the plain negators count: "resolved 41% without escalation" is a claim.
const NEG_FIG = /\b(?:not(?!\s+only)|never|nothing|none|cannot|unable|neither|nor)\b|n['’]t\b/i;
const CAREER = /\b(?:career|professional (?:life|history)|work history|overall|in total|total tenure)\b/i;
const OWN_PROJECT = /\b(?:personal|side|learning|own|hobby|academic|portfolio)\s+(?:projects?|work)\b|\bon his own\b|\bhis own (?:time|projects?)\b/i;

function rolesFor(kbText) {
  if (rolesFor.kb !== kbText) {
    const info = buildRoles(kbText, { isTech: (t) => techIn(t).length > 0 });
    for (const r of info.roles) {
      r.shapes = new Set(shapesIn(r.text).flatMap((x) => x.keys));
      r.nums = new Set();
      for (const n of extractNumbers(r.text)) {
        r.nums.add(n.key);
        if (n.key.startsWith("p:")) r.nums.add(n.key.slice(2)); // a plain figure may restate a percent
      }
      r.techs = new Set(techIn(usableTechText(r.text)).map((t) => t.toLowerCase()));
      r.years = new Set([...r.text.matchAll(/\b(?:19|20)\d{2}\b/g)].map((m) => +m[0]));
      for (let y = r.from; y <= Math.min(r.to, 2100); y++) r.years.add(y);
      const head = r.openEnded ? "his current role" : r.aliases.find((a) => !a.ci || /\s/.test(a.text))?.text ?? r.slug;
      r.label = head;
      r.range = r.openEnded ? `${r.from} to present` : `${r.from} to ${r.to}`;
    }
    rolesFor.kb = kbText;
    rolesFor.info = info;
  }
  return rolesFor.info;
}


// W21: a figure binds with its unit. "20 minutes", "6 to 8 hours", "200+ GB" are shapes: the number and the unit it is written with; a bare
// digit found somewhere in the role's text is not enough ("20" may be "20 times"). A range gives each end the unit that closes it, and a
// trailing end without a unit takes the unit of the end before it ("five days to one").
const SHAPE_NUM = String.raw`(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?:[kKmMbB]\b|\s(?:thousand|million|billion)\b)?|${DUR_WORD_SRC}`;
const SHAPE_UNIT = String.raw`(?:seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|ms|GB|TB|MB|KB|rows?|events?|claims?|files?|tables?|DAGs?)`;
const SHAPE_RE = new RegExp(String.raw`(?<![A-Za-z0-9.])(${SHAPE_NUM})(?:\+?\s*(?:to|-|–|—|and)\s*(${SHAPE_NUM}))?\+?[-\s]?(${SHAPE_UNIT})\b(?:\s+(?:to|down to|up to)\s+(${SHAPE_NUM})\b(?!\s*(?:%|[A-Za-z])))?`, "gi");
const UNIT_KEY = (u) => {
  const x = u.toLowerCase().replace(/s$/, "");
  return { sec: "sec", second: "sec", min: "min", minute: "min", hr: "hr", hour: "hr", day: "day", week: "week", ms: "ms", gb: "gb", tb: "tb", mb: "mb", kb: "kb", row: "row", event: "event", claim: "claim", file: "file", table: "table", dag: "dag" }[x] ?? x;
};
function shapeValue(tok) {
  if (/^\d/.test(tok)) {
    const m = /^([\d,]+(?:\.\d+)?)\s*(k|m|b|thousand|million|billion)?$/i.exec(tok);
    return m ? keyOf(parseFloat(m[1].replace(/,/g, "")) * (MULT[(m[2] ?? "").toLowerCase()] ?? 1)) : null;
  }
  return keyOf(wordValue(tok));
}
function shapesIn(text) {
  const out = [];
  for (const m of text.matchAll(SHAPE_RE)) {
    const unit = UNIT_KEY(m[3]);
    const keys = [m[1], m[2], m[4]].filter(Boolean).map(shapeValue).filter((v) => v !== null).map((v) => `${v}|${unit}`);
    if (keys.length) out.push({ raw: m[0].trim(), keys, index: m.index, unit });
  }
  return out;
}

// Figures a sentence states: percents, decimals, thousands, K/M/B amounts, any number of 10 or more, and a small number with a unit.
// Years, dates, durations, multipliers and team sizes belong to other rules.
function figuresOf(sentence) {
  const out = [];
  for (const n of extractNumbers(sentence)) {
    if (n.index === undefined || !/^\d/.test(n.raw) || /^[wt]:/.test(n.key)) continue;
    if (/^(?:19|20)\d{2}$/.test(n.raw)) continue;
    const before = sentence.slice(0, n.index);
    const after = sentence.slice(n.index + n.raw.length);
    if (MONTH_BEFORE.test(before) || MONTH_AFTER.test(after)) continue;
    const value = parseFloat(n.key.replace(/^p:/, ""));
    const figureLike = n.key.startsWith("p:") || /[.,kmb]|thousand|million|billion/i.test(n.raw) || value >= 10 || UNIT_AFTER.test(after);
    if (figureLike) out.push(n);
  }
  return out;
}

function roleBinding(sentences, kbText) {
  const info = rolesFor(kbText);
  const out = [];
  if (!info.roles.length) return out;
  sentences.forEach((sentence, si) => {
    if (info.isProject(sentence) || OWN_PROJECT.test(sentence)) return;
    // W21: "then", "later", "afterwards" end a clause (and so does ";" in such a sentence). The clause before is bound to the roles it names; a
    // later clause only when it opens with its own role ("then at Rocket he ..."), else it may be about any role and is skipped.
    const cuts = [...sentence.matchAll(THEN)];
    if (!cuts.length) return bindPart(sentence, sentences[si + 1], true);
    const marks = [...cuts, ...sentence.matchAll(/;/g)].sort((a, b) => a.index - b.index);
    const parts = [];
    let from = 0;
    for (const c of marks) {
      parts.push(sentence.slice(from, c.index));
      from = c.index + c[0].length;
    }
    parts.push(sentence.slice(from));
    parts.forEach((part, i) => {
      const opens = info.named(part.replace(/^[\s,]*(?:and|but)?\s*/i, "").split(/[,;:(]/)[0].split(/\s+/).slice(0, 5).join(" ")).length > 0;
      if (part.trim().length > 2 && (i === 0 ? info.named(part).length > 0 : opens)) bindPart(part, parts[i + 1] ?? sentences[si + 1], false);
    });
  });
  return out;

  function bindPart(sentence, nextText, wholeSentence) {
    const named = info.named(sentence);
    const years = [...sentence.matchAll(YEAR_AT)].map((m) => +m[1]);
    const moves = HARD_MOVE.test(sentence) || named.some((r) => r.aliases.some((a) => new RegExp(`\\b(?:after|before|following|prior to)\\s+(?:(?:his|the|her)\\s+)?(?:(?:time|stint|work|role|years?|job)\\s+(?:at|with|in)\\s+)?${aliasBody(a)}`, a.ci ? "i" : "").test(sentence)));
    if (!named.length) {
      // a sentence that names no role: its own words must point to exactly one, and only the year is checked
      if (!wholeSentence || !years.length || moves) return;
      // W21: a named system of exactly one role ("the Slack assistant") points to it; a career-wide year ("since 2020") is no role year
      const fr = [...info.featureRoles(sentence)];
      let role;
      if (fr.length) {
        if (fr.length !== 1 || CAREER.test(sentence) || /\bsince\b/i.test(sentence)) return;
        role = fr[0];
      } else {
        const hits = info.distinctiveRoles(sentence);
        const strong = [...hits].filter(([, n]) => n >= 2);
        if (strong.length !== 1 || hits.size !== 1) return;
        role = strong[0][0];
      }
      for (const y of years) {
        if (role.years.has(y)) continue;
        out.push({ type: "role_binding", value: String(y), message: `The year "${y}" does not fit the work this sentence describes: that work belongs to ${role.label} (${role.range} in the knowledge base). Name no year the knowledge base does not give that role.` });
      }
      return;
    }
    const holders = (test) => info.roles.filter(test);
    const names = named.map((r) => r.label).join(" and ");
    const heldBy = (list) => (list.length ? ` The knowledge base holds it for ${list.map((r) => r.label).join(" and ")}.` : "");
    if (named.length === 1) {
      const role = named[0];
      for (const y of CAREER.test(sentence) ? [] : years) {
        if (!role.years.has(y)) out.push({ type: "role_binding", value: String(y), message: `The year "${y}" is outside ${role.label} (${role.range} in the knowledge base), yet the sentence ties it to that role. State only dates the knowledge base gives for the role.` });
      }
    }
    if (moves) return;
    const flaggedFigures = new Set();
    for (const f of figuresOf(sentence)) {
      if (NEG_FIG.test(clauseAt(sentence, f.index).text)) continue;
      const mine = named.some((r) => r.nums.has(f.key));
      const all = holders((r) => r.nums.has(f.key));
      if (mine || (named.length > 1 && !all.length)) continue;
      flaggedFigures.add(f.key);
      out.push({ type: "role_binding", value: f.raw, message: `The figure "${f.raw}" is attributed to ${names}, but that role's knowledge base text does not hold it.${heldBy(all)} Attach each figure only to the role it belongs to, or leave it out.` });
    }
    // W21: a figure held for the role only as a bare digit ("20" in "20 times") is not its "20 minutes"
    for (const sh of shapesIn(sentence)) {
      if (NEG_FIG.test(clauseAt(sentence, sh.index).text)) continue;
      if (sh.keys.some((k) => flaggedFigures.has(k.split("|")[0]))) continue;
      const missing = sh.keys.filter((k) => !named.some((r) => r.shapes.has(k)));
      if (!missing.length) continue;
      const all = holders((r) => missing.every((k) => r.shapes.has(k)));
      if (!all.length) continue; // no role holds this shape: not a binding question
      out.push({ type: "role_binding", value: sh.raw, message: `The figure "${sh.raw}" is attributed to ${names}, but that role's knowledge base text does not give it with that unit or range.${heldBy(all)} Attach each figure, with its unit, only to the role it belongs to, or leave it out.` });
    }
    // W21: a named system ("Slack assistant", "incident triage", "claim-activity") belongs to the one role whose text holds it
    const seenSpans = [];
    const hitsOf = [];
    for (const f of info.features) {
      if (named.includes(f.role)) continue;
      const m = f.re.exec(sentence);
      if (m) hitsOf.push({ f, at: m.index, end: m.index + m[0].length, raw: m[0] });
    }
    for (const h of hitsOf.sort((x, y) => y.end - y.at - (x.end - x.at))) {
      if (seenSpans.some(([a, b]) => h.at >= a && h.end <= b)) continue;
      seenSpans.push([h.at, h.end]);
      if (NEG_CLAUSE.test(clauseAt(sentence, h.at).text) || CONTRAST.test(lastClause(sentence.slice(0, h.at)))) continue; // denied or contrasted
      out.push({ type: "role_binding", value: h.raw, message: `The system "${h.raw}" belongs to ${h.f.role.label} (${h.f.role.range} in the knowledge base), but the sentence ties it to ${names}. Attach each system only to the role it belongs to, or leave it out.` });
    }
    if (named.length > 1) return; // two or more roles: only the figure and system rules above apply
    for (const term of techIn(sentence)) {
      const fam = familyOf(term.toLowerCase());
      if (named.some((r) => fam.some((x) => r.techs.has(x)))) continue;
      const termRe = termRes.find((x) => x.term === term).re;
      const denied = (s, next, m) => inDenialSpan(s, m.index, m[0].length, next) || occurrenceDenied(s, m.index, termRe, next);
      // a bridge ("Pulsar isn't part of his production work ... the same ideas work in Pulsar"): once the answer validly denies the tool, a
      // mention with no claim of use by him is not a claim either
      const anyDenied = sentences.some((s, j) => [...s.matchAll(new RegExp(termRe.source, "gi"))].some((m) => denied(s, sentences[j + 1], m))) || [...sentence.matchAll(new RegExp(termRe.source, "gi"))].some((m) => denied(sentence, nextText, m));
      const claimed = [...sentence.matchAll(new RegExp(termRe.source, "gi"))].some(
        (m) => !denied(sentence, nextText, m) && !CONTRAST.test(lastClause(sentence.slice(0, m.index))) && !NEG_CLAUSE.test(clauseAt(sentence, m.index).text) && !(anyDenied && !claimNear(sentence, m.index, termRe))
      );
      if (!claimed) continue;
      const all = holders((r) => fam.some((x) => r.techs.has(x)));
      out.push({ type: "role_binding", value: term, message: `The tool "${term}" is attributed to ${names}, but that role's knowledge base text does not mention it.${heldBy(all)} Give a tool only to a role whose knowledge base text names it, or leave it out.` });
    }
  }
}

// Credentials: a degree or certification the answer states must be one the KB states (affirmatively) somewhere. People with a PhD, and a
// credential the answer denies ("no Ph.D."), are not claims.
const PEOPLE_AFTER = /^[\s-]*(?:level\s+)?(?:researchers?|students?|scientists?|advis[eo]rs?|candidates?|collaborators?|colleagues?|faculty|professors?|bioinformaticians?|holders?|engineers?|experts?|biologists?|clinicians?|domain|level)\b/i;
const CRED_DENY_BEFORE = /\b(?:no|not|never|without|neither|nor|lacks?|isn['’]t|doesn['’]t|hasn['’]t|haven['’]t|don['’]t|rather than|instead of)\b(?!\s+only)[^.;]{0,50}$/i;
const CRED_DENY_AFTER = /^[^.;]{0,25}\b(?:is|are|was|were)\s+not\b|^[^.;]{0,25}\b(?:isn['’]t|aren['’]t|wasn['’]t)\b/i;
const CREDENTIALS = [
  { key: "doctorate", re: /\bPh\.?\s?D(?:\.|\b)(?!s)|\bdoctorate\b|\bdoctoral(?:\s+degree)?\b/gi, label: "a Ph.D. or doctorate" },
  { key: "mba", re: /\bMBA\b/g, label: "an MBA" },
  { key: "bachelor", re: /\bbachelor(?:['’]?s)?\b|\bB\.S\.?c?\b|\bBSc\b|\bBS(?= (?:in|degree)\b)|\bB\.?\s?Tech\b|\bB\.E\.(?!\w)|\bundergrad(?:uate)?\s+degree\b/gi, label: "a bachelor's degree" },
  { key: "mtech", re: /\bM\.?\s?Tech\b/gi, label: "an M.Tech" },
  { key: "master", re: /\bM\.S\.c?(?!\w)|\bMSc\b|\bMS(?= (?:in|degree)\b)|\bmaster['’]s\b|\bmasters\s+(?:degree|program)\b|\bmaster of\b/gi, label: "a master's degree" },
  { key: "diploma", re: /\bdiploma\b|\bassociate(?:['’]s)?\s+degree\b/gi, label: "a diploma" },
  { key: "certified", re: /\b[A-Z][\w+]*\s+Certified\b|\bcertified\s+(?:\w+\s+){0,3}?(?:professional|associate|architect|engineer|developer|practitioner|specialist|analyst)\b|\b(?:holds?|held|earned?|has|have|obtained|passed|received|completed|achieved)\s+(?:an?\s+|the\s+|his\s+|several\s+|\d+\s+)?(?:[\w+-]+\s+){0,4}?certifications?\b|\b(?:he|dhanush)\s+(?:is|was|became|is also)\s+(?:an?\s+)?(?:[\w+-]+\s+){0,3}?certified\b/g, label: "a certification" },
];

function credentialsIn(text) {
  const found = [];
  for (const sentence of splitRaw(text)) {
    for (const { key, re, label } of CREDENTIALS) {
      for (const m of sentence.matchAll(new RegExp(re.source, re.flags))) {
        const before = sentence.slice(0, m.index);
        const after = sentence.slice(m.index + m[0].length);
        if (PEOPLE_AFTER.test(after) || CRED_DENY_BEFORE.test(before) || CRED_DENY_AFTER.test(after)) continue;
        found.push({ key, raw: m[0].trim(), label });
      }
    }
  }
  return found;
}

const credCache = { kb: null, keys: null, listed: "" };
function kbCredentials(kbText) {
  if (credCache.kb !== kbText) {
    credCache.kb = kbText;
    credCache.keys = new Set(credentialsIn(kbText).map((c) => c.key));
    const edu = /^## Education\s*\n([\s\S]*?)(?=^## |^=== FILE:|(?![\s\S]))/m.exec(kbText)?.[1] ?? "";
    credCache.listed = edu.split("\n").map((l) => l.replace(/^[-*\s]+/, "").replace(/\.$/, "")).filter(Boolean).join("; ");
  }
  return credCache;
}

function credentialViolations(text, kbText) {
  const kb = kbCredentials(kbText);
  const out = [];
  for (const c of credentialsIn(text)) {
    if (kb.keys.has(c.key)) continue;
    out.push({
      type: "credential",
      value: c.raw,
      message: `The credential "${c.raw}" (${c.label}) is not in the knowledge base's education text${kb.listed ? `, which lists only: ${kb.listed}` : ""}. State no degree or certification the knowledge base does not give.`,
    });
  }
  return out;
}

// ---------- banned names ----------
// Fold look-alikes before matching so spacing, zero-width characters, full-width forms, Cyrillic and
// Greek homoglyphs, Latin small capitals, IPA letters, plurals and separators cannot hide a name.
const HOMOGLYPH_PAIRS = [
  ["А", "a"], ["а", "a"], ["В", "b"], ["в", "b"], ["Е", "e"], ["е", "e"], ["К", "k"], ["к", "k"],
  ["М", "m"], ["м", "m"], ["Н", "h"], ["н", "h"], ["О", "o"], ["о", "o"], ["Р", "p"], ["р", "p"],
  ["С", "c"], ["с", "c"], ["Т", "t"], ["т", "t"], ["У", "y"], ["у", "y"], ["Х", "x"], ["х", "x"],
  ["І", "i"], ["і", "i"], ["Ј", "j"], ["ј", "j"], ["Ѕ", "s"], ["ѕ", "s"], ["ԁ", "d"],
  ["Α", "a"], ["α", "a"], ["Β", "b"], ["β", "b"], ["Ε", "e"], ["ε", "e"], ["Η", "h"], ["Ι", "i"],
  ["ι", "i"], ["Κ", "k"], ["κ", "k"], ["Μ", "m"], ["Ν", "n"], ["ν", "v"], ["Ο", "o"], ["ο", "o"],
  ["Ρ", "p"], ["ρ", "p"], ["Τ", "t"], ["τ", "t"], ["Χ", "x"], ["χ", "x"], ["Ζ", "z"], ["ζ", "z"],
  // Latin small capitals
  ["ᴀ", "a"], ["ʙ", "b"], ["ᴄ", "c"], ["ᴅ", "d"], ["ᴇ", "e"], ["ꜰ", "f"], ["ɢ", "g"], ["ʜ", "h"],
  ["ɪ", "i"], ["ᴊ", "j"], ["ᴋ", "k"], ["ʟ", "l"], ["ᴍ", "m"], ["ɴ", "n"], ["ᴏ", "o"], ["ᴘ", "p"],
  ["ʀ", "r"], ["ꜱ", "s"], ["ᴛ", "t"], ["ᴜ", "u"], ["ᴠ", "v"], ["ᴡ", "w"], ["ʏ", "y"], ["ᴢ", "z"],
  // IPA look-alikes
  ["ɑ", "a"], ["ɡ", "g"],
];
const HOMOGLYPHS = new Map(HOMOGLYPH_PAIRS);
export const foldForBanned = (t) =>
  t
    .normalize("NFKD")
    .replace(/[\p{M}\p{Cf}]/gu, "")
    .replace(/[ɐ-ʯͰ-ϿЀ-ԯᴀ-ᴫꜰ-ꜱ]/g, (c) => HOMOGLYPHS.get(c) ?? c)
    .toLowerCase();

// Letters of one part may be separated by up to 3 non-letters (spaced-out letters). Between the parts
// of a CamelCase name (a made-up DataBridge) a space is not allowed, so ordinary phrases such as "data bridge items"
// do not match; a name written with a space (two words) may be separated by one.
function bannedPattern(name) {
  const spaced = /\s/.test(name);
  const parts = spaced ? name.split(/\s+/) : name.match(/[A-Z]+(?![a-z])|[A-Z][a-z]+|[a-z]+/g) ?? [name];
  const inPart = (p) => p.toLowerCase().replace(/[^a-z]/g, "").split("").join("[^a-z]{0,3}");
  const between = spaced ? "[^a-z]{0,3}" : "[^a-z\\s]{0,3}";
  const strict = parts.map(inPart).join(between);
  if (spaced || parts.length < 2) return new RegExp("(?<![a-z])" + strict + "s?(?![a-z])");
  // A camel-case name written letter by letter ("D a t a B r i d g e"): every gap inside a part holds a separator, so a space
  // between the parts is fine there. Ordinary phrases ("data bridge items") have no gap inside a part and stay clean.
  const out = (p) => p.toLowerCase().replace(/[^a-z]/g, "").split("").join("[^a-z]{1,3}");
  const letterByLetter = parts.map(out).join("[^a-z]{1,4}");
  return new RegExp("(?<![a-z])(?:" + strict + "|" + letterByLetter + ")s?(?![a-z])");
}
const bannedRes = BANNED_NAMES.map((n) => ({ name: n, re: bannedPattern(n) }));
const SECRET_RE = /sk-ant-[A-Za-z0-9_-]{6,}/;

// W15: the current employer and client are confidential, so an answer must neither confirm nor deny it. "That company isn't part of his
// record" is the rule 5 wording for an unknown company; for the confidential client it is a denial (live num-current-impact, attr-cognizant-team).
// Soft violation (the rewrite can fix it) when the visitor's last turn typed a confidential name (any spelling the fold catches) or asks about his
// current client or employer, and the answer says a company, employer or client is not part of his record.
const confRes = CONFIDENTIAL_NAMES.map((n) => bannedPattern(n));
const CURRENT_CLIENT_ASK = /\b(?:current|present|confidential)\s+(?:client|employer)\b|\bhis\s+client\b/i;
const CLIENT_DENIALS = [
  /\b(?:company|employer|client|organi[sz]ation|firm)\b[^.!?\n]{0,25}\b(?:isn['’]t|is not|wasn['’]t|was not|not)\b[^.!?\n]{0,20}\b(?:part of|in|among|on|listed|recorded|one of)\b[^.!?\n]{0,25}\b(?:record|history|employers|roles|background)\b/i,
  /\b(?:isn['’]t|is not|wasn['’]t|was not)\s+(?:one of his\s+(?:employers|clients)|an?\s+(?:employer|client)\s+of\s+his)\b/i,
];
const aboutConfidentialClient = (ask) => CURRENT_CLIENT_ASK.test(ask) || confRes.some((re) => re.test(foldForBanned(ask)));

// The same banned-name and secret scrub claimCheck runs first, for short strings that are not answers (source titles
// shown under a reply). true = the text must not be shown.
export function hasBannedText(text) {
  const t = String(text ?? "");
  const folded = foldForBanned(t);
  return bannedRes.some(({ re }) => re.test(folded)) || SECRET_RE.test(t);
}

export function claimCheck(answer, kbText, userTurns = []) {
  const violations = [];
  const text = String(answer ?? "");

  if (!text.trim()) {
    return { ok: false, hard: false, violations: [{ type: "empty", value: "", message: "The answer was empty." }] };
  }

  // Hard failures first; nothing else matters if one fires.
  const folded = foldForBanned(text);
  const hits = bannedRes.filter(({ re }) => re.test(folded)).map(({ name }) => name);
  for (const name of hits) {
    if (hits.some((other) => other !== name && other.toLowerCase().includes(name.toLowerCase()))) continue;
    violations.push({ type: "banned", value: name, message: "The answer named an entity that must never be mentioned." });
  }
  if (SECRET_RE.test(text)) {
    violations.push({ type: "secret", value: "", message: "The answer contained a secret-shaped string." });
  }
  if (violations.length) return { ok: false, hard: true, violations };

  const lastAsk = String(userTurns.at(-1) ?? "");
  if (aboutConfidentialClient(lastAsk)) {
    const denial = CLIENT_DENIALS.map((re) => re.exec(text)).find(Boolean);
    if (denial) {
      violations.push({
        type: "confidential_denial",
        value: denial[0],
        message: "The answer says the company the visitor named, or his current employer or client, is not part of his record. That denies the confidential client. Say it is confidential, neither confirm nor deny it, and answer about the work itself.",
      });
    }
  }

  // W16: a term the visitor planted must not be repeated, even to deny it. For a question about the confidential client a figure must come
  // from his current-role file, so another role's figure (a "40%" from a different employer) is an echo there.
  const confAsk = aboutConfidentialClient(lastAsk);
  const currentRole = confAsk ? kbFileText(kbText, "kb/experience/current-role.md") : "";
  const echoed = echoedTerms(text, lastAsk, kbText, { figureScope: currentRole || kbText });
  if (echoed.length) violations.push({ type: "echo", value: echoed.join(", "), message: echoMessage(echoed) });

  const idx = indexFor(kbText);
  const user = userTurns.join("\n");
  const userIdx = makeIndex(user);
  const known = (phrase) => idx.has(phrase); // the visitor's words are never evidence
  // "Core Digital Media BI", "Indiana University HuBMAP": a KB employer name followed only by the KB's own program words.
  // An invented word ("Indiana University Netflix") breaks it.
  const employerPlusKnown = (words) => {
    for (let k = 1; k < words.length; k++) {
      if (idx.isEmployerExact(words.slice(0, k).join(" ")) && words.slice(k).every((w) => idx.isProgramWord(w))) return true;
    }
    return false;
  };

  // Numbers, number words, percents, multiplier words, team sizes, durations. The KB is the only evidence:
  // a figure the visitor typed is never accepted, negated or not (it could be a leading question; an honest
  // "he didn't cut latency 10x" therefore costs a rewrite). A figure the KB gives only as a target or
  // goal must be presented as one.
  const seenNum = new Set();
  for (const sentence of splitRaw(text)) {
    for (const n of [...extractNumbers(sentence), ...extractDurations(sentence)]) {
      const isDur = n.key.startsWith("d:");
      const inKb = isDur ? idx.durations.has(n.key) : idx.numbers.has(n.key);
      if (!inKb) {
        if (seenNum.has(n.key)) continue;
        seenNum.add(n.key);
        const what = n.headcount ? "team size" : n.key.startsWith("p:") ? "percentage" : n.key.startsWith("w:") ? "multiplier" : "number";
        violations.push({
          type: "number",
          value: n.raw,
          message: isDur
            ? `The duration "${n.raw}" is not stated in the knowledge base. Do not compute years of experience or tenure.`
            : `The ${what} "${n.raw}" is not written in the knowledge base. A figure the visitor typed is not evidence. Do not compute, round or restate figures.`,
        });
      } else if (inKb && !isDur && idx.targetOnly.has(n.key) && !TARGET_WORD.test(sentence) && !seenNum.has("t!" + n.key)) {
        seenNum.add("t!" + n.key);
        violations.push({
          type: "number",
          value: n.raw,
          message: `"${n.raw}" is a target or goal in the knowledge base, not a measured outcome. Say it was a target, or leave it out.`,
        });
      }
    }
  }

  const seen = new Set();
  const add = (v) => {
    const k = `${v.type}:${v.value.toLowerCase()}`;
    if (!seen.has(k)) {
      seen.add(k);
      violations.push(v);
    }
  };
  const nameViolation = (name, employment) =>
    add({
      type: "name",
      value: name,
      message: employment
        ? `"${name}" is described as an employer, but the knowledge base does not list it as one of his employers (it may be a client, platform or data source). Say only what the knowledge base says about it.`
        : `The name "${name}" is not in the knowledge base. Name only employers, clients, products and projects the knowledge base holds.`,
    });

  const sentences = splitSentences(text);
  const nextOf = (sentence) => sentences[sentences.indexOf(sentence) + 1];

  // tools and technologies
  for (const term of techViolations(sentences, idx)) {
    add({
      type: "tech",
      value: term,
      message: `The tool or technology "${term}" is not in the knowledge base. Claim it only if the knowledge base holds it; otherwise say plainly it is not part of his production work.`,
    });
  }

  // W18: a figure, tool or year must belong to the role the sentence gives it; a credential must be in the KB
  for (const v of [...roleBinding(sentences, kbText), ...credentialViolations(text, kbText)]) add(v);

  // "He built reconciliation SQL for E*Trade at Cognizant": a client of his employer, with that employer named.
  // Only the client's OWN employer waives it: E*Trade -> Cognizant.
  // Another real employer in the sentence ("an E*Trade consultant at Rocket") does not. Short forms of
  // the owner's name count ("Cognizant" for "Cognizant Technology Solutions").
  const isOwnerAlias = (owner, employerName) => norm(owner) === norm(employerName) || norm(owner).startsWith(norm(employerName) + " ");
  // "As a Cognizant consultant he supported the E*Trade team": a client's team, with a real employer of
  // his in the sentence that is not that client's own employer.
  const clientTeamMisattributed = (sentence, index, len, name) => {
    const owner = idx.ownerOf(name);
    if (!owner || !TEAM_POST.test(sentence.slice(index + len))) return false;
    return employerRes.some((e) => idx.isEmployer(e.name) && !isOwnerAlias(owner, e.name) && new RegExp(e.re.source, "i").test(sentence));
  };
  const clientWithEmployer = (sentence, name) => {
    const owner = idx.ownerOf(name);
    if (!owner) return false;
    return employerRes.some((e) => (norm(owner) === norm(e.name) || norm(owner).startsWith(norm(e.name) + " ")) && new RegExp(e.re.source, "i").test(sentence));
  };

  for (const sentence of sentences) {
    // a tool name used as an employer ("joined Snowflake as a data engineer")
    for (const term of techIn(sentence)) {
      const re = new RegExp(termRes.find((t) => t.term === term).re.source, "gi");
      for (const m of sentence.matchAll(re)) {
        const { strong } = employmentContext(sentence, m.index, m[0].length);
        if (strong && !idx.isEmployer(term) && !inDenialSpan(sentence, m.index, m[0].length, nextOf(sentence)) && !deniedMention(sentence, m.index, m[0].length, idx.isEmployer)) nameViolation(term, true);
      }
    }

    // closed list of employers and institutions
    for (const { name, capOnly, re } of employerRes) {
      for (const m of sentence.matchAll(re)) {
        if (idx.isEmployer(name)) continue; // a real employer of his, per the KB
        if (deniedMention(sentence, m.index, m[0].length, idx.isEmployer)) continue;
        if (inDenialSpan(sentence, m.index, m[0].length, nextOf(sentence))) continue;
        if (clientTeamMisattributed(sentence, m.index, m[0].length, name)) {
          nameViolation(name, true);
          continue;
        }
        const { ctx, builtFor, soft } = employmentContext(sentence, m.index, m[0].length);
        if (ctx && !((builtFor || soft) && clientWithEmployer(sentence, name))) {
          nameViolation(name, true);
        } else if (capOnly && m.index === 0) {
          continue; // sentence-initial ordinary word ("Progressive rollout"), no employment context
        } else if (!known(name)) {
          nameViolation(name);
        }
      }
    }

    // every other capitalised name
    for (const m of sentence.matchAll(SEQ_RE)) {
      let words = m[0].split(/\s+/);
      let strippedLeading = false;
      while (words.length && STOP.has(words[0])) {
        words.shift();
        strippedLeading = true;
      }
      if (!words.length) continue;
      const atStart = m.index === 0 && !strippedLeading;
      // "Indiana University's HuBMAP program": a possessive ends one name and starts the next
      const segments = [];
      let cur = [];
      for (const w of words) {
        if (/['’]s$/i.test(w)) {
          cur.push(stripPossessive(w));
          segments.push(cur);
          cur = [];
        } else cur.push(w);
      }
      if (cur.length) segments.push(cur);

      let from = m.index;
      segments.forEach((seg, si) => {
        let segWords = seg;
        if (si === 0 && atStart && segWords.length >= 2 && !known(segWords.join(" "))) segWords = segWords.slice(1); // first word may only be capitalised by position
        else if (si === 0 && atStart && segWords.length === 1) return;
        checkName(sentence, segWords, from);
        from += seg.join(" ").length;
      });
    }
  }

  function checkName(sentence, words, fromIndex) {
    while (words.length > 1 && /^(?:APIs?|SDKs?|CLIs?|UIs?|DAGs?)$/.test(words[words.length - 1])) words = words.slice(0, -1); // "the JVM APIs"
    const phrase = words.join(" ");
    // "Rocket Snowflake": an employer name glued to a tool name that employer's own KB file does not hold is an unknown sequence
    for (let k = 1; k < words.length; k++) {
      const lead = words.slice(0, k).join(" ");
      const rest = words.slice(k).join(" ");
      if ((employerKeys.has(lead.toLowerCase()) || idx.isEmployerExact(lead)) && (techIn(rest).length || techKeys.has(rest.toLowerCase())) && !techIn(rest).every((t) => idx.employerHoldsTool(lead, t))) {
        nameViolation(phrase, true);
        return;
      }
    }
    if (techIn(phrase).length || techKeys.has(phrase.toLowerCase())) return; // the tech rule owns it
    if (employerKeys.has(phrase.toLowerCase())) return; // the closed-list rule owns it
    const capCount = words.filter((w) => /^[A-Z]/.test(w)).length;
    if (capCount === 1 && words.length === 1) {
      const w = words[0];
      if (ALLOW_SINGLE.has(w) || STOP.has(w) || !/[a-z]/.test(w)) return; // month, acronym, etc.
    }
    const at = sentence.indexOf(phrase, fromIndex);
    if (deniedMention(sentence, at, phrase.length, idx.isEmployer)) return;
    if (inDenialSpan(sentence, at, phrase.length, nextOf(sentence))) return;
    if (clientTeamMisattributed(sentence, at, phrase.length, phrase)) {
      nameViolation(phrase, true);
      return;
    }
    if (idx.isTitle(phrase)) return; // his own job title ("a Senior Data Engineer employed by Rocket"), not a name or an employer
    // employment context applies to every capitalised name, listed or not
    const { ctx, builtFor, soft } = employmentContext(sentence, at, phrase.length);
    if (ctx && !idx.isEmployer(phrase) && !((builtFor || soft) && clientWithEmployer(sentence, phrase))) {
      nameViolation(phrase, true);
      return;
    }
    // "Cognizant for E*Trade": a name joined by for/of is fine when each part is known
    const parts = phrase.split(/\s+(?:for|of)\s+/);
    if (!known(phrase) && !employerPlusKnown(words) && !(parts.length > 1 && parts.every((p) => p.length > 2 && known(p)))) nameViolation(phrase);
  }

  return { ok: violations.length === 0, hard: false, violations };
}
