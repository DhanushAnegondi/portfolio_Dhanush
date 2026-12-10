// V10: home content getters. Expected values are read from kb/ and content/ by this test itself
// (independent regexes, not the getter's parser) or derived by hand and written as literals.
// Banned names are decoded from lib/chat/banned.js and never written here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, mkdtempSync, mkdirSync, copyFileSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { BANNED_TOKENS, BANNED_NAMES, KB_BANNED_NAMES, RETIRED_NAMES, fillBanned } from "../../lib/chat/banned.js";
import { nameVariants } from "../../lib/trees/names.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel) => readFileSync(join(ROOT, rel), "utf8").replace(/\r\n/g, "\n");
// A late import per test, so a missing module fails each test on its own.
const home = () => import("../../lib/home/content.js");

const SLUGS = ["streaming-platform", "ride-lab", "pipeline-patterns-cdc", "weatherwise", "f1-prediction-pipeline", "minilake"];

// ---------- timeline ----------

test("getTimeline: 4 roles and 2 degrees, 6 entries", async () => {
  const t = (await home()).getTimeline();
  assert.equal(t.length, 6);
  assert.equal(t.filter((e) => e.type === "role").length, 4);
  assert.equal(t.filter((e) => e.type === "degree").length, 2);
});

test("getTimeline: newest first by start date (hand-derived order)", async () => {
  const t = (await home()).getTimeline();
  // Starts: Sep 2025, Sep 2024, Jan 2023, 2022, Oct 2020, 2017.
  const heads = ["Talanton Technologies", "Rocket Companies", "Indiana University, HuBMAP", "M.S. Data Science", "Cognizant", "B.E. Electronics and Communication"];
  assert.equal(t.length, heads.length);
  heads.forEach((h, i) => assert.ok(t[i].title.startsWith(h), `entry ${i} should start with "${h}", got "${t[i].title}"`));
  assert.deepEqual(t.map((e) => e.type), ["role", "role", "role", "degree", "role", "degree"]);
});

test("getTimeline: role dates and titles match kb/profile.md employment lines", async () => {
  const t = (await home()).getTimeline().filter((e) => e.type === "role");
  const lines = read("kb/profile.md").match(/^- [^\n]+: [^\n]+, (?:Sept?|Jan|Oct) \d{4} to [^\n]+?\. File:/gm);
  assert.equal(lines.length, 4, "kb/profile.md lists four roles");
  const norm = (s) => s.replace(/\s*(?:–|to)\s*/g, "|").replace(/\.$/, "");
  lines.forEach((line, i) => {
    const m = line.match(/^- (.+?): (.+?), ((?:Sept?|Jan|Oct) \d{4} to (?:present|\w+ \d{4}))/);
    assert.ok(m, line);
    assert.equal(norm(t[i].dates), norm(m[3]), `dates of role ${i}`);
  });
  assert.equal(t[0].role.startsWith("Senior Data Engineer"), true);
  assert.match(read("kb/profile.md"), /Title: Senior Data Engineer/);
});

test("getTimeline: degrees match kb/profile.md education lines", async () => {
  const d = (await home()).getTimeline().filter((e) => e.type === "degree");
  const kb = read("kb/profile.md");
  assert.match(kb, /^- M\.S\. Data Science, Indiana University Bloomington, 2022 to 2024\.$/m);
  assert.match(kb, /^- B\.E\. Electronics and Communication, JNTU Hyderabad, 2017 to 2021\.$/m);
  assert.equal(d[0].title, "M.S. Data Science");
  assert.equal(d[0].school, "Indiana University Bloomington");
  assert.equal(d[0].dates, "2022–2024");
  assert.equal(d[1].title, "B.E. Electronics and Communication");
  assert.equal(d[1].school, "JNTU Hyderabad");
  assert.equal(d[1].dates, "2017–2021");
});

