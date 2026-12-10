// node scripts/verify-ui.mjs tests/ui/<ticket>.checks.json [--base http://localhost:3100]
// Drives agent-browser to each state the checks file names, saves the raw capture to
// results/<ticket>/ui-capture-<state>.json, runs lib/tooling/checks.js on it, prints PASS/FAIL
// lines and exits 1 on any FAIL (or on a capture error). See .claude/skills/verify-ui/SKILL.md.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveStates } from "../lib/tooling/shotplan.js";
import { collectProbes, needsAxe, evaluateAll } from "../lib/tooling/checks.js";
import * as browser from "../lib/tooling/browser.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function args(argv) {
  const o = { base: "http://localhost:3100", file: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--base") o.base = argv[++i];
    else if (!o.file) o.file = argv[i];
  }
  return o;
}

async function main() {
  const { base, file } = args(process.argv.slice(2));
  if (!file) {
    console.error("usage: node scripts/verify-ui.mjs tests/ui/<ticket>.checks.json [--base URL]");
    return 2;
  }
  const spec = JSON.parse(fs.readFileSync(path.resolve(root, file), "utf8"));
  spec.states = resolveStates(spec.states);
  const ticket = spec.ticket || path.basename(file).split(".")[0];
  const outDir = path.join(root, "results", ticket);
  fs.mkdirSync(outDir, { recursive: true });
  const probes = collectProbes(spec);
  const axe = needsAxe(spec);
  const session = `verify-${ticket}`;
  const captures = {};
  try {
    for (const st of spec.states) {
      const url = base.replace(/\/$/, "") + (spec.route || "/");
      const cap = browser.capture(session, { url, viewport: st.viewport, theme: st.theme, motion: st.motion, probes, axe });
      captures[st.name] = cap;
      fs.writeFileSync(path.join(outDir, `ui-capture-${st.name}.json`), JSON.stringify(cap, null, 2));
    }
  } catch (e) {
    console.error(`FAIL capture: ${e.message}`);
    return 1;
  } finally {
    browser.close(session);
  }
  const results = evaluateAll(spec, captures);
  for (const r of results) console.log(`${r.pass ? "PASS" : "FAIL"} [${r.state}] ${r.id} (${r.kind}): ${r.reason}`);
  const failed = results.filter((r) => !r.pass).length;
  console.log(`${results.length - failed} passed, ${failed} failed (${ticket})`);
  return failed ? 1 : 0;
}

process.exit(await main());
