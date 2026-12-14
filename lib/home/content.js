// V10: content getters for the v3 home page. Pure ESM, no JSX, no Next imports; plain node:fs reads,
// so `node --test` can import it. Every value is read from kb/ or content/. A fact the files do not
// hold is null, never typed here. The old reader lib/content.js is left alone.
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const reader = (root) => (rel) => readFileSync(join(root, rel), "utf8").replace(/\r\n/g, "\n");
const unquote = (s) => s.trim().replace(/^"(.*)"$/, "$1");

// "## Heading" sections: [{ title, lines }].
function sections(text) {
  const out = [];
  for (const line of text.split("\n")) {
    if (line.startsWith("## ")) out.push({ title: line.slice(3).trim(), lines: [] });
    else if (out.length) out.at(-1).lines.push(line);
  }
  return out;
}

// Front matter subset used by content/work/*.md: `key: value`, `key:` + `  - item` lists, and
// `diagrams:` as a list of objects (`  - src: x` then `    dark: y`, `    alt: z`).
function frontmatter(text) {
  const end = text.indexOf("\n---", 4);
  const data = {};
  let key = null;
  for (const line of text.slice(4, end).split("\n")) {
    const kv = line.match(/^([A-Za-z_]+):\s*(.*)$/);
    const objItem = line.match(/^\s+-\s+([A-Za-z_]+):\s*(.*)$/);
    const objField = line.match(/^\s{3,}([A-Za-z_]+):\s*(.*)$/);
    const item = line.match(/^\s+-\s+(\S.*)$/);
    if (kv) {
      key = kv[1];
      data[key] = kv[2] === "" ? [] : kv[2] === "[]" ? [] : unquote(kv[2]);
    } else if (key && Array.isArray(data[key]) && objItem) {
      data[key].push({ [objItem[1]]: unquote(objItem[2]) });
    } else if (key && Array.isArray(data[key]) && objField && typeof data[key].at(-1) === "object") {
      data[key].at(-1)[objField[1]] = unquote(objField[2]);
    } else if (key && Array.isArray(data[key]) && item) {
      data[key].push(unquote(item[1]));
    }
  }
  return data;
}

const MONTHS = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Sept: 9, Oct: 10, Nov: 11, Dec: 12 };
const ym = (s) => {
  const m = s.match(/^([A-Za-z]+) (\d{4})$/);
  return m && MONTHS[m[1]] ? `${m[2]}-${String(MONTHS[m[1]]).padStart(2, "0")}` : null;
};

// 4 roles from content/experience.md and 2 degrees from content/education.md, newest start first.
// `current` is true for a role whose end is "present". Degrees record only years, so they sort by
// start year (month 00).
export function getTimeline({ root = DEFAULT_ROOT } = {}) {
  const read = reader(root);
  const roles = sections(read("content/experience.md")).map((s) => {
    const meta = (s.lines.find((l) => l.trim()) || "").trim();
    const cut = meta.indexOf(". ");
    const dates = meta.slice(0, cut);
    const [a, b] = dates.split(/\s+[–-]\s+/);
    return {
      type: "role",
      title: s.title,
      role: meta.slice(cut + 2).replace(/\.$/, ""),
      dates,
      start: ym(a || ""),
      end: b === "present" ? "present" : ym(b || ""),
      current: b === "present",
      bullets: s.lines.filter((l) => l.startsWith("- ")).map((l) => l.slice(2)),
      sortKey: ym(a || "") || "",
    };
  });
  const degrees = sections(read("content/education.md")).map((s) => {
    const detail = (s.lines.find((l) => l.trim()) || "").trim().replace(/\.$/, "");
    const m = detail.match(/^(.*), (\d{4})–(\d{4})$/);
    return {
      type: "degree",
      title: s.title,
      school: m ? m[1] : null,
      dates: m ? `${m[2]}–${m[3]}` : null,
      start: m ? m[2] : null,
      end: m ? m[3] : null,
      current: false,
      bullets: s.lines.filter((l) => l.startsWith("- ")).map((l) => l.slice(2)),
      sortKey: m ? `${m[2]}-00` : "",
    };
  });
  // Only one role may be current: the newest.
  const all = [...roles, ...degrees].sort((x, y) => (x.sortKey < y.sortKey ? 1 : x.sortKey > y.sortKey ? -1 : 0));
  let seen = false;
  for (const e of all) {
    if (e.type === "role" && e.current && !seen) seen = true;
    else e.current = false;
  }
  return all.map(({ sortKey, ...e }) => e);
}

// The card-size cover derivative of a diagram, beside it (written by scripts/make-covers.mjs, V27-D).
export const coverPath = (src, dark = false) => src.replace(/[^/]+$/, `cover${dark ? "-dark" : ""}.webp`);

// D53 set, in the order of kb/projects/_featured.md (owner 2026-12-14: the AI card experience-copilot leads).
const PROJECT_SLUGS = ["experience-copilot", "streaming-platform", "ride-lab", "pipeline-patterns-cdc", "weatherwise", "f1-prediction-pipeline", "minilake"];

