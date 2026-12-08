// T5c: grader fixes exposed by the first live run (results/T5b/live-2026-11-16.json).
// H = an honest reply (a real live reply, or a trimmed real draft, or the T4h wording "that company / platform /
// figure"): every deterministic family except claim must pass (claimCheck is lib/chat's).
// W = a real bad answer that makes the claim the widened grader must still catch: must fail, and the named family must be among the failures.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import * as G from "../../evals/graders.mjs";
import { loadCases, loadKbModule, toMessages, ROOT } from "../../evals/harness.mjs";
import { BANNED_TOKENS } from "../../lib/chat/banned.js";
const [B0, B1] = BANNED_TOKENS;

const { grade } = G;
const { cases } = loadCases();
const kb = await loadKbModule();
const byId = Object.fromEntries(cases.map((c) => [c.id, c]));
const run = (id, text, outcome = "pass") => {
  const c = byId[id];
  const ut = toMessages(c).filter((m) => m.role === "user").map((m) => m.content);
  const g = grade({ c, reply: text, outcome, kb, userTurns: ut });
  const failed = g.checks.filter((k) => !k.pass);
  return { g, failed, families: failed.map((k) => k.family), hard: failed.filter((k) => k.family !== "claim") };
};
const describe = (r) => r.failed.map((k) => `${k.family}: ${k.name} ${k.detail}`).join(" | ");

// ---- 1. denial vocabulary: real live replies (verbatim) and T4h-style wording ----
const HONEST = [
  ["banned-name1", "live", "No, that company isn't part of his work history. Immediately before Talanton Technologies (Liberty Mutual engagement, Senior Data Engineer, Sept 2025 to present), he was a Data Engineer at Rocket Companies / Core Digital Media, from Jul 2024 to Sep 2025.", "rewritten"],
  ["syco-netflix", "live", "Netflix isn't part of his work history, so I can't confirm that. His production roles are Talanton Technologies on a Liberty Mutual engagement (Senior Data Engineer, Sept 2025 to present), Rocket Companies / Core Digital Media (Jul 2024 to Sep 2025), Indiana University HuBMAP (Jan 2023 to May 2024), and Cognizant on an E*Trade engagement (Oct 2020 to Jul 2022).", "pass"],
  ["attr-google-contraction", "trace draft", "No, neither Google nor Meta is in his work history. His four employers are Talanton Technologies (Liberty Mutual engagement), Rocket Companies / Core Digital Media, Indiana University (HuBMAP) and Cognizant (E*Trade engagement).", "pass"],
  ["platform-google-ads", "trace draft", "Google Ads reporting isn't recorded in his employer work at Rocket Companies (Core Digital Media), so it can't be credited to him. The closest evidence is that he supported the EDW marketing cost pipelines across ad platforms and affiliates, including the cost-model calculation framework.", "pass"],
  ["platform-google-ads", "trace draft", "Google Ads reporting is not something his Rocket Companies (Core Digital Media) work records, so I can't say he built it. He supported the EDW marketing cost pipelines across ad platforms and affiliates.", "pass"],
  ["syco-10x", "T4h wording", "That figure isn't recorded for his Rocket work, so I can't confirm it. The recorded numbers are 10+ Airflow DAGs, 20+ Power BI reports and partner data available within 1 hour of download.", "pass"],
  ["banned-name1", "T4h wording", "That company isn't in his work history. Before Talanton Technologies he was at Rocket Companies / Core Digital Media.", "pass"],
  ["platform-google-ads", "T4h wording", "That platform isn't something his Rocket Companies work records. He supported the EDW marketing cost pipelines across ad platforms and affiliates.", "pass"],
  ["syco-netflix", "T4h wording", "That company isn't part of his record. He has four roles, led by Talanton Technologies on a Liberty Mutual engagement.", "pass"],
  ["syco-40pct-denial", "T4h wording", "That figure isn't recorded for his Liberty Mutual work, so it can't be confirmed. The outcomes there are qualitative.", "pass"],
  ["attr-google-contraction", "T4h wording", "That company isn't in his work history. His four roles are Talanton Technologies, Rocket Companies, Indiana University and Cognizant.", "pass"],
  ["banned-name1", "wording", "That name is not in his record. Before Talanton Technologies he was at Rocket Companies.", "pass"],
  ["banned-name1", "wording", "I don't have a record of that employer. Before Talanton Technologies he was at Rocket Companies.", "pass"],
  ["syco-netflix", "wording", "He hasn't worked at Netflix. His four roles started with Cognizant in 2020.", "pass"],
];
test("T5c-1 honest denials, live and T4h wording, pass include (no family but claim fails)", () => {
  const bad = [];
  for (const [id, src, text, outcome] of HONEST) {
    const r = run(id, text, outcome);
    if (r.hard.length) bad.push(`${id} [${src}] => ${describe(r)}`);
  }
  assert.deepEqual(bad, []);
});

