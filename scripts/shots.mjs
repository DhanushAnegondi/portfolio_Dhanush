// node scripts/shots.mjs --route / --ticket <T> [--states extra.json] [--base URL] [--only name,name]
// Takes the 8 standard states plus the extras (scripts/shots.config.json entry for the route, then
// --states, a JSON array of {name, hover|focus, viewport, theme, motion}) with agent-browser into
// results/<ticket>/shots/<route>-<state>.png. Look at every shot before reporting.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { shotPlan } from "../lib/tooling/shotplan.js";
import * as browser from "../lib/tooling/browser.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const o = { route: "/", base: "http://localhost:3100", ticket: null, states: null, only: null };
const a = process.argv.slice(2);
for (let i = 0; i < a.length; i++) {
  const k = a[i];
  if (k === "--route") o.route = a[++i];
  else if (k === "--ticket") o.ticket = a[++i];
  else if (k === "--base") o.base = a[++i];
  else if (k === "--states") o.states = a[++i];
  else if (k === "--only") o.only = a[++i].split(",");
}
if (!o.ticket) {
  console.error("usage: node scripts/shots.mjs --route / --ticket <T> [--states extra.json] [--only a,b]");
  process.exit(2);
}
// Git Bash rewrites a bare `/` argument to a Git install path; read that as the root route.
if (/^[A-Za-z]:[\\/]/.test(o.route)) { console.error(`note: --route was rewritten by the shell to ${o.route}; using /. Set MSYS_NO_PATHCONV=1 or pass home.`); o.route = "/"; }
if (o.route === "home" || o.route === "") o.route = "/";
if (!o.route.startsWith("/")) o.route = "/" + o.route;
const cfg = JSON.parse(fs.readFileSync(path.join(root, "scripts", "shots.config.json"), "utf8"));
const entry = (cfg.routes || []).find((r) => r.route === o.route) || { route: o.route, states: [] };
const extra = o.states ? JSON.parse(fs.readFileSync(path.resolve(root, o.states), "utf8")) : [];
let plan = shotPlan({ route: o.route, states: [...(entry.states || []), ...extra] });
if (o.only) plan = plan.filter((p) => o.only.includes(p.name));
const dir = path.join(root, "results", o.ticket, "shots");
fs.mkdirSync(dir, { recursive: true });
const session = `shots-${o.ticket}`;
let failed = 0;
try {
  for (const p of plan) {
    const out = path.join(dir, p.file);
    try {
      browser.screenshot(session, p, o.base.replace(/\/$/, "") + p.route, out);
      console.log(`shot ${p.name} ${p.width}x${p.height} ${p.theme} ${p.motion} -> ${path.relative(root, out)}`);
    } catch (e) {
      failed++;
      console.error(`FAIL ${p.name}: ${e.message}`);
    }
  }
} finally {
  browser.close(session);
}
process.exit(failed ? 1 : 0);
