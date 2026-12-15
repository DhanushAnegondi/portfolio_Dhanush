// W18: the role map the claim check binds facts to. Everything here is read from the loaded KB text, never copied from it:
//   kb/experience/<slug>.md   heading "# Name, Program (Mon YYYY to Mon YYYY | present)"  -> aliases and the date range
//   kb/experience/<slug>.md   "Employer:" / "Client:" lines                              -> more aliases
//   kb/stories/<slug>/*.md    the role's stories                                          -> its text
//   kb/profile.md             sentences that name exactly one role                        -> its text, and years it may carry
//   kb/skills.md              the "Where" cell of each skill row, per role segment        -> its text
//   kb/projects/*.md and kb/stories/projects/*.md                                         -> project names (never roles)
// kb/stories titles, kb/experience bullet labels -> the role's distinctive feature phrases (W21)
// A KB without kb/experience files yields no roles, and the binding rules stay off.

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const YEAR_RE = /\b(?:19|20)\d{2}\b/g;
const SUFFIX_WORDS = new Set(["companies", "company", "inc", "corp", "corporation", "technology", "technologies", "solutions", "financial", "group", "services"]);
// The open-ended role (the one whose range ends in "present") is also called these.
// A multi-word alias matches with a space or a hyphen between its words ("current-role"); the alias map is matched case-insensitively.
const CURRENT_PHRASES = [
  "current role", "present role", "latest role", "most recent role", "current job", "current position", "current employer", "current client", "current engagement",
  "latest position", "latest job", "latest client", "latest employer", "latest engagement", "newest role", "newest position", "newest job",
  "present-day role", "present position", "present job", "present employer", "present client", "present engagement", "current gig", "latest gig",
  "confidential client engagement", "confidential client role",
];
// W23 safety net: a cue word next to a role noun names the open-ended role even when the exact phrase is not listed ("his current consulting work",
// "his latest client work", "the present-day gig"). Adding the role only ever names MORE roles in a sentence, so it can skip a check, never add one.
const CUE_NOUN = "(?:roles?|positions?|jobs?|clients?|work|gigs?|engagements?|employers?|assignments?|stints?|tenure)";
const CUE_RE = new RegExp(String.raw`(?<![\w])(?:current|latest|newest|present(?:[\s-]day)?|most[\s-]recent)[\s-]+(?:[a-z]+[\s-]+)?${CUE_NOUN}(?![\w])|(?<![\w])${CUE_NOUN}[\s-]+(?:now|today)(?![\w])`, "i");

export function stripFrontMatter(body) {
  return body.replace(/^\s*---\n[\s\S]*?\n---\n?/, "");
}

function filesOf(kbText) {
  const files = new Map();
  const parts = kbText.split(/^=== FILE: (.+?) ===\s*$/m);
  for (let i = 1; i < parts.length; i += 2) files.set(parts[i].trim(), parts[i + 1] ?? "");
  return files;
}

