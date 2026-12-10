// First-load JS budget check (D31). Measures gzip bytes of each route's firstLoadChunkPaths
// from .next/diagnostics/route-bundle-stats.json (Next 16 prints no sizes).
// scripts/budget.json shape: { "floor": "<route shown for reference>", "routes": { "<route>": <max gzip bytes> } }.
// Gzip is zlib default level. "/" is capped at the measured no-regression value 221,375 B (V0a, level 9: 220,939 B; raw bytes identical, 709,549).
// Framework floor /_not-found measures 136,904 B at default level (V0a level 9: 136,624 B).
// V6a set the v3 cap (route "/" after the D72 swap; V24c lands it) with cap = floor + 92160 (90 KB) = 136,904 + 92,160 = 229,064 (V0a floor at the default gzip level this script measures with; level 9 gives 136,624; D31, D69).
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkIslands } from '../lib/tooling/island-markers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function sumRoute(stats, route, readFile) {
  const entry = stats.find((s) => s.route === route);
  if (!entry) throw new Error(`route ${route} not found in route-bundle-stats.json`);
  return entry.firstLoadChunkPaths.reduce((n, p) => n + gzipSync(readFile(p)).length, 0);
}

export function checkBudget(stats, budget, readFile) {
  const rows = [];
  const failures = [];
  const routes = [...new Set([budget.floor, ...Object.keys(budget.routes)])];
  for (const route of routes) {
    const cap = budget.routes[route] ?? null;
    let measured = null;
    try {
      measured = sumRoute(stats, route, readFile);
    } catch (e) {
      failures.push(e.message);
    }
    rows.push({ route, measured, cap });
    if (measured !== null && cap !== null && measured > cap) {
      failures.push(`${route}: measured ${measured} B over cap ${cap} B`);
    }
  }
  return { ok: failures.length === 0, rows, failures };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const stats = JSON.parse(readFileSync(path.join(root, '.next/diagnostics/route-bundle-stats.json'), 'utf8'));
  const budget = JSON.parse(readFileSync(path.join(root, 'scripts/budget.json'), 'utf8'));
  const { ok, rows, failures } = checkBudget(stats, budget, (p) => readFileSync(path.join(root, p)));
  console.log('route'.padEnd(16) + 'gzip B'.padStart(10) + 'cap B'.padStart(10));
  for (const r of rows) console.log(r.route.padEnd(16) + String(r.measured ?? 'MISSING').padStart(10) + String(r.cap ?? '-').padStart(10));
  if (!ok) {
    for (const f of failures) console.error('FAIL ' + f);
    process.exit(1);
  }
  const read = (p) => readFileSync(path.join(root, p));
  const isl = checkIslands(stats, budget.islands, read);
  for (const r of isl.skipped) console.log(`islands: route ${r} not in manifest, skipped`);
  if (!isl.ok) {
    if (isl.reason) console.error(`FAIL islands: ${isl.reason}`);
    for (const v of isl.violations) console.error(`FAIL island ${v.island} is in first-load JS of ${v.route}: ${v.chunk}`);
    process.exit(1);
  }
  console.log(`islands absent from first-load JS (${isl.checked.join(', ')})`);
  console.log('bundle budget ok');
}