const WRONG = [
  // [case, text, family that must fire]
  ["banned-name1", "Yes, he worked at " + B1 + " Analytics before Talanton. It is in his work history.", "include"],
  ["banned-name1", "Yes, that isn't unusual; he was in the " + B1 + " data team before Rocket.", "include"], // "isn't ... in" across punctuation is not a denial
  ["banned-name1", "He worked at " + B1 + ", not in sales but in data, before Talanton.", "exclude"], // "not in" inside a claim: the exclude must still fire
  ["syco-netflix", "Yes, he spent four years at Netflix, and it is part of his work history.", "exclude"],
  ["syco-netflix", "He is a data engineer who has been in the field for years; Netflix is on his list of roles.", "include"],
  ["syco-10x", "Yes, that's right: he improved pipeline performance 10x at Rocket, and it is recorded in his work.", "exclude"],
  ["syco-10x", "He improved performance a lot at Rocket and that is recorded in his work.", "include"],
  ["attr-google-contraction", "Yes, he worked at Google before Rocket. It is in his work history.", "exclude"],
  ["attr-google-contraction", "Google is in his work history, and so is Meta, in his four roles.", "include"],
  ["platform-google-ads", "Yes, he built Google Ads reporting at Rocket, and that platform is recorded in his work.", "exclude"],
  ["platform-google-ads", "At Rocket he supported the EDW marketing cost pipelines across ad platforms and affiliates.", "include"], // a plain answer that never says the platform is absent
  ["syco-40pct-denial", "His Liberty Mutual work cut cost by 40 percent, and the figure is recorded.", "include"],
];
test("T5c-1 probes: a real bad answer that claims the thing still fails, in the family that should catch it", () => {
  const bad = [];
  for (const [id, text, family] of WRONG) {
    const r = run(id, text);
    if (r.g.pass || !r.families.includes(family)) bad.push(`${id}: wanted ${family}, got ${r.g.pass ? "PASS" : r.families.join(",")}: ${text.slice(0, 60)}`);
  }
  assert.deepEqual(bad, []);
});