test("getTimeline: current flag only on the first role (Talanton, Liberty Mutual, since Sep 2025)", async () => {
  const t = (await home()).getTimeline();
  assert.deepEqual(t.map((e) => e.current), [true, false, false, false, false, false]);
  assert.equal(t.filter((e) => e.current).length, 1);
  assert.equal(t[0].type, "role");
  assert.match(t[0].title, /Talanton Technologies/);
  assert.match(t[0].title, /Liberty Mutual engagement/);
  assert.match(t[0].dates, /^Sept 2025\s+\S\s+present$/);
  assert.match(read("kb/profile.md"), /Talanton Technologies, Liberty Mutual engagement: Senior Data Engineer, Sept 2025 to present/);
  assert.equal(t[0].start, "2025-09");
  assert.equal(t[0].end, "present");
});

test("getTimeline: bullets for each role come from content/experience.md", async () => {
  const t = (await home()).getTimeline().filter((e) => e.type === "role");
  const counts = read("content/experience.md").split(/^## /m).slice(1).map((s) => s.split("\n").filter((l) => l.startsWith("- ")).length);
  assert.deepEqual(t.map((e) => e.bullets.length), counts);
  assert.deepEqual(counts, [3, 3, 3, 2]);
});

// ---------- projects ----------

test("getProjects: the six D53 projects in kb/projects/_featured.md order", async () => {
  const p = (await home()).getProjects();
  assert.deepEqual(p.map((x) => x.slug), SLUGS);
  assert.equal((read("kb/projects/_featured.md").match(/^\d+\. /gm) || []).length, 6);
  for (const s of SLUGS) {
    assert.ok(existsSync(join(ROOT, "kb", "projects", `${s}.md`)), `kb/projects/${s}.md`);
    assert.ok(existsSync(join(ROOT, "content", "work", `${s}.md`)), `content/work/${s}.md`);
  }
});

test("getProjects: image path or null follows the work file's diagrams, and the file exists", async () => {
  const p = Object.fromEntries((await home()).getProjects().map((x) => [x.slug, x]));
  // Hand-derived: f1 and minilake have `diagrams: []`.
  assert.equal(p["f1-prediction-pipeline"].image, null);
  assert.equal(p["minilake"].image, null);
  assert.equal(p["streaming-platform"].image, "/work/streaming-platform/platform.png");
  assert.equal(p["ride-lab"].image, "/work/ride-lab/architecture.png");
  assert.equal(p["pipeline-patterns-cdc"].image, "/work/pipeline-patterns-cdc/architecture.png");
  assert.equal(p["weatherwise"].image, "/work/weatherwise/architecture.png");
  for (const x of Object.values(p)) {
    const fm = read(`content/work/${x.slug}.md`).split("\n---")[0];
    assert.equal(/^diagrams: \[\]$/m.test(fm), x.image === null, x.slug);
    if (x.image) assert.ok(existsSync(join(ROOT, "public", x.image)), `public${x.image}`);
  }
  assert.equal(p["ride-lab"].images.length, 2);
  assert.equal(p["weatherwise"].images.length, 2);
});

test("getProjects: tree equals content/trees/<slug>.json, six of six", async () => {
  const p = (await home()).getProjects();
  for (const x of p) {
    const json = JSON.parse(read(`content/trees/${x.slug}.json`));
    assert.deepEqual(x.tree, json, x.slug);
    assert.equal(x.tree.slug, x.slug);
  }
  assert.equal(p.filter((x) => x.tree).length, 6);
});

test("getProjects: labelled as personal or learning, repo link only where public", async () => {
  const p = Object.fromEntries((await home()).getProjects().map((x) => [x.slug, x]));
  for (const x of Object.values(p)) assert.match(x.kind, /^Personal (learning|portfolio) project$/, x.slug);
  const featured = read("kb/projects/_featured.md");
  assert.equal(p["f1-prediction-pipeline"].repo, "https://github.com/DhanushAnegondi/F1_Prediction_pipeline");
  assert.ok(featured.includes(p["f1-prediction-pipeline"].repo));
  assert.ok(featured.includes(p["weatherwise"].repo));
  for (const s of ["streaming-platform", "ride-lab", "pipeline-patterns-cdc", "minilake"]) {
    assert.equal(p[s].repo, null, s);
    assert.equal(p[s].tree.private, true, s);
  }
});

test("getProjects: title, summary, stack and highlights are the work file's own text", async () => {
  const p = (await home()).getProjects();
  for (const x of p) {
    const fm = read(`content/work/${x.slug}.md`).split("\n---")[0];
    assert.equal(x.title, fm.match(/^title: (.+)$/m)[1], x.slug);
    assert.equal(x.summary, fm.match(/^summary: (.+)$/m)[1], x.slug);
    assert.ok(x.highlights.length >= 2 && x.highlights.length <= 3, `${x.slug} highlights ${x.highlights.length}`);
    assert.equal(x.stack.length, (fm.match(/^stack:\n((?:  - .+\n?)+)/m)[1].match(/^  - /gm) || []).length, x.slug);
  }
});

test("getProjects: at most one number per project (D49), years and version-free", async () => {
  // Standalone numbers only: digits inside tool names (SCD2, S3) are not figures, and years are not metrics.
  const num = (s) => (s.replace(/\b(19|20)\d{2}\b/g, "").match(/(?<![A-Za-z0-9])\d[\d,.]*(?![A-Za-z])/g) || []).length;
  for (const x of (await home()).getProjects()) {
    const text = [x.title, x.kind, x.summary, ...x.highlights, x.metric ?? ""].join(" ");
    assert.ok(num(text) <= 1, `${x.slug}: ${num(text)} numbers`);
    assert.ok(x.metric === null || num(x.metric) === 1, `${x.slug} metric`);
  }
});

test("getProjects: a missing tree or image is null, not a guess", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "v10-"));
  try {
    mkdirSync(join(tmp, "content", "work"), { recursive: true });
    for (const s of SLUGS) copyFileSync(join(ROOT, "content", "work", `${s}.md`), join(tmp, "content", "work", `${s}.md`));
    const p = (await home()).getProjects({ root: tmp });
    assert.equal(p.length, 6);
    for (const x of p) {
      assert.equal(x.tree, null, x.slug);
      assert.equal(x.image, null, x.slug);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------- stack ----------

test("getStack: 48 skills, 30 work and 18 project, counts derived from kb/skills.md", async () => {
  const s = (await home()).getStack();
  const rows = read("kb/skills.md").split("\n").filter((l) => /^\| .+ \| (production|learning) \| /.test(l));
  assert.equal(rows.length, 48);
  assert.equal(s.length, 48);
  assert.equal(s.filter((x) => x.label === "work").length, rows.filter((l) => l.includes("| production |")).length);
  assert.equal(s.filter((x) => x.label === "project").length, rows.filter((l) => l.includes("| learning |")).length);
  assert.equal(s.filter((x) => x.label === "work").length, 30);
  assert.equal(s.filter((x) => x.label === "project").length, 18);
  assert.deepEqual([...new Set(s.map((x) => x.label))].sort(), ["project", "work"]);
});

test("getStack: rows in kb order, with group and where-used text", async () => {
  const s = (await home()).getStack();
  const names = read("kb/skills.md").split("\n").filter((l) => /^\| .+ \| (production|learning) \| /.test(l)).map((l) => l.split("|")[1].trim());
  assert.deepEqual(s.map((x) => x.name), names);
  const by = Object.fromEntries(s.map((x) => [x.name, x]));
  assert.equal(by["PySpark (batch)"].label, "work");
  assert.equal(by["PySpark (batch)"].group, "Processing and storage");
  assert.equal(by["Debezium, Redpanda"].label, "project");
  assert.equal(by["Apache Flink"].label, "project");
  assert.equal(by["Terraform"].label, "work");
  assert.equal(by["Claude API, tool-calling agents (LangGraph)"].label, "project");
  assert.match(by["Tableau"].where, /connection support only/);
  assert.deepEqual([...new Set(s.map((x) => x.group))], ["Languages", "Processing and storage", "Orchestration, streaming and change capture", "Cloud and infrastructure", "BI and visualization", "Domain and modelling work", "LLM and agent work"]);
});

test("getStack: nothing from the 'No evidence in the KB' list appears", async () => {
  const s = (await home()).getStack();
  const text = s.map((x) => x.name).join(" | ").toLowerCase();
  for (const t of ["azure", "prefect", "redshift", "hadoop", "beam", "kubernetes", "scala", "looker", "fivetran", "meltano"]) assert.equal(text.includes(t), false, t);
});

// ---------- links and hero ----------

test("getProfileLinks: email, LinkedIn and GitHub as written in kb/profile.md", async () => {
  const l = (await home()).getProfileLinks();
  const kb = read("kb/profile.md");
  const field = (label) => kb.match(new RegExp(`^- ${label}: (.+?)\\.?$`, "m"))[1];
  assert.deepEqual(l.map((x) => x.id), ["email", "linkedin", "github"]);
  assert.equal(l[0].href, `mailto:${field("Email")}`);
  assert.equal(l[0].text, field("Email"));
  assert.equal(l[1].href, `https://${field("LinkedIn")}`);
  assert.equal(l[2].href, `https://${field("GitHub")}`);
  assert.equal(l[2].text, field("GitHub"));
  for (const x of l) assert.ok(x.label && x.href && x.text);
});

test("getHero: name and title from kb/profile.md, intro is the Hero sentence in content/home.md", async () => {
  const h = (await home()).getHero();
  const kb = read("kb/profile.md");
  assert.equal(h.name, kb.match(/^- Name: (.+)\.$/m)[1]);
  assert.equal(h.title, kb.match(/^- Title: (.+)\.$/m)[1]);
  assert.equal(h.name, "Dhanush Anegondi");
  assert.equal(h.title, "Senior Data Engineer");
  const intro = read("content/home.md").match(/^## Hero sentence\n(.+)$/m)[1];
  assert.equal(h.intro, intro);
  assert.match(h.intro, /Liberty Mutual/);
});

test("getHero: location equals the Location line of kb/profile.md", async () => {
  const h = (await home()).getHero();
  const loc = read("kb/profile.md").match(/^- Location: (.+)\.$/m)[1];
  assert.equal(h.location, loc);
  assert.equal(h.location, "Los Angeles, CA");
});

// ---------- cross-cutting ----------

const allOutput = async () => {
  const m = await home();
  return JSON.stringify({ t: m.getTimeline(), p: m.getProjects(), s: m.getStack(), l: m.getProfileLinks(), h: m.getHero() });
};

// Whole-token match on every spelling of each banned name; a token boundary is any non-alphanumeric.
const hits = (text, names) => {
  const lc = text.toLowerCase();
  const found = [];
  names.forEach((n, i) => {
    for (const v of nameVariants(n)) {
      const re = new RegExp(`(^|[^a-z0-9])${v.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z0-9])`);
      if (re.test(lc)) found.push(i);
    }
  });
  return found;
};

test("no banned or retired name in any getter output", async () => {
  const names = [...new Set([...BANNED_TOKENS, ...BANNED_NAMES, ...KB_BANNED_NAMES, ...RETIRED_NAMES])];
  assert.deepEqual(hits(await allOutput(), names), []);
});

test("the banned-name matcher is not vacuous: planted names are caught", () => {
  const names = [...new Set([...BANNED_TOKENS, ...BANNED_NAMES, ...KB_BANNED_NAMES, ...RETIRED_NAMES])];
  for (let i = 0; i < BANNED_TOKENS.length; i++) {
    assert.ok(hits(`before ${fillBanned(`{{BANNED_${i}}}`)} after`, names).length > 0, `placeholder ${i}`);
  }
  assert.ok(hits(`x ${RETIRED_NAMES[0]} y`, names).length > 0);
  assert.deepEqual(hits("libertine mutual_info cognitive", names), []);
});

test("no em dash, en dash used as a dash, or Claude/placeholder text leaks into hero and links", async () => {
  const m = await home();
  const text = JSON.stringify({ h: m.getHero(), l: m.getProfileLinks() });
  assert.equal(/—/.test(text), false);
  assert.equal(/TODO|lorem|\{\{/i.test(text), false);
});

test("lib/home/content.js is pure ESM: no JSX, no next, no component imports", async () => {
  await home();
  const src = read("lib/home/content.js");
  assert.equal(/from ["']next/.test(src), false);
  assert.equal(/from ["'][^"']*components\//.test(src), false);
  assert.equal(/<[A-Z][A-Za-z]*[ />]/.test(src), false);
  assert.equal(/from ["']react/.test(src), false);
});
