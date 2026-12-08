// Build-time readers for content/ and kb/ (server components only). No gray-matter in
// package.json, so the small frontmatter subset these files use is parsed here: `key: value`
// and `key:` followed by `- item` lines.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const read = (rel) => readFileSync(join(root, rel), "utf8").replace(/\r\n/g, "\n");
const unquote = (s) => s.trim().replace(/^"(.*)"$/, "$1");

function frontmatter(text) {
  const end = text.indexOf("\n---", 4);
  const data = {};
  let key = null;
  for (const line of text.slice(4, end).split("\n")) {
    const kv = line.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (kv) {
      key = kv[1];
      data[key] = kv[2] === "" ? [] : unquote(kv[2]);
    } else if (key && Array.isArray(data[key]) && /^\s+-\s+\S/.test(line)) {
      data[key].push(unquote(line.replace(/^\s+-\s+/, "")));
    }
  }
  return data;
}

// "## Heading" sections of a markdown file: [{ title, lines }].
function sections(text, level = "##") {
  const out = [];
  for (const line of text.split("\n")) {
    if (line.startsWith(level + " ")) out.push({ title: line.slice(level.length + 1).trim(), lines: [] });
    else if (out.length) out.at(-1).lines.push(line);
  }
  return out;
}

const WORK = ["streaming-platform", "ride-lab", "pipeline-patterns-cdc", "weatherwise", "f1-prediction-pipeline"];

export function getProjects() {
  return WORK.map((slug) => {
    const fm = frontmatter(read(`content/work/${slug}.md`));
    return {
      slug,
      title: fm.title,
      kind: fm.kind,
      summary: fm.summary,
      repo: /^https?:\/\//.test(fm.repo || "") ? fm.repo : null,
      highlights: fm.highlights || [],
      stack: fm.stack || [],
    };
  });
}

// content/experience.md: "## Company", "Dates. Role, team.", then "- bullet" lines.
export function getExperience() {
  return sections(read("content/experience.md")).map((s) => {
    const meta = s.lines.find((l) => l.trim()) || "";
    const cut = meta.indexOf(". ");
    return {
      company: s.title,
      dates: meta.slice(0, cut),
      role: meta.slice(cut + 2).replace(/\.$/, ""),
      bullets: s.lines.filter((l) => l.startsWith("- ")).map((l) => l.slice(2)),
    };
  });
}

// content/education.md: "## Degree", then "School, years."
export function getEducation() {
  return sections(read("content/education.md")).map((s) => ({
    degree: s.title,
    detail: (s.lines.find((l) => l.trim()) || "").replace(/\.$/, ""),
  }));
}

// kb/skills.md: tables under these headings; keep rows labelled production.
const SKILL_GROUPS = [
  "Languages",
  "Processing and storage",
  "Orchestration, streaming and change capture",
  "Cloud and infrastructure",
  "BI and visualization",
];

export function getSkillGroups() {
  const bySection = new Map(sections(read("kb/skills.md")).map((s) => [s.title, s.lines]));
  return SKILL_GROUPS.map((title) => ({
    title,
    skills: (bySection.get(title) || [])
      .filter((l) => l.startsWith("|"))
      .map((l) => l.replace(/^\||\|$/g, "").split("|").map((c) => c.trim()))
      .filter((c) => c[1] === "production")
      // A production row whose own note narrows it ("connection support only, not dashboard
      // development") would overstate as a bare chip, so it stays off the list.
      .filter((c) => !/support only|not (?:dashboard|report|development|authoring)/i.test(c.join(" ")))
      .map((c) => c[0]),
  })).filter((g) => g.skills.length);
}

// kb/profile.md, "Identity and contact": "- Label: value." lines.
export function getProfileLinks() {
  const field = (label) => {
    const m = read("kb/profile.md").match(new RegExp(`^- ${label}: (.+?)\\.?$`, "m"));
    return m ? m[1] : null;
  };
  const url = (v) => (v ? (/^https?:\/\//.test(v) ? v : `https://${v}`) : null);
  return { linkedin: url(field("LinkedIn")), github: url(field("GitHub")) };
}

export function getHeroSummary() {
  const m = read("kb/profile.md").match(/^## Summary\n- (.+)$/m);
  return m ? m[1] : "";
}

// kb/profile.md "Identity and contact" fields and "Summary" bullets, for the hero terminal
// (whoami, about, contact). Plain strings, copied as written.
export function getProfile() {
  const text = read("kb/profile.md");
  const field = (label) => {
    const m = text.match(new RegExp(`^- ${label}: (.+?)\.?$`, "m"));
    return m ? m[1] : "";
  };
  const summary = sections(text).find((s) => s.title === "Summary")?.lines.filter((l) => l.startsWith("- ")).map((l) => l.slice(2)) || [];
  const links = getProfileLinks();
  return {
    name: field("Name"),
    title: field("Title"),
    location: field("Location"),
    email: field("Email"),
    github: links.github,
    linkedin: links.linkedin,
    about: summary[0] || "",
    seeking: (summary.find((l) => l.startsWith("What he is looking for: ")) || "").replace("What he is looking for: ", ""),
  };
}

// Everything the terminal prints, in one serialisable object so the client component imports
// no server code.
export function getTerminalData() {
  return {
    profile: getProfile(),
    roles: getExperience().map(({ company, dates, role }) => ({ company, dates, role })),
    projects: getProjects().map(({ slug, title, summary }) => ({ slug, title, summary })),
    skills: getSkillGroups(),
  };
}
