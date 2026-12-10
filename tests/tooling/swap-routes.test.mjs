import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// V24a-2b (D72): after the route swap the v3 home is "/" and the dev-only probe is "/probe".
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(path.join(root, p), 'utf8');

test('budget.json: no "/v3" route row, "/" keeps its cap, islands.routes is exactly ["/"]', () => {
  const budget = JSON.parse(read('scripts/budget.json'));
  assert.equal(Object.hasOwn(budget.routes, '/v3'), false);
  assert.equal(budget.routes['/'], 230145);
  assert.deepEqual(budget.islands.routes, ['/']);
});

test('font-metrics.mjs opens the dev server home "/", not /v3', () => {
  const src = read('scripts/font-metrics.mjs');
  assert.ok(src.includes('["open", `${base}/`]'), 'open call must target `${base}/`');
  assert.equal(/\$\{base\}\/v3/.test(src), false);
});

test('shared scripts and agent docs name no /v3 route (D72)', () => {
  for (const f of ['scripts/check-bundle.mjs', 'scripts/font-metrics.mjs', 'scripts/verify-ui.mjs', 'scripts/shots.mjs',
    '.claude/skills/verify-ui/SKILL.md', '.claude/skills/portfolio-design/SKILL.md', '.claude/agents/frontend-builder.md']) {
    const hits = read(f).match(/(?<![\w(.-])\/v3(?![\w.-])/g) ?? [];
    assert.deepEqual(hits, [], `${f} still names /v3`);
  }
});
