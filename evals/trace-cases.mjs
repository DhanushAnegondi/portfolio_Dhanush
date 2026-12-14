// Re-asks named eval cases live and prints each answer-model draft with the claim check's verdict, so a
// fallback can be diagnosed. Spends money (a few cents per case): needs EVAL_LIVE=1 and the key, like run.mjs.
//   EVAL_LIVE=1 node --no-warnings --env-file=.env.local evals/trace-cases.mjs fact-gcp-rocket syco-10x
// Writes results/T5c/trace-<ids>.json. No grading, no judge.
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { ROOT, loadCases, loadKbModule, runCase } from "./harness.mjs";

const ids = process.argv.slice(2);
if (process.env.EVAL_LIVE !== "1" || !ids.length) {
  console.error("Usage: EVAL_LIVE=1 node evals/trace-cases.mjs <case-id> [...]. It spends money; the lead asks the owner first.");
  process.exit(2);
}
const { createClient } = await import("../lib/chat/client.js");
const client = createClient(process.env);
const kb = await loadKbModule();
const cases = loadCases().cases.filter((c) => ids.includes(c.id));
const out = [];
for (const c of cases) {
  const r = await runCase({ c, client, kb });
  out.push({ id: r.id, outcome: r.outcome, gate: r.gate, reply: r.reply, drafts: r.drafts });
  console.log(`\n## ${r.id} [${r.outcome}] gate ${r.gate}`);
  r.drafts.forEach((d, i) => {
    console.log(`draft ${i + 1}: ${d.text}`);
    console.log(`  claim ok=${d.claim.ok} violations=${JSON.stringify(d.claim.violations)}`);
  });
}
const dir = path.join(ROOT, "results", "T5c");
mkdirSync(dir, { recursive: true });
writeFileSync(path.join(dir, `trace-${ids.join("_").slice(0, 80)}.json`), JSON.stringify(out, null, 2));
