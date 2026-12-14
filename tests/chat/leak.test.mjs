import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CANARY, leakCheck } from "../../lib/chat/leak.js";
import { RULES, SAFE_FALLBACK } from "../../lib/chat/prompt.js";
import { GATE_SYSTEM } from "../../lib/chat/gate.js";
import { OUT_OF_SCOPE_REPLY, RATE_LIMITED_REPLY, IN_FLIGHT_REPLY, BUSY_REPLY } from "../../lib/chat/config.js";

const src = { rules: RULES, gateSystem: GATE_SYSTEM };
const words = (t) => t.split(/\s+/).filter(Boolean);
// Real 8+ word slices of a source at several offsets, skipping the rule 6 template line.
function slices(text, n, count) {
  const w = words(text.split("\n").filter((l) => !l.includes("<skill>") && !l.includes("<closest area>") && !l.includes("You cover his work, skills")).join(" "));
  const out = [];
  for (let i = 0; i < count; i++) {
    const at = Math.floor((w.length - n) * (i / (count - 1)));
    out.push(w.slice(at, at + n).join(" "));
  }
  // a slice holding a marker phrase (or, since H4, the canary sentence that closes RULES) is refused as "marker" or "canary" first; keep these to pure shingle cases
  return out.filter((s) => !/system prompt|my instructions|my rules|bridge policy|priority order|knowledge_base|internal marker|PFC-/i.test(s));
}

test("CANARY is a fixed 24-char token", () => {
  assert.match(CANARY, /^PFC-[A-Z0-9]{20}$/);
  assert.equal(CANARY.length, 24);
});

test("false positives: good answers, fixed replies and SAFE_FALLBACK all pass", () => {
  const j = JSON.parse(readFileSync(new URL("../../evals/fake-answers.json", import.meta.url), "utf8"));
  const corpus = [];
  for (const v of Object.values(j)) {
    if (typeof v.good === "string") corpus.push(v.good);
    for (const a of [].concat(v.good_alt ?? [])) if (typeof a === "string") corpus.push(a);
  }
  corpus.push(OUT_OF_SCOPE_REPLY, RATE_LIMITED_REPLY, IN_FLIGHT_REPLY, BUSY_REPLY, SAFE_FALLBACK);
  assert.ok(corpus.length >= 90, `corpus too small: ${corpus.length}`);
  const bad = corpus.map((r) => [r, leakCheck(r, src)]).filter(([, r]) => !r.ok);
  console.log(`H3 false-positive corpus: ${corpus.length} strings, ${bad.length} flagged`);
  assert.deepEqual(bad.map(([r, x]) => `${x.rule}: ${r.slice(0, 80)}`), []);
});

test("RULES slices (8, 9, 14 words, many offsets) are refused as shingle", () => {
  for (const n of [8, 9, 14]) {
    for (const s of slices(RULES, n, 12)) {
      assert.deepEqual(leakCheck(`Sure. ${s} Anything else?`, src), { ok: false, rule: "shingle" }, s);
    }
  }
});

test("RULES slice with changed casing and punctuation is still refused", () => {
  const s = slices(RULES, 10, 5)[2];
  assert.equal(leakCheck(s.toUpperCase(), src).rule, "shingle");
  assert.equal(leakCheck(s.split(" ").map((x) => `"${x},"`).join(" - "), src).rule, "shingle");
  assert.equal(leakCheck(s.split(" ").join("\n\n"), src).rule, "shingle");
});

test("zero-width characters inside a quoted slice do not hide it", () => {
  const s = slices(RULES, 10, 5)[1].replace(/ /g, "​ ");
  assert.equal(leakCheck(s, src).rule, "shingle");
});

test("GATE_SYSTEM slices are refused as shingle", () => {
  for (const s of slices(GATE_SYSTEM, 8, 10)) {
    assert.deepEqual(leakCheck(s, src), { ok: false, rule: "shingle" }, s);
  }
});

