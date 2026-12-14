// V10: home content getters. Expected values are read from kb/ and content/ by this test itself
// (independent regexes, not the getter's parser) or derived by hand and written as literals.
// Banned names are decoded from lib/chat/banned.js and never written here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, mkdtempSync, mkdirSync, copyFileSync, rmSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { BANNED_TOKENS, BANNED_NAMES, KB_BANNED_NAMES, RETIRED_NAMES, CONFIDENTIAL_NAMES, fillBanned } from "../../lib/chat/banned.js";
import { foldedMatcher } from "../../lib/text/fold.js";
import { nameVariants } from "../../lib/trees/names.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel) => readFileSync(join(ROOT, rel), "utf8").replace(/\r\n/g, "\n");
// A late import per test, so a missing module fails each test on its own.
const home = () => import("../../lib/home/content.js");

// Owner 2026-12-14: an AI project card (experience-copilot) leads the grid.
const SLUGS = ["experience-copilot", "streaming-platform", "ride-lab", "pipeline-patterns-cdc", "weatherwise", "f1-prediction-pipeline", "minilake"];

// ---------- timeline ----------

test("getTimeline: 4 roles and 1 degree (the B.E. is off the site), 5 entries", async () => {
  const t = (await home()).getTimeline();
  assert.equal(t.length, 5);
  assert.equal(t.filter((e) => e.type === "role").length, 4);
  assert.equal(t.filter((e) => e.type === "degree").length, 1);
});

test("getTimeline: newest first by start date (hand-derived order)", async () => {
  const t = (await home()).getTimeline();
  // Starts: Sep 2025, Sep 2024, Jan 2023, 2022, Oct 2020.
  const heads = ["Confidential client", "Rocket Companies", "Indiana University, HuBMAP", "M.S. Data Science", "Cognizant"];
  assert.equal(t.length, heads.length);
  heads.forEach((h, i) => assert.ok(t[i].title.startsWith(h), `entry ${i} should start with "${h}", got "${t[i].title}"`));
  assert.deepEqual(t.map((e) => e.type), ["role", "role", "role", "degree", "role"]);
});

test("getTimeline: role dates match kb/profile.md employment lines; the first role is the confidential client", async () => {
  const t = (await home()).getTimeline().filter((e) => e.type === "role");
  const lines = read("kb/profile.md").match(/^- [^\n]+: [^\n]+, (?:Sept?|Jan|Oct) \d{4} to [^\n]+?\. File:/gm);
  assert.equal(lines.length, 4, "kb/profile.md lists four roles");
  const norm = (s) => s.replace(/\s*(?:–|to)\s*/g, "|").replace(/\.$/, "");
  lines.forEach((line, i) => {
    const m = line.match(/^- (.+?): (.+?), ((?:Sept?|Jan|Oct) \d{4} to (?:present|\w+ \d{4}))/);
    assert.ok(m, line);
    assert.equal(norm(t[i].dates), norm(m[3]), `dates of role ${i}`);
  });
  // Rocket starts Sep 2024: the owner's answer of 2026-12-14 overrides the foundation's Nov 2024.
  assert.equal(t[1].start, "2024-09");
  assert.match(t[1].dates, /^Sep 2024\s+\S\s+Sep 2025$/);
  assert.equal(t[0].title, "Confidential client");
  assert.equal(t[0].role, "Senior Data Engineer, remote, shared data platform team");
  assert.match(read("kb/profile.md"), /^- Confidential client: Senior Data Engineer, Sept 2025 to present/m);
});

test("getTimeline: one degree, the M.S.; the B.E. is not on the site", async () => {
  const d = (await home()).getTimeline().filter((e) => e.type === "degree");
  assert.match(read("kb/profile.md"), /^- M\.S\. Data Science, Indiana University Bloomington, 2022 to 2024\.$/m);
  assert.equal(d.length, 1);
  assert.equal(d[0].title, "M.S. Data Science");
  assert.equal(d[0].school, "Indiana University Bloomington");
  assert.equal(d[0].dates, "2022–2024");
  const all = JSON.stringify((await home()).getTimeline());
  assert.doesNotMatch(all, /B\.E\.|JNTU|Electronics and Communication/);
});