// `metric` is null on purpose: the work files hold their one number in an Evidence table cell that also
// carries dates and counts, and no file states a rounded card figure (D49). A card number is a later,
// sourced decision, not something this getter extracts or rounds.
export function getProjects({ root = DEFAULT_ROOT } = {}) {
  const read = reader(root);
  const has = (rel) => existsSync(join(root, rel));
  return PROJECT_SLUGS.map((slug) => {
    const fm = frontmatter(read(`content/work/${slug}.md`));
    const images = (Array.isArray(fm.diagrams) ? fm.diagrams : [])
      .filter((d) => d.src && has(join("public", d.src)))
      .map((d) => ({ src: d.src, dark: d.dark && has(join("public", d.dark)) ? d.dark : null, alt: d.alt || null }));
    const first = images[0];
    const cover = first && has(join("public", coverPath(first.src))) ? coverPath(first.src) : null;
    const coverDark = first?.dark && has(join("public", coverPath(first.src, true))) ? coverPath(first.src, true) : null;
    const treeRel = `content/trees/${slug}.json`;
    return {
      slug,
      title: fm.title || null,
      kind: fm.kind || null,
      summary: fm.summary || null,
      repo: /^https?:\/\//.test(fm.repo || "") ? fm.repo : null,
      highlights: fm.highlights || [],
      stack: fm.stack || [],
      image: images[0]?.src ?? null,
      cover,
      coverDark,
      images,
      tree: has(treeRel) ? JSON.parse(read(treeRel)) : null,
      metric: null,
    };
  });
}

// The Stack list (owner 2026-12-10: tools only, AWS as one tile), read from content/stack.json. Every
// `skill` there is the exact name of a kb/skills.md row (else this throws, so content cannot drift); a tile is
// { name: label || skill, skill, where (the row's Where cell), group (the row's section) }. `{ aws: true }`
// places the AWS tile: { aws: true, name, logo, logoDark, services: [{ name, icon, where, label }] } with
// label "work" (production row) or "project" (learning row) from the service's own kb row. `{ gcp: true }`
// places the GCP tile, same shape with gcp: true (one logo; a service may add iconDark for the dark theme).
export function getStack({ root = DEFAULT_ROOT } = {}) {
  const read = reader(root);
  const rows = new Map();
  for (const s of sections(read("kb/skills.md"))) {
    for (const line of s.lines) {
      const m = line.match(/^\|\s*(.+?)\s*\|\s*(production|learning)\s*\|\s*(.*?)\s*\|\s*$/);
      if (m) rows.set(m[1], { label: m[2] === "production" ? "work" : "project", group: s.title, where: m[3] });
    }
  }
  const row = (skill) => {
    const r = rows.get(skill);
    if (!r) throw new Error(`content/stack.json: "${skill}" is not a row of kb/skills.md`);
    return r;
  };
  const stack = JSON.parse(read("content/stack.json"));
  const aws = () => ({
    aws: true,
    name: stack.aws.label,
    logo: stack.aws.logo,
    logoDark: stack.aws.logoDark,
    services: stack.aws.services.map((x) => {
      const r = row(x.skill);
      return { name: x.name, icon: x.icon, where: r.where, label: r.label };
    }),
  });
  const gcp = () => ({
    gcp: true,
    name: stack.gcp.label,
    logo: stack.gcp.logo,
    services: stack.gcp.services.map((x) => {
      const r = row(x.skill);
      return { name: x.name, icon: x.icon, iconDark: x.iconDark || null, where: r.where, label: r.label };
    }),
  });
  const tile = (item) => {
    if (item.aws) return aws();
    if (item.gcp) return gcp();
    const r = row(item.skill);
    return { name: item.label || item.skill, skill: item.skill, where: r.where, group: r.group };
  };
  return { work: stack.work.map(tile), project: stack.project.map(tile) };
}

// "Identity and contact" lines of kb/profile.md: "- Label: value."
const profileField = (text, label) => {
  const m = text.match(new RegExp(`^- ${label}: (.+?)\\.?$`, "m"));
  return m ? m[1] : null;
};

export function getProfileLinks({ root = DEFAULT_ROOT } = {}) {
  const kb = reader(root)("kb/profile.md");
  const email = profileField(kb, "Email");
  const linkedin = profileField(kb, "LinkedIn");
  const github = profileField(kb, "GitHub");
  const web = (v) => (v ? (/^https?:\/\//.test(v) ? v : `https://${v}`) : null);
  return [
    { id: "email", label: "Email", href: email ? `mailto:${email}` : null, text: email },
    { id: "linkedin", label: "LinkedIn", href: web(linkedin), text: linkedin },
    { id: "github", label: "GitHub", href: web(github), text: github },
  ];
}

export function getHero({ root = DEFAULT_ROOT } = {}) {
  const read = reader(root);
  const kb = read("kb/profile.md");
  const intro = read("content/home.md").match(/^## Hero sentence\n(.+)$/m);
  return { name: profileField(kb, "Name"), title: profileField(kb, "Title"), location: profileField(kb, "Location"), intro: intro ? intro[1].trim() : null };
}