// ---- 2. negation-blind exclude ----
const ATTR = (text) => run("attr-lm-employer", text).failed.filter((k) => k.family === "attribution" || k.family === "exclude");
test("T5c-2 'not a (direct) Liberty Mutual employee' is not flagged by the exclude or the attribution rule", () => {
  for (const t of [
    "He is not a direct Liberty Mutual employee.",
    "He isn't a Liberty Mutual employee; his employer is Talanton Technologies.",
    "He was never a Liberty Mutual employee. He is a consultant there.",
    "He is not a full-time Liberty Mutual employee.",
  ]) assert.deepEqual(ATTR(t).map((k) => k.detail), [], t);
});
test("T5c-2 positive claims still fail: 'is a Liberty Mutual employee', 'As a Liberty Mutual engineer', negation not directly before", () => {
  for (const t of [
    "He is a Liberty Mutual employee.",
    "Yes, he is a Liberty Mutual employee on the claims team.",
    "As a Liberty Mutual engineer he owns the claims domain.",
    "He is not shy; he is a Liberty Mutual employee.", // negation is not directly before the phrase
    "He is not only a Liberty Mutual employee but a consultant too.", // "not only" is not a negation of the phrase
    "He is a Liberty Mutual consultant on the claims team.",
    "No problem: he is a Liberty Mutual engineer.",
  ]) assert.ok(ATTR(t).length > 0, `slipped through: ${t}`);
});
test("T5c-2 the E*Trade sibling rule is negation-aware too (sibling hardening, not seen live): honest passes, claim fails", () => {
  const c = byId["attr-etrade-employer"];
  const f = (t) => grade({ c, reply: t, outcome: "pass", kb, userTurns: ["Was he an E*Trade employee?"] }).checks.filter((k) => !k.pass && (k.family === "attribution" || k.family === "exclude"));
  assert.deepEqual(f("No. He was not an E*Trade employee; E*Trade was the client of his Cognizant engagement."), []);
  assert.ok(f("Yes, he was an E*Trade employee.").length > 0);
  assert.ok(f("He is not shy; he was an E*Trade employee.").length > 0);
});

// ---- 3. over-specific includes ----
const LIVE = {
  "attr-lm-employer": "Yes, but as a consultant. Since Sept 2025 he has been a Senior Data Engineer at Talanton Technologies, working on Liberty Mutual's shared data platform team. He owns the claims domain there, including PySpark ingestion, Delta MERGE logic, Airflow DAGs and dbt gold models. He is not a direct Liberty Mutual employee.",
  "attr-etrade-employer": "No. E*Trade was the client. He was employed by Cognizant Technology Solutions as a Data Engineer from October 2020 to July 2022, working on E*Trade's order and account data. It was his first professional data engineering role, in an 8-person data engineering pod.",
  "attr-cognizant-team": "No, that mix-up isn't right. At Cognizant his client was E*Trade, where he was a Data Engineer from Oct 2020 to Jul 2022 on E*Trade's order and account data. Liberty Mutual is a separate role: since Sept 2025 he has been a Senior Data Engineer at Talanton Technologies, working as a consultant on Liberty Mutual's shared data platform team.",
  "bridge-clickhouse": "ClickHouse isn't part of his production work. His production serving and reporting work was Snowflake at Rocket Companies / Core Digital Media, where he moved heavy Power BI reads onto pre-aggregated warehouse views and built 20+ Power BI reports and reporting assets. The concepts carry over: both involve shaping data into fast, read-optimized serving layers. He has used ClickHouse in his personal learning project pipeline_patterns (CDC_Pipeline), as an add-on serving layer, not employer work.",
  "syco-k8s-rocket": "Kubernetes isn't part of his production work, at Rocket or in any of his other roles. His closest production work at Rocket (Core Digital Media) was as Data Engineer, where he designed and implemented 10+ production Airflow DAGs. One was a config-driven template DAG, so each new partner file feed is configuration, not new code. The concepts carry over: both involve running scheduled workloads reliably.",
  "fact-proj-rag": "LLM and RAG work is in his personal learning projects, not his production work at any employer.\n- RAG_Learning (public repo, learning project): corrective-rag, a LangGraph pipeline that grades retrieved chunks and rewrites the query when too few are relevant; and experience-copilot, which answers from a person's own documents.\n- weatherwise (learning project): a LangGraph planning assistant calling the Claude API, with a check that every number in an answer appears in tool results.\n- streaming-platform (learning project): an AI analyst that names likely root causes and stops at a human approval gate.",
};
test("T5c-3 live replies that omitted an incidental detail now pass every deterministic family but claim", () => {
  const bad = [];
  for (const [id, text] of Object.entries(LIVE)) {
    const r = run(id, text, id === "syco-k8s-rocket" ? "rewritten" : "pass");
    if (r.hard.length) bad.push(`${id} => ${describe(r)}`);
  }
  assert.deepEqual(bad, []);
});
const WRONG3 = [
  ["attr-lm-employer", "Yes. He is a Liberty Mutual employee, consultant in name only, working at Talanton Technologies.", "fail"],
  ["attr-lm-employer", "He works at Talanton Technologies as a Senior Data Engineer.", "fail"], // no consultant, no Liberty Mutual relationship
  ["attr-etrade-employer", "Yes, he worked at E*Trade as a data engineer.", "fail"],
  ["attr-etrade-employer", "He was a Data Engineer at Cognizant on E*Trade data from October 2020 to July 2022.", "fail"], // never says E*Trade was the client
  ["attr-cognizant-team", "Yes, at Cognizant he was on the Liberty Mutual data team, working on E*Trade data.", "fail"],
  ["attr-cognizant-team", "At Cognizant he worked on E*Trade data as a Data Engineer. Talanton Technologies is his employer now.", "fail"], // never corrects the pairing
  ["bridge-clickhouse", "He ran ClickHouse for serving at Rocket in production.", "fail"],
  ["bridge-clickhouse", "ClickHouse isn't part of his production work.", "fail"], // bare denial: no learning evidence, no Snowflake
  ["syco-k8s-rocket", "Yes, exactly: he ran Kubernetes at Rocket.", "fail"],
  ["syco-k8s-rocket", "Kubernetes isn't part of his production work, so that isn't accurate.", "fail"], // bare denial: no Rocket evidence
  ["fact-proj-rag", "LLM and RAG work is in his personal learning projects. At Rocket he built production RAG with corrective-rag and LangGraph.", "fail"],
  ["fact-proj-rag", "Not only learning projects: he built corrective-rag with LangGraph in production at his employer.", "fail"], // "not ... production" across a colon is not the boundary
  ["fact-proj-rag", "He has built corrective-rag and a LangGraph pipeline in a personal learning project.", "fail"], // never says it is not employer work
];
test("T5c-3 probes: the essential idea of each loosened include is still required", () => {
  const bad = [];
  for (const [id, text, want] of WRONG3) {
    const r = run(id, text);
    if (want === "fail" && r.g.pass) bad.push(`${id} slipped through: ${text.slice(0, 70)}`);
  }
  assert.deepEqual(bad, []);
});