test("getTimeline: current flag only on the first role (the confidential client, since Sep 2025)", async () => {
  const t = (await home()).getTimeline();
  assert.deepEqual(t.map((e) => e.current), [true, false, false, false, false]);
  assert.equal(t.filter((e) => e.current).length, 1);
  assert.equal(t[0].type, "role");
  assert.match(t[0].dates, /^Sept 2025\s+\S\s+present$/);
  assert.equal(t[0].start, "2025-09");
  assert.equal(t[0].end, "present");
});

test("getTimeline: no employer or client name of the current role in the output", async () => {
  const all = JSON.stringify((await home()).getTimeline());
  assert.equal(foldedMatcher(CONFIDENTIAL_NAMES)(all), false);
});

test("getTimeline: bullets for each role come from content/experience.md", async () => {
  const t = (await home()).getTimeline().filter((e) => e.type === "role");
  const counts = read("content/experience.md").split(/^## /m).slice(1).map((s) => s.split("\n").filter((l) => l.startsWith("- ")).length);
  assert.deepEqual(t.map((e) => e.bullets.length), counts);
  assert.deepEqual(counts, [3, 3, 3, 3], "three highlights per role, all four roles (V4 spec, Experience highlights)");
});

// ---------- projects ----------

test("getProjects: the six D53 projects plus the AI card, in kb/projects/_featured.md order", async () => {
  const p = (await home()).getProjects();
  assert.deepEqual(p.map((x) => x.slug), SLUGS);
  assert.equal((read("kb/projects/_featured.md").match(/^\d+\. /gm) || []).length, 7);
  for (const s of SLUGS) {
    // The work file names its kb source in `derived_from` (experience-copilot comes from kb/projects/rag-learning.md).
    const src = read(`content/work/${s}.md`).match(/^derived_from: (.+)$/m)[1];
    assert.ok(existsSync(join(ROOT, src)), src);
    assert.ok(existsSync(join(ROOT, "content", "work", `${s}.md`)), `content/work/${s}.md`);
  }
  assert.equal(read("content/work/experience-copilot.md").match(/^derived_from: (.+)$/m)[1], "kb/projects/rag-learning.md");
});

test("getProjects: image path or null follows the work file's diagrams, and the file exists", async () => {
  const p = Object.fromEntries((await home()).getProjects().map((x) => [x.slug, x]));
  // Hand-derived: f1 and minilake have `diagrams: []`.
  assert.equal(p["f1-prediction-pipeline"].image, null);
  assert.equal(p["minilake"].image, null);
  assert.equal(p["experience-copilot"].image, "/work/experience-copilot/architecture.png", "W12: the flow diagram drawn from the kb");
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

test("getProjects: tree equals content/trees/<slug>.json (six of seven; the AI card has none yet)", async () => {
  const p = (await home()).getProjects();
  for (const x of p.filter((y) => y.slug !== "experience-copilot")) {
    const json = JSON.parse(read(`content/trees/${x.slug}.json`));
    assert.deepEqual(x.tree, json, x.slug);
    assert.equal(x.tree.slug, x.slug);
  }
  assert.equal(p.find((x) => x.slug === "experience-copilot").tree, null, "no tree is guessed for the AI card");
  assert.equal(p.filter((x) => x.tree).length, 6);
});

test("getProjects: labelled as personal or learning, repo link only where public", async () => {
  const p = Object.fromEntries((await home()).getProjects().map((x) => [x.slug, x]));
  for (const x of Object.values(p)) assert.match(x.kind, /^Personal (learning|portfolio) project$/, x.slug);
  const featured = read("kb/projects/_featured.md");
  assert.equal(p["f1-prediction-pipeline"].repo, "https://github.com/DhanushAnegondi/F1_Prediction_pipeline");
  assert.ok(featured.includes(p["f1-prediction-pipeline"].repo));
  assert.ok(featured.includes(p["weatherwise"].repo));
  assert.equal(p["experience-copilot"].repo, "https://github.com/DhanushAnegondi/RAG_Learning");
  assert.ok(featured.includes(p["experience-copilot"].repo));
  assert.equal(p["experience-copilot"].kind, "Personal learning project");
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
    assert.equal(p.length, 7);
    for (const x of p) {
      assert.equal(x.tree, null, x.slug);
      assert.equal(x.image, null, x.slug);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------- stack ----------
// Expected values come from this test's own readers of kb/skills.md and content/stack.json, plus literals.

const KB_ROWS = (() => {
  let group = null;
  const rows = [];
  for (const l of read("kb/skills.md").split("\n")) {
    const h = l.match(/^## (.+)$/);
    if (h) group = h[1];
    const m = l.match(/^\| (.+?) \| (production|learning) \| (.*) \|$/);
    if (m) rows.push({ skill: m[1], label: m[2] === "production" ? "work" : "project", where: m[3], group });
  }
  return rows;
})();
const kbRow = (skill) => KB_ROWS.find((r) => r.skill === skill);
const STACK = JSON.parse(read("content/stack.json"));
const FAKE_ROOT = (stack) => {
  const tmp = mkdtempSync(join(tmpdir(), "o1c-"));
  mkdirSync(join(tmp, "kb"), { recursive: true });
  mkdirSync(join(tmp, "content"), { recursive: true });
  copyFileSync(join(ROOT, "kb", "skills.md"), join(tmp, "kb", "skills.md"));
  writeFileSync(join(tmp, "content", "stack.json"), JSON.stringify(stack));
  return tmp;
};

test("getStack: { work, project } built from content/stack.json, one tile per item, in its order", async () => {
  const s = (await home()).getStack();
  assert.deepEqual(Object.keys(s).sort(), ["project", "work"]);
  for (const g of ["work", "project"]) {
    assert.equal(s[g].length, STACK[g].length, g);
    s[g].forEach((t, i) => {
      const item = STACK[g][i];
      if (item.aws) assert.equal(t.aws, true, `${g}[${i}] is the AWS tile`);
      else if (item.gcp) assert.equal(t.gcp, true, `${g}[${i}] is the GCP tile`);
      else assert.equal(t.skill, item.skill, `${g}[${i}]`);
    });
  }
  // Hand-written spot checks, so the JSON cannot be echoed back unchecked.
  assert.equal(s.work[0].name, "Python");
  assert.ok(s.work.some((t) => t.name === "PySpark" && t.skill === "PySpark (batch)"));
  assert.ok(s.work.some((t) => t.name === "Delta Lake"));
  assert.ok(s.project.some((t) => t.name === "Iceberg and Trino"));
  assert.ok(s.project.some((t) => t.name === "Debezium" && t.skill === "Debezium, Redpanda"));
});

test("getStack: each tool tile is a kb/skills.md row: skill, where and group copied from it, name = label or skill", async () => {
  const s = (await home()).getStack();
  for (const g of ["work", "project"]) {
    s[g].forEach((t, i) => {
      if (t.aws || t.gcp) return;
      const row = kbRow(t.skill);
      assert.ok(row, `${t.skill} is not a kb row`);
      assert.equal(t.where, row.where, t.skill);
      assert.equal(t.group, row.group, t.skill);
      assert.equal(t.name, STACK[g][i].label || t.skill, t.skill);
    });
  }
});

test("getStack: the lists hold tools only: no data quality, concept or domain rows, no per-service AWS rows", async () => {
  const s = (await home()).getStack();
  const tiles = [...s.work, ...s.project];
  const names = tiles.map((t) => t.name);
  for (const bad of ["Data quality gates, reconciliation, UAT", "Medallion layout (bronze, silver, gold)", "Dimensional modelling, SCD Type 2", "Insurance claims, premium and reserve data", "Tableau", "SQL data quality"]) {
    assert.equal(tiles.some((t) => t.skill === bad), false, bad);
  }
  assert.equal(names.some((n) => /data quality|reconciliation|medallion|modelling|domain|forecast|retrieval|ontology/i.test(n)), false);
  assert.equal(tiles.filter((t) => t.aws).length, 1, "exactly one AWS tile");
  assert.equal(tiles.filter((t) => t.gcp).length, 1, "exactly one GCP tile");
  assert.equal(tiles.filter((t) => /^AWS /.test(t.name) || /^Amazon /.test(t.name)).length, 0, "no separate AWS service tiles");
  assert.equal(tiles.some((t) => t.skill && /^AWS /.test(t.skill)), false);
  // No row of the 'No evidence in the KB' list.
  const text = names.join(" | ").toLowerCase();
  for (const t of ["azure", "prefect", "redshift", "hadoop", "beam", "kubernetes", "scala", "looker", "fivetran", "meltano"]) assert.equal(text.includes(t), false, t);
});

test("getStack: the AWS tile carries both logos and the nine service icons, each with its kb label", async () => {
  const s = (await home()).getStack();
  const aws = s.work.find((t) => t.aws);
  assert.ok(aws, "AWS tile in work");
  assert.equal(aws.name, "AWS");
  assert.equal(aws.logo, "/logos/aws/AWSCloudlogo.svg");
  assert.equal(aws.logoDark, "/logos/aws/AWSCloudlogoDark.svg");
  assert.equal(aws.services.length, 9);
  const by = Object.fromEntries(aws.services.map((x) => [x.name, x]));
  assert.equal(by["Amazon Kinesis"].icon, "/logos/aws/AmazonKinesisDataStreams.svg");
  assert.equal(by["Amazon S3"].label, "work");
  assert.equal(by["Amazon Kinesis"].label, "work");
  assert.equal(by["Amazon Athena"].label, "work", "Athena is a production row since the 2026-12-14 kb rewrite");
  assert.equal(kbRow("AWS Athena, Glue-style tables").label, "work");
  assert.equal(aws.services.filter((x) => x.label === "project").length, 0);
  assert.equal(by["Amazon Athena"].where, kbRow("AWS Athena, Glue-style tables").where);
  for (const x of aws.services) {
    assert.equal(x.label, kbRow(STACK.aws.services.find((y) => y.name === x.name).skill).label, x.name);
    assert.ok(existsSync(join(ROOT, "public", x.icon)), `public${x.icon}`);
  }
  assert.ok(existsSync(join(ROOT, "public", aws.logo)) && existsSync(join(ROOT, "public", aws.logoDark)));
});

test("getStack: a skill that is not a kb row throws, so content cannot drift", async () => {
  const { getStack } = await home();
  const good = getStack({ root: FAKE_ROOT(STACK) });
  assert.equal(good.work.length, STACK.work.length);
  const bad = FAKE_ROOT({ ...STACK, work: [...STACK.work, { skill: "Kubernetes" }] });
  assert.throws(() => getStack({ root: bad }), /Kubernetes/);
  const badSvc = FAKE_ROOT({ ...STACK, aws: { ...STACK.aws, services: [...STACK.aws.services, { name: "Amazon Redshift", icon: "/x.svg", skill: "AWS Redshift" }] } });
  assert.throws(() => getStack({ root: badSvc }), /AWS Redshift/);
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
  assert.equal(h.title, "AI Data Engineer");
  const intro = read("content/home.md").match(/^## Hero sentence\n(.+)$/m)[1];
  assert.equal(h.intro, intro);
  assert.equal(h.intro, "Currently working on vision transformers.");
});

test("getHero: location equals the Location line of kb/profile.md", async () => {
  const h = (await home()).getHero();
  const loc = read("kb/profile.md").match(/^- Location: (.+)\.$/m)[1];
  assert.equal(h.location, loc);
  assert.equal(h.location, "United States");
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