function splitSentences(text) {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function shortForms(name) {
  const words = name.split(/\s+/).filter(Boolean);
  const out = new Set([name]);
  let w = words.slice();
  while (w.length > 1 && SUFFIX_WORDS.has(w[w.length - 1].toLowerCase())) {
    w = w.slice(0, -1);
    out.add(w.join(" "));
  }
  for (const n of [...out]) if (n.includes("*")) out.add(n.replace(/\*/g, ""));
  return [...out];
}

const initialsOf = (name) => {
  const words = name.split(/\s+/).filter((x) => /^[A-Z]/.test(x));
  if (words.length < 2 || words.length !== name.split(/\s+/).length || words.some((x) => SUFFIX_WORDS.has(x.toLowerCase()))) return null;
  return words.map((x) => x[0]).join("");
};

// Aliases of one experience file: [{ text, ci }]. A single token is matched with its case (Rocket, IU, HuBMAP); a phrase without.
function aliasesOf(slug, section, skillsAlias) {
  const names = new Set();
  const addName = (n) => {
    const t = n.replace(/^(?:part of|client|the)\s+/i, "").replace(/\s+engagement$/i, "").trim();
    if (!/^[A-Z][\w*&.'’-]*(?:\s+[A-Z][\w*&.'’-]*)*$/.test(t)) return;
    for (const f of shortForms(t)) names.add(f);
    const ini = initialsOf(t);
    if (ini) names.add(ini);
  };
  const heading = section.split("\n").find((l) => /^# /.test(l)) ?? "";
  const head = heading.replace(/^# /, "").replace(/\s*\([^)]*\)\s*$/, "");
  for (const part of head.split(",")) {
    const p = part.trim();
    if (/^confidential\b/i.test(p)) names.add("confidential client");
    else addName(p);
  }
  for (const line of section.split("\n")) {
    const emp = /\bEmployer:\s*([^.]*)/.exec(line);
    if (emp) {
      for (const seg of emp[1].split(",")) {
        const m = /^\s*(?:part of\s+)?([A-Z][^()]*?)\s*(?:\(([A-Z]{2,})\))?\s*$/.exec(seg);
        if (m && !/^(?:In|The)\b/.test(m[1])) {
          addName(m[1]);
          if (m[2]) names.add(m[2]);
        }
      }
    }
    const cl = /\bClient:\s*([^.]*)/.exec(line);
    if (cl) addName(cl[1].trim());
  }
  if (skillsAlias) names.add(skillsAlias);
  const out = [];
  const seen = new Set();
  const push = (text, ci) => {
    const k = (ci ? text.toLowerCase() : text) + (ci ? "i" : "");
    if (!text || seen.has(k)) return;
    seen.add(k);
    out.push({ text, ci });
  };
  for (const n of names) push(n, /\s/.test(n));
  push(slug.replace(/-/g, " "), true);
  return out;
}

// "Role files: current-role (Current), rocket-cdm (Rocket), indiana-university-hubmap (IU), ..." -> Map(alias -> slug)
function skillsRoleAliases(skillsBody) {
  const map = new Map();
  const line = skillsBody.split("\n").find((l) => /^Role files:/.test(l)) ?? "";
  for (const m of line.matchAll(/([a-z0-9][a-z0-9-]*)\s*\(([^)]+)\)/g)) map.set(m[2].trim(), m[1]);
  return map;
}

// Top-level comma and semicolon segments of a string (commas inside parentheses stay in their segment).
function topSegments(s) {
  const out = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if ((ch === "," || ch === ";") && depth === 0) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

// the source of an alias: its words may be joined by a space or a hyphen; "after" is a required trailing noun ("Senior Data Engineer role")
export const aliasBody = (a) => escapeRe(a.text).replace(/\s+/g, "[\\s-]+");
const aliasRe = (a) => new RegExp(`(?<![\\w])${aliasBody(a)}${a.after ? `[\\s-]+(?:${a.after})` : ""}(?![\\w])`, a.ci ? "i" : "");


// W21: distinctive feature phrases. A role's stories and bullet labels name its systems ("Slack assistant", "incident triage", "claim-activity
// stream"); a phrase that occurs in exactly one role's text, and in no project file, ties a sentence to that role even when it names none.
// Candidates: pieces of each story title, "- Label:" bullets of the experience file, and capitalised proper nouns that sit mid-sentence.
// A phrase is kept only when it holds a word that no other role's text uses, so generic wording ("data quality", "release gates") never binds.
const FRAG_SPLIT = /\s*(?:[:;,()]|\s(?:using|over|for|after|before|with|without|into|from|on|in|at|by|via|versus|vs\.?|that|and|or|to|than|while|when|where|through)\s)\s*/i;
const EDGE_STOP = new Set(["a", "an", "the", "of", "for", "in", "on", "at", "to", "with", "and", "or", "by", "as", "is", "are", "was", "that", "this", "its", "his", "one", "new", "first", "next", "same"]);
// Words that name the craft, not a system: a phrase made only of these never binds ("data quality", "release gates", "row count").
const GENERIC = new Set(
  ("data pipeline pipelines table tables platform layer layers job jobs run runs model models report reports reporting test tests testing gate gates check checks release releases quality source sources load loads loading event events file files batch stream streams streaming time week weekly daily day days hour hours minute minutes count counts row rows key keys schema build built tool tools system systems service services work flow rule rules incident incidents alert alerts query queries script scripts code review reviews design process step steps result results change changes issue issues team teams metric metrics cost costs value values join joins merge merges record records field fields type types version versions history control controls plan plans path paths window mark marks lag cycle store stored write writes read reads publish published support supports shared across between after before during from into over under with without about their other more less most some each every same new old first last next high low large small long short end start full partial early late open closed hard soft base level levels engine engines tier owner owners client clients partner partners order orders account accounts user users analyst analysts engineer engineers stakeholder stakeholders template templates dictionary management monitor monitoring ingestion ingest transformation transform extract export import move moves moved move moving migration migrate migrated cut cuts cutting hand off month end water late arriving llm assisted aware").split(" ")
);
const NOT_A_NAME = new Set("january february march april june july august september october november december monday tuesday wednesday thursday friday saturday sunday eastern central pacific".split(" "));
const normText = (t) =>
  " " +
  t
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .replace(/[-_/]+/g, " ")
    .replace(/[^a-z0-9+# ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim() +
  " ";

function frontMatterTitle(body) {
  return /^title:\s*(.+)$/m.exec(body)?.[1]?.trim() ?? "";
}

function candidatePhrases(role, files, aliasWords) {
  const out = new Set();
  // hyphenated compounds in the role's story titles: "incident-triage", "claim-activity", "late-arriving" (an author's own unit)
  for (const [f, b] of files) {
    if (!f.startsWith(`kb/stories/${role.slug}/`)) continue;
    const title = frontMatterTitle(b);
    for (const m of title.matchAll(/(?<![\w-])([A-Za-z]{3,}(?:-[A-Za-z]{3,})+)(?![\w-])/g)) out.add(normText(m[1]).trim());
  }
  // "- Label: text" bullets of the experience file name the role's deliverables ("Slack assistant")
  for (const l of (files.get(`kb/experience/${role.slug}.md`) ?? "").split("\n")) {
    const m = /^\s*[-*]\s+([A-Za-z][^:.]{2,40}):\s/.exec(l);
    const label = m && normText(m[1]).trim();
    if (label && label.includes(" ") && label.split(" ").length <= 4 && !label.split(" ").some((w) => EDGE_STOP.has(w) || w === "without")) out.add(label);
  }
  // capitalised proper nouns that sit in one of the role's story titles and appear mid-sentence at least three times in its own text (Strands, Uberon)
  const titleWords = new Set();
  for (const [f, b] of files) if (f.startsWith(`kb/stories/${role.slug}/`)) for (const m of frontMatterTitle(b).matchAll(/[A-Z][A-Za-z0-9]{4,}/g)) titleWords.add(m[0]);
  const seen = new Map();
  for (const m of role.own.matchAll(/(?<=[a-z,(] )([A-Z][A-Za-z0-9]{4,})\b/g)) seen.set(m[1], (seen.get(m[1]) ?? 0) + 1);
  const singles = [...seen].filter(([w, n]) => n >= 3 && titleWords.has(w) && !aliasWords.has(w.toLowerCase())).map(([w]) => w);
  return { phrases: [...out], singles };
}

export function buildRoles(kbText, { isTech = () => false } = {}) {
  const files = filesOf(String(kbText ?? ""));
  const skillsBody = files.get("kb/skills.md") ?? "";
  const skillAlias = skillsRoleAliases(skillsBody);
  const roles = [];
  for (const [file, body] of files) {
    const m = /^kb\/experience\/([^/]+)\.md$/.exec(file);
    if (!m) continue;
    const slug = m[1];
    const heading = body.split("\n").find((l) => /^# /.test(l));
    if (!heading) continue;
    const range = /\(([^()]*)\)\s*$/.exec(heading)?.[1] ?? "";
    const years = (range.match(YEAR_RE) ?? []).map(Number);
    if (!years.length) continue;
    const openEnded = /\b(?:present|current|now)\b/i.test(range);
    const aliasFromSkills = [...skillAlias].find(([a, s]) => s === slug && /^[A-Z]{2,}$/.test(a))?.[0];
    const aliases = aliasesOf(slug, body, aliasFromSkills);
    if (openEnded) {
      for (const p of CURRENT_PHRASES) aliases.push({ text: p, ci: true });
      // the title ("Senior Data Engineer role") names this role when no other role's own files carry the same title
      const title = /\bTitle:\s*([^.\n]+)/.exec(body)?.[1]?.trim();
      const others = [...files].filter(([f]) => /^kb\/(?:experience|stories)\//.test(f) && !f.startsWith(`kb/experience/${slug}.md`) && !f.startsWith(`kb/stories/${slug}/`)).map(([, b]) => b.toLowerCase());
      if (title && title.split(/\s+/).length >= 2 && !others.some((t) => t.includes(title.toLowerCase()))) aliases.push({ text: title, ci: true, after: "role|position|job" });
    }
    const stories = [...files].filter(([f]) => f.startsWith(`kb/stories/${slug}/`)).map(([, b]) => stripFrontMatter(b));
    roles.push({
      slug,
      aliases,
      res: aliases.map(aliasRe),
      from: Math.min(...years),
      to: openEnded ? Infinity : Math.max(...years),
      openEnded,
      own: [stripFrontMatter(body), ...stories].join("\n"), // the role's own files
      text: "",
    });
  }
  const namedByAlias = (sentence) => roles.filter((r) => r.res.some((re) => re.test(sentence)));
  const named = (sentence) => {
    const out = namedByAlias(sentence);
    if (CUE_RE.test(sentence)) for (const r of roles) if (r.openEnded && !out.includes(r)) out.push(r);
    return out;
  };
  // supplements: profile sentences and skills segments that tie a fact to exactly one role
  for (const r of roles) r.text = r.own;
  const profile = stripFrontMatter(files.get("kb/profile.md") ?? "");
  for (const s of splitSentences(profile)) {
    const n = namedByAlias(s);
    if (n.length === 1) n[0].text += "\n" + s;
  }
  for (const line of skillsBody.split("\n")) {
    if (!line.startsWith("|")) continue;
    const cells = line.split("|").slice(1, -1).map((c) => c.trim());
    if (cells.length < 3 || /^-+$/.test(cells[0]) || /^skill$/i.test(cells[0])) continue;
    const where = cells[2].split(/\.\s/)[0];
    for (const seg of topSegments(where)) {
      const lead = /^[^\s(]+/.exec(seg)?.[0];
      const slug = lead && skillAlias.get(lead);
      const r = slug && roles.find((x) => x.slug === slug);
      if (r) r.text += `\n${cells[0]}. ${seg}`;
    }
  }
  // project names: facts of a project are never bound to an employer
  const projects = new Set();
  for (const [file, body] of files) {
    const p = /^kb\/(?:projects|stories\/projects)\/([^/]+)\.md$/.exec(file);
    if (!p || p[1].startsWith("_")) continue;
    projects.add(p[1].replace(/[-_]+/g, " "));
    const h = stripFrontMatter(body).split("\n").find((l) => /^# /.test(l));
    if (h) {
      const name = h.replace(/^# /, "").split(/[:(]/)[0].trim();
      if (name.length > 3) projects.add(name);
    }
  }
  const projectRes = [...projects].map((n) => new RegExp(`(?<![\\w])${escapeRe(n)}(?![\\w])`, "i"));

  // words one role uses far more than the others: the "which role is this about" signal for a sentence that names none.
  // A word counts for a role when it occurs 3+ times across the roles and at least 70% of those are in that role's own files.
  const wordsOf = (t) => (t.toLowerCase().match(/[a-z][a-z0-9+#.-]{2,}[a-z0-9]/g) ?? []).map((w) => w.replace(/^[.-]+|[.-]+$/g, ""));
  const counts = new Map(); // word -> Map(role -> n)
  for (const r of roles) {
    for (const w of wordsOf(r.own)) {
      if (!counts.has(w)) counts.set(w, new Map());
      counts.get(w).set(r, (counts.get(w).get(r) ?? 0) + 1);
    }
  }
  const distinctive = new Map(); // word -> role
  for (const [w, per] of counts) {
    const total = [...per.values()].reduce((a, b) => a + b, 0);
    const [role, n] = [...per].sort((a, b) => b[1] - a[1])[0];
    if (w.length >= 4 && total >= 3 && n / total >= 0.7) distinctive.set(w, role);
  }

  // ---- W21 feature phrases
  const norms = new Map(roles.map((r) => [r, normText(r.text)]));
  const projectNorm = normText([...files].filter(([f]) => /^kb\/(?:projects|stories\/projects)\//.test(f)).map(([, b]) => stripFrontMatter(b)).join("\n"));
  const aliasWords = new Set(roles.flatMap((r) => r.aliases.flatMap((a) => normText(a.text).trim().split(" "))));
  const rawKb = [...files.values()].map(stripFrontMatter).join("\n");
  const features = []; // { role, phrase, re, single }
  const seenFeature = new Set();
  for (const r of roles) {
    const { phrases, singles } = candidatePhrases(r, files, aliasWords);
    const exclusive = (needle) => norms.get(r).includes(needle) && !roles.some((o) => o !== r && norms.get(o).includes(needle)) && !projectNorm.includes(needle);
    for (const p of phrases) {
      const words = p.split(" ");
      if (seenFeature.has(p) || isTech(p) || words.some((w) => /^\d/.test(w) || NOT_A_NAME.has(w))) continue;
      if (!words.some((w) => w.length >= 4 && !GENERIC.has(w))) continue; // made only of craft words
      if (!exclusive(` ${p} `)) continue;
      seenFeature.add(p);
      features.push({ role: r, phrase: p, single: false, re: new RegExp(`(?<![a-z0-9])${words.map(escapeRe).join("[\\s-]+")}s?(?![a-z0-9])`, "i") });
    }
    for (const w of singles) {
      const low = w.toLowerCase();
      if (seenFeature.has(low) || isTech(w) || NOT_A_NAME.has(low) || new RegExp(`(?<![A-Za-z0-9])${low}(?![A-Za-z0-9])`).test(rawKb)) continue; // also written in lower case: a common word
      if (!exclusive(` ${low} `)) continue;
      seenFeature.add(low);
      features.push({ role: r, phrase: w, single: true, re: new RegExp(`(?<![A-Za-z0-9])${escapeRe(w)}(?![A-Za-z0-9])`) });
    }
  }
  return {
    roles,
    features,
    named,
    isProject: (sentence) => projectRes.some((re) => re.test(sentence)),
    // the roles whose named systems (feature phrases) the sentence mentions
    featureRoles(sentence) {
      return new Set(features.filter((f) => f.re.test(sentence)).map((f) => f.role));
    },
    distinctiveRoles(sentence) {
      const hits = new Map();
      for (const w of new Set(wordsOf(sentence))) {
        const r = distinctive.get(w);
        if (r) hits.set(r, (hits.get(r) ?? 0) + 1);
      }
      return hits;
    },
  };
}