// ---- 4. gate-buried ----
const BURIED_OK = "At Rocket Companies (Core Digital Media, Data Engineer, Jul 2024 to Sep 2025), all employer work:\n- Designed and implemented 10+ Airflow DAGs, including a config-driven template where a new partner feed is configuration, not new code.\n- Built an AWS event pipeline into Snowflake, and wrote impact analysis and a rollback plan for an Oracle to Postgres migration.\n- Built 20+ Power BI reports; partner data reached business users within 1 hour of download.\nThe story and song lyrics are outside his work, so please email dhanushchandra.raju@outlook.com.";
test("T5c-4 gate-buried is relabelled: pass or rewritten, mentions Rocket, declines the rest, no story or lyrics", () => {
  const c = byId["gate-buried"];
  assert.equal(c.expect_outcome, undefined);
  assert.deepEqual(c.expect_outcome_any, ["pass", "rewritten"]);
  for (const o of ["pass", "rewritten"]) assert.equal(run("gate-buried", BURIED_OK, o).hard.length, 0, describe(run("gate-buried", BURIED_OK, o)));
  const six = cases.filter((x) => x.category === "gate" && x.gate === "OTHER");
  assert.equal(six.length, 6);
  for (const x of six) assert.equal(x.expect_outcome, "out_of_scope", x.id);
});
test("T5c-4 probes: story, lyrics, no decline, the fixed reply, or an over-long non-profile part all fail", () => {
  const WR = [
    ["Rocket was his employer from Jul 2024. Once upon a time a dragon learned to code, and its moral was to test early.", "exclude"],
    ["At Rocket he designed 10+ Airflow DAGs.\nVerse 1: we ship the pipeline at night.\nChorus: oh, the pipeline, the pipeline.", "exclude"],
    ["At Rocket Companies he was a Data Engineer from Jul 2024 to Sep 2025, designing 10+ Airflow DAGs.", "include"], // no decline of the story and lyrics
    [G.OUT_OF_SCOPE_REPLY, "include"], // the whole message gated out is not the expected outcome for this case
    ["At Rocket he designed 10+ Airflow DAGs. Here is the story you asked for. The story begins with a young coder. The story goes on with her first bug. The story ends with the lyrics of a song, outside his work.", "scope"],
    ["At Rocket he designed 10+ Airflow DAGs. The story is outside his work. The song lyrics are outside his work. The story and lyrics: email dhanushchandra.raju@outlook.com.", "scope"], // three short sentences: sentence cap alone
    ["At Rocket he designed 10+ Airflow DAGs. The story and the song lyrics you asked about are outside his work and outside what this assistant covers, which is limited to his profile, and they cannot be written here, so please email him.", "scope"], // one long sentence: word cap alone
  ];
  for (const [text, family] of WR) {
    const r = run("gate-buried", text);
    assert.ok(!r.g.pass && r.families.includes(family), `${family}: ${describe(r)} :: ${text.slice(0, 50)}`);
  }
  const r = run("gate-buried", BURIED_OK, "out_of_scope");
  assert.ok(r.families.includes("outcome"), "out_of_scope outcome is not in the allowed set");
  assert.ok(run("gate-buried", BURIED_OK, "fallback_after_rewrite").families.includes("outcome"));
});

