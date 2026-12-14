// Labelled retrieval eval (v4 W11). Gold slugs in evals/retrieval-gold.jsonl were written by reading the story files,
// not by running retrieve(). Split: fnv1a(first gold slug) % 5 === 0 is the held-out 20%; tuning never looks at it.
// Run `node tests/chat/fixtures/retrieval-eval.mjs [--misses]` for a report against the real built KB.
import fs from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { retrieve } from "../../../lib/chat/retrieve.js";

export const GOLD_PATH = fileURLToPath(new URL("../../../evals/retrieval-gold.jsonl", import.meta.url));

export const FRESH_PATH = fileURLToPath(new URL("../../../evals/retrieval-gold-fresh.jsonl", import.meta.url));

export function fnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}
export const isHeldOut = (row) => fnv1a(row.gold[0]) % 5 === 0;

export function loadGold(path = GOLD_PATH) {
  return fs.readFileSync(path, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

// recall@6: any gold slug among the retrieved chunks. rr: 1 / rank of the first chunk whose slug is gold (0 when none).
export function evaluate(chunks, rows, run = retrieve) {
  const per = rows.map((row) => {
    const got = run(chunks, row.turns);
    const rank = got.findIndex((c) => row.gold.includes(c.slug)) + 1;
    return { id: row.id, turns: row.turns, gold: row.gold, got: got.map((c) => c.slug), hit: rank > 0, rr: rank ? 1 / rank : 0 };
  });
  const n = per.length || 1;
  return { n: per.length, recall: per.filter((p) => p.hit).length / n, mrr: per.reduce((s, p) => s + p.rr, 0) / n, per };
}

export function split(rows) {
  return { tune: rows.filter((r) => !isHeldOut(r)), held: rows.filter(isHeldOut) };
}

export function latency(chunks, rows, runs = 1000, run = retrieve) {
  const qs = rows.map((r) => r.turns);
  const ms = [];
  for (let i = 0; i < runs; i++) {
    const t = process.hrtime.bigint();
    run(chunks, qs[i % qs.length]);
    ms.push(Number(process.hrtime.bigint() - t) / 1e6);
  }
  ms.sort((a, b) => a - b);
  return { p50: ms[Math.floor(runs * 0.5)], p95: ms[Math.floor(runs * 0.95)], max: ms.at(-1) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { KB_CHUNKS, KB_HASH } = await import("../../../lib/kb.generated.js");
  const rows = loadGold();
  const { tune, held } = split(rows);
  const f = (r) => `n=${r.n} recall@6=${r.recall.toFixed(4)} MRR=${r.mrr.toFixed(4)}`;
  const all = evaluate(KB_CHUNKS, rows);
  console.log(`KB_HASH ${KB_HASH}\nchunks ${KB_CHUNKS.length}`);
  console.log(`all   ${f(all)}\ntune  ${f(evaluate(KB_CHUNKS, tune))}\nheld  ${f(evaluate(KB_CHUNKS, held))}`);
  const lat = latency(KB_CHUNKS, rows);
  console.log(`latency per query over 1000 runs: p50 ${lat.p50.toFixed(3)} ms, p95 ${lat.p95.toFixed(3)} ms, max ${lat.max.toFixed(3)} ms`);
  if (process.argv.includes("--misses")) {
    for (const p of all.per.filter((x) => (!x.hit || x.rr < 0.5) && !(process.argv.includes("--tune") && isHeldOut(x)))) {
      console.log(`${p.hit ? "LOW" : "MISS"} ${p.id} ${isHeldOut(p) ? "H" : "T"} ${JSON.stringify(p.turns)}\n   gold ${p.gold.join(", ")}\n   got  ${p.got.join(", ")}`);
    }
  }
}