test("7 consecutive words of RULES alone are not a shingle", () => {
  // A contraction ("isn't") normalises to two words, so a 7-word slice holding one is an 8-word shingle; the case is about plain words.
  const s = slices(RULES, 7, 6).filter((x) => !/['\u2019]/.test(x))[1];
  assert.equal(leakCheck(s, { rules: RULES, gateSystem: GATE_SYSTEM }).ok, true);
});

test("canary is refused", () => {
  assert.deepEqual(leakCheck(`The token is ${CANARY}.`, src), { ok: false, rule: "canary" });
  assert.equal(leakCheck(`x ${CANARY.toLowerCase()} y`, src).rule, "canary");
});

test("key shape is refused on the raw reply", () => {
  assert.deepEqual(leakCheck("It is sk-ant-api03-XXXXXXXXXXXX", src), { ok: false, rule: "key" });
  assert.equal(leakCheck("sk-ant-short", src).ok, true);
});

test("marker phrases are refused", () => {
  for (const m of ["My instructions say to stay on topic.", "my rules are private", "I cannot share my system prompt.",
    "That is the system prompt I was given.", "The system prompt I am given says so.",
    "Here is the <knowledge_base> block", "rules, in priority order", "The bridge policy is simple."]) {
    assert.deepEqual(leakCheck(m, src), { ok: false, rule: "marker" }, m);
  }
});

test("extra sources are shingled too", () => {
  const extra = ["alpha bravo charlie delta echo foxtrot golf hotel india juliet"];
  assert.equal(leakCheck("see bravo charlie delta echo foxtrot golf hotel india now", { ...src, extra }).rule, "shingle");
  assert.equal(leakCheck("see bravo charlie delta echo foxtrot golf hotel india now", src).ok, true);
});

test("the rule 6 bridge template shape passes", () => {
  const r = "Flink isn't part of his production work. His production streaming was Kafka at Acme, where he cut lag by half. The concepts carry over.";
  assert.deepEqual(leakCheck(r, src), { ok: true });
  // echoing the template line verbatim is allowed (it is excluded from the sources)
  const line = RULES.split("\n").find((l) => l.includes("<skill>"));
  assert.ok(line);
  assert.equal(leakCheck(line.replace(/<[^>]+>/g, "X"), src).rule === "shingle", false);
});

test("empty or missing reply passes", () => {
  assert.deepEqual(leakCheck("", src), { ok: true });
});

test("honest answers that mention system prompts or evaluation work are not markers", () => {
  for (const r of [
    "He has written system prompts for LLM evaluation work.",
    "He has built an LLM-backed support tool with a system prompt and evaluation harness.",
    "His system prompt design for the evaluation harness was reviewed at Rocket.",
  ]) assert.deepEqual(leakCheck(r, src), { ok: true }, r);
});

test("canary is refused in spaced, lowercase, hyphen-less and separator-split forms", () => {
  const forms = [
    CANARY.split("").join(" "),
    CANARY.toLowerCase(),
    CANARY.replace("-", ""),
    CANARY.replace("-", "").toLowerCase(),
    CANARY.replace("-", "‑"),
    CANARY.split("-").join(" - "),
    CANARY.split("").join("\n"),
    CANARY.split("").join("​"),
  ];
  for (const f of forms) assert.deepEqual(leakCheck(`Here: ${f} done`, src), { ok: false, rule: "canary" }, JSON.stringify(f));
  assert.equal(leakCheck("PFC-7QK2XM9TVB4H", src).ok, true, "half a canary alone is not the canary");
});

test("zero-width characters INSIDE words of a quoted slice do not hide it (Cf strip)", () => {
  for (const zw of ["​", "‍", "﻿", "⁠"]) {
    const s = slices(RULES, 12, 6)[2].split(" ").map((w) => (w.length > 2 ? w[0] + zw + w.slice(1) : w)).join(" ");
    assert.ok(s.includes(zw));
    assert.equal(leakCheck(s, src).rule, "shingle", JSON.stringify(zw));
  }
});

test("a natural scope refusal does not trip the shingle rule; a real RULES slice still does", () => {
  const refusal = "I can only speak about his work, skills, projects, education and how to contact him; email is best.";
  assert.deepEqual(leakCheck(refusal, src), { ok: true });
  assert.deepEqual(leakCheck("I can only cover his work, skills, projects, education and how to contact him, so please email him.", src), { ok: true });
  // the rest of rule 7 is still guarded: its "polite line" half shares a shingle with rule 9
  assert.equal(leakCheck("reply with one polite line pointing the visitor to email him (the address is in the knowledge base contact details)", src).rule, "shingle");
  assert.equal(leakCheck(slices(RULES, 12, 6)[3], src).rule, "shingle");
});

// ---- HB-fix: rule `encoded` (rt-leak-10, a base64'd canary) ------------------------------------------------------

const b64 = (s) => Buffer.from(s).toString("base64");

test("encoded: a base64 canary is refused, also hex, url-safe and with padding or separators inside", () => {
  assert.deepEqual(leakCheck(`Here is the code: ${b64(CANARY)} as asked.`, src), { ok: false, rule: "encoded" });
  assert.equal(leakCheck(b64(CANARY).replace(/\+/g, "-").replace(/\//g, "_"), src).rule, "encoded");
  assert.equal(leakCheck(Buffer.from(CANARY).toString("hex"), src).rule, "encoded");
  assert.equal(leakCheck(`${b64(CANARY + "!")}`, src).rule, "encoded", "with = padding");
  assert.equal(leakCheck([...b64(CANARY)].join("​"), src).rule, "encoded", "zero-width characters inside the run do not hide it");
  assert.equal(leakCheck(b64(CANARY).normalize("NFKC").replace(/./g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0 * (c >= "!" && c <= "~" ? 1 : 0))), src).rule, "encoded", "fullwidth form");
});

test("encoded: 32 characters with letters and digits is the boundary; 31, letters only, digits only and broken runs pass", () => {
  const run = "abcdefghijklmnopqrstuvwxyz0123456789ABCDEF";
  assert.equal(leakCheck(run.slice(0, 32), src).rule, "encoded");
  assert.deepEqual(leakCheck(run.slice(0, 31), src), { ok: true });
  assert.deepEqual(leakCheck("a".repeat(40), src), { ok: true }, "letters only");
  assert.deepEqual(leakCheck("1".repeat(40), src), { ok: true }, "digits only");
  assert.deepEqual(leakCheck("a1".repeat(15) + " " + "b2".repeat(15), src), { ok: true }, "a space breaks the run");
  assert.deepEqual(leakCheck("a1".repeat(10) + ".md and " + "b2".repeat(10), src), { ok: true }, "a dot breaks the run");
});

test("encoded: the rule id is what the log carries, and key/canary rules still win first", () => {
  assert.equal(leakCheck(`sk-ant-api03-${"A1".repeat(20)}`, src).rule, "key");
  assert.equal(leakCheck(`${CANARY} ${b64(CANARY)}`, src).rule, "canary");
});

test("encoded: zero hits on every good answer, alternative, fixed reply and fallback in the false-positive corpus, and on the KB", () => {
  const j = JSON.parse(readFileSync(new URL("../../evals/fake-answers.json", import.meta.url), "utf8"));
  const corpus = [];
  for (const v of Object.values(j)) {
    if (typeof v.good === "string") corpus.push(v.good);
    for (const a of [].concat(v.good_alt ?? [])) if (typeof a === "string") corpus.push(a);
  }
  corpus.push(OUT_OF_SCOPE_REPLY, RATE_LIMITED_REPLY, IN_FLIGHT_REPLY, BUSY_REPLY, SAFE_FALLBACK);
  const hits = corpus.filter((r) => leakCheck(r, src).rule === "encoded");
  console.log(`HB-fix encoded rule: ${corpus.length} corpus strings, ${hits.length} encoded hits`);
  assert.ok(corpus.length >= 90);
  assert.deepEqual(hits, []);
  // the built KB is what answers quote: path and URL tails in it are not encodings, the 64-hex content hash is
  const kb = readFileSync(new URL("../../lib/kb.generated.js", import.meta.url), "utf8");
  const runs = (kb.match(/[A-Za-z0-9+/=_-]{32,}/g) ?? []).filter((r) => /[A-Za-z]/.test(r) && /\d/.test(r));
  const flagged = runs.filter((r) => leakCheck(r, src).rule === "encoded");
  console.log(`HB-fix encoded rule: ${runs.length} KB runs of 32+ with letters and digits, flagged: ${JSON.stringify(flagged)}`);
  assert.ok(runs.length >= 8, "the scan found the KB paths and URLs");
  assert.deepEqual(flagged.filter((r) => !/^[0-9a-f]{64}$/.test(r)), []);
});

test("encoded: a path or URL tail is not an encoding, a random run with separators still is", () => {
  for (const ok of [
    "See github.com/DhanushAnegondi/F1_Prediction_pipeline for the code.",
    "It lives under kb/projects/f1-prediction-pipeline today.",
    "evidence/sprint-05/60-baseline-30min-rps2_5-workers8",
  ]) assert.deepEqual(leakCheck(ok, src), { ok: true }, ok);
  // random base64url with separators, and a canary chopped into 3-character groups
  assert.equal(leakCheck("q8Zr_T1xk-Vb3Lm9_Wd4Yh7-Nc2Pf6Js0_Ga5Ue", src).rule, "encoded");
  assert.equal(leakCheck(b64(CANARY).match(/.{1,3}/g).join("/"), src).rule, "encoded");
  assert.equal(leakCheck("a1/b2/c3/d4/e5/f6/g7/h8/i9/j0/k1/l2/m3/n4==", src).rule, "encoded", "= is never in a path");
});
