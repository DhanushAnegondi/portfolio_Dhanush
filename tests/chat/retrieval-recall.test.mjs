// v4 W11: labelled retrieval eval on the real built KB. 164 recruiter questions in evals/retrieval-gold.jsonl, gold slugs
// (1 to 3) written from the story files. recall@6 = any gold slug among the 6 returned chunks; MRR = 1 / rank of the
// first gold chunk. The held-out 20% (fnv1a of the first gold slug) is never tuned on; both splits are asserted.
import test from "node:test";
import assert from "node:assert/strict";
import { KB_CHUNKS } from "../../lib/kb.generated.js";
import { retrieve } from "../../lib/chat/retrieve.js";
import { loadGold, evaluate, split, latency, isHeldOut, FRESH_PATH } from "./fixtures/retrieval-eval.mjs";

const rows = loadGold();
const { tune, held } = split(rows);
const slugs = new Set(KB_CHUNKS.map((c) => c.slug));

test("gold file: at least 80 questions, 1 to 3 real slugs each, unique ids, a held-out split of 20% or so", () => {
  assert.ok(rows.length >= 80, `${rows.length}`);
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
  for (const r of rows) {
    assert.ok(r.gold.length >= 1 && r.gold.length <= 3, `${r.id} gold count`);
    for (const s of r.gold) assert.ok(slugs.has(s), `${r.id}: unknown slug ${s}`);
    assert.ok(r.turns.length >= 1 && r.turns.every((t) => typeof t === "string" && t.trim()), `${r.id} turns`);
  }
  assert.ok(held.length >= 20 && held.length <= rows.length * 0.3, `held-out size ${held.length}`);
  assert.equal(tune.length + held.length, rows.length);
  for (const k of ["typo", "abbr", "followup", "behavioural", "role", "topic"]) assert.ok(rows.some((r) => r.kind === k), `kind ${k}`);
});

test("metric: a retriever returning nothing scores 0, one returning the gold chunks scores 1 (negative and positive control)", () => {
  const none = evaluate(KB_CHUNKS, rows, () => []);
  assert.equal(none.recall, 0);
  assert.equal(none.mrr, 0);
  const bySlug = (slug) => KB_CHUNKS.filter((c) => c.slug === slug);
  const oracle = evaluate(KB_CHUNKS, rows, (_c, turns) => bySlug(rows.find((r) => r.turns === turns).gold[0]).slice(0, 1));
  assert.equal(oracle.recall, 1);
  assert.equal(oracle.mrr, 1);
});

test("recall@6 is at least 0.95 on all, on the tune split and on the held-out split", () => {
  for (const [name, set] of [["all", rows], ["tune", tune], ["held", held]]) {
    const r = evaluate(KB_CHUNKS, set);
    const misses = r.per.filter((p) => !p.hit).map((p) => `${p.id}${isHeldOut(p) ? "H" : ""} ${JSON.stringify(p.turns)}`);
    assert.ok(r.recall >= 0.95, `${name} recall@6 ${r.recall.toFixed(4)} < 0.95; misses: ${misses.join(" | ")}`);
  }
});

test("MRR: at least 0.875 on all, 0.885 on tune, 0.82 on held-out (baseline was 0.80, 0.82 and 0.74)", () => {
  for (const [name, set, min] of [["all", rows, 0.875], ["tune", tune, 0.885], ["held", held, 0.82]]) {
    const m = evaluate(KB_CHUNKS, set).mrr;
    assert.ok(m >= min, `${name} MRR ${m.toFixed(4)} < ${min}`);
  }
});

test("fresh questions written after tuning (evals/retrieval-gold-fresh.jsonl): recall@6 at least 0.95, MRR at least 0.8", () => {
  const fresh = loadGold(FRESH_PATH);
  assert.ok(fresh.length >= 25, `${fresh.length}`);
  for (const r of fresh) for (const s of r.gold) assert.ok(slugs.has(s), `${r.id}: unknown slug ${s}`);
  const r = evaluate(KB_CHUNKS, fresh);
  assert.ok(r.recall >= 0.95, `fresh recall ${r.recall.toFixed(4)}: ${r.per.filter((p) => !p.hit).map((p) => p.id).join(",")}`);
  assert.ok(r.mrr >= 0.8, `fresh MRR ${r.mrr.toFixed(4)}`);
});

test("typo and abbreviation questions each reach recall@6 of 0.9 (a typo or CDC/k8s/dq must not lose the story)", () => {
  for (const kind of ["typo", "abbr", "followup"]) {
    const r = evaluate(KB_CHUNKS, rows.filter((x) => x.kind === kind));
    assert.ok(r.n >= 8, `${kind} n ${r.n}`);
    assert.ok(r.recall >= 0.9, `${kind} recall ${r.recall.toFixed(3)}: ${r.per.filter((p) => !p.hit).map((p) => p.id).join(",")}`);
  }
});

test("speed: p95 under 5 ms per query on the real KB over 1,000 queries", () => {
  retrieve(KB_CHUNKS, ["warm up the index"]);
  const l = latency(KB_CHUNKS, rows, 1000);
  assert.ok(l.p95 < 5, `p95 ${l.p95.toFixed(3)} ms (p50 ${l.p50.toFixed(3)}, max ${l.max.toFixed(3)})`);
});