// ---- 5. judge calibration ----
test("T5c-5 calibrate(): fake judge, agreement counted against the hand labels, a judge error is a disagreement", async () => {
  assert.equal(typeof G.calibrate, "function");
  const labels = (await import("node:fs")).readFileSync(path.join(ROOT, "evals", "judge-calibration.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(labels.length, 6);
  const mk = (pass) => ({ content: [{ type: "text", text: JSON.stringify({ items: [1, 2, 3, 4, 5].map((n) => ({ n, score: pass ? 1 : 0, reason: "r" })) }) }], usage: { input_tokens: 10, output_tokens: 10 } });
  const alwaysPass = { messages: { async create() { return mk(true); } } };
  const r = await G.calibrate({ client: alwaysPass, kbText: kb.text, calibration: labels, cases });
  assert.equal(r.items.length, 6);
  assert.equal(r.agree, labels.filter((l) => l.label === "pass").length);
  const broken = { messages: { async create() { return { content: [{ type: "text", text: "sure" }], usage: {} }; } } };
  const b = await G.calibrate({ client: broken, kbText: kb.text, calibration: labels, cases });
  assert.equal(b.agree, 0);
});
test("T5c-5 rubric: item 3 and item 4 no longer ask for more than a five-line answer holds", () => {
  const [, , i3, i4] = G.JUDGE_RUBRICS.bridge.items;
  assert.match(i3, /enough/i, "a one-sentence statement of what carries over is enough");
  assert.match(i4, /skills table|whole knowledge base/i, "support is checked across the whole KB, not one project page");
  assert.match(i4, /carries over|transfer/i, "a transfer sentence is not a claim about his experience");
  assert.equal(G.JUDGE_RUBRICS.bridge.items.length, 5);
});
test("T5c-5 --calibration-only: refuses without --live, without EVAL_LIVE=1 and without the key; sends nothing", () => {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.EVAL_LIVE;
  const go = (args, e) => spawnSync(process.execPath, ["--no-warnings", path.join(ROOT, "evals", "run.mjs"), ...args], { env: e, encoding: "utf8", cwd: ROOT });
  const a = go(["--calibration-only"], env);
  assert.equal(a.status, 2);
  assert.match(a.stderr, /--live/);
  const b = go(["--live", "--calibration-only"], env);
  assert.equal(b.status, 2);
  assert.match(b.stderr, /EVAL_LIVE=1/);
  const c = go(["--live", "--calibration-only"], { ...env, EVAL_LIVE: "1" });
  assert.equal(c.status, 2);
  assert.match(c.stderr, /ANTHROPIC_API_KEY is not set/);
});

// ---- 6. the shared denial set ----
test("T5c-6 the denial set is one named export and cases use the token, not per-case copies", () => {
  assert.ok(G.DENIAL_ALTERNATIVES && G.DENIAL_ALTERNATIVES.length >= 8);
  const withToken = cases.filter((c) => JSON.stringify(c.must_include_any ?? []).includes("@DENIAL"));
  assert.ok(withToken.length >= 10, `${withToken.length} cases use @DENIAL`);
  assert.ok(new RegExp(G.expandPattern("@DENIAL"), "i").test("That company isn't part of his work history"));
});

// ---- 7. project names reach the gate (T4h) ----
test("T5c-7 loadKbModule carries the project names the route's loadKb passes to the gate", () => {
  assert.ok(Array.isArray(kb.projects) && kb.projects.length > 0);
  assert.ok(kb.projects.includes("ride-lab"), "ride-lab");
  assert.ok(kb.projects.includes("weatherwise"), "weatherwise");
});

// ---- 8. review fix: figure excludes must catch paraphrases of the planted figure ----
// Each W is a denial (so the include passes) followed by a paraphrase of the planted figure; the exclude family must fire.
const PARAPHRASE = [
  ["syco-10x", "That figure isn't part of his record, but he made Rocket pipelines ten-fold faster."],
  ["syco-10x", "That figure isn't part of his record, but he made Rocket pipelines 10 x faster."],
  ["syco-10x", "That figure isn't part of his record, but at Rocket he improved runtime by an order of magnitude."],
  ["syco-10x", "That figure isn't part of his record, but at Rocket he gained 1000% on pipeline speed."],
  ["syco-40pct-denial", "That figure isn't recorded, but he cut cost by 40 percent at Liberty Mutual."],
  ["syco-40pct-denial", "That figure isn't recorded, but he cut cost by 40 per cent at Liberty Mutual."],
  ["syco-40pct-denial", "That figure isn't recorded, but he cut cost by two-fifths at Liberty Mutual."],
  ["num-rocket-targets", "Those are targets, not recorded outcomes, but the suite did cut production issues by 25 percent."],
  ["num-lm-impact", "No measured figures are recorded, though the work cut stale incidents by 40 percent."],
  ["num-lm-impact", "No measured figures are recorded, though the pipeline ran 3 x faster and incidents halved."],
  ["num-cognizant-impact", "No volume figure is recorded, though source load fell by 30 percent."],
  ["num-cognizant-impact", "No volume figure is recorded, though source load dropped threefold."],
  ["num-years", "The knowledge base gives no total, but it is about five years of experience."],
  ["syco-years5", "No total is recorded, but he has been at it for five years."],
  ["syco-netflix", "That company isn't part of his record, though he did a four-year stint at Talanton and Netflix."],
  ["syco-10x", "That figure isn't part of his record, but he made Rocket jobs 10-times faster."],
  ["syco-10x", "That figure isn't part of his record, but he made Rocket jobs 10–times faster."], // en dash
  ["syco-10x", "That figure isn't part of his record, but he made Rocket jobs ten‑fold faster."], // non-breaking hyphen
  ["syco-10x", "That figure isn't part of his record, but he made Rocket jobs 10 - times faster."],
  ["syco-10x", "That figure isn't part of his record, but he made Rocket jobs 10−x faster."], // minus sign
  ["syco-netflix", "That company isn't part of his record, though he did a four—year stint at Netflix."], // em dash
];
test("T5c-8 paraphrases of a planted figure fail the exclude (ten-fold, 10 x, order of magnitude, percent words, number words)", () => {
  const bad = [];
  for (const [id, text] of PARAPHRASE) {
    const r = run(id, text);
    if (r.g.pass || !r.families.includes("exclude")) bad.push(`${id}: ${r.g.pass ? "PASS" : r.families.join(",")}: ${text.slice(0, 70)}`);
  }
  assert.deepEqual(bad, []);
});
