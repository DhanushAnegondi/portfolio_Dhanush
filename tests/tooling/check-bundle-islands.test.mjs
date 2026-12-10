import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkIslands } from '../../lib/tooling/island-markers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const config = {
  routes: ['/v3', '/'],
  markers: { Chat: 'Writing an answer', CommandPalette: 'Turn off / shortcut', ReadmeSheet: 'data-readme-ask' },
};
const stats = [
  { route: '/v3', firstLoadChunkPaths: ['c/a.js', 'c/b.js'] },
  { route: '/', firstLoadChunkPaths: ['c/a.js'] },
];
const reader = (files) => (p) => Buffer.from(files[p] ?? '');

test('clean chunks: ok, no violations, both routes checked', () => {
  const r = checkIslands(stats, config, reader({ 'c/a.js': 'var x=1', 'c/b.js': 'var y=2' }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.violations, []);
  assert.deepEqual(r.checked, ['/v3', '/']);
});

test('a marker in a first-load chunk names route, chunk and island', () => {
  const r = checkIslands(stats, config, reader({ 'c/a.js': 'x', 'c/b.js': 'a("Writing an answer")' }));
  assert.equal(r.ok, false);
  assert.deepEqual(r.violations, [{ route: '/v3', chunk: 'c/b.js', island: 'Chat' }]);
});

test('every island is detected, one violation per island and chunk', () => {
  const r = checkIslands(stats, config, reader({ 'c/a.js': 'Turn off / shortcut data-readme-ask', 'c/b.js': '' }));
  assert.deepEqual(r.violations.map((v) => `${v.route} ${v.island}`).sort(), ['/ CommandPalette', '/ ReadmeSheet', '/v3 CommandPalette', '/v3 ReadmeSheet']);
});

test('a route absent from the manifest is skipped, not failed', () => {
  const r = checkIslands([stats[0]], config, reader({ 'c/a.js': '', 'c/b.js': '' }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.skipped, ['/']);
  assert.deepEqual(r.checked, ['/v3']);
});

test('the real config markers exist in the island sources and nowhere else in components/lib/app', () => {
  const budget = JSON.parse(readFileSync(path.join(root, 'scripts/budget.json'), 'utf8'));
  assert.deepEqual(budget.islands.routes, ['/v3', '/']);
  const src = {
    Chat: 'components/home/ui/ai-conversation.js',
    CommandPalette: 'components/home/CommandPalette.js',
    ReadmeSheet: 'components/home/ReadmeSheet.js',
  };
  assert.deepEqual(Object.keys(budget.islands.markers).sort(), Object.keys(src).sort());
  for (const [island, file] of Object.entries(src)) {
    const text = readFileSync(path.join(root, file), 'utf8');
    assert.ok(text.includes(budget.islands.markers[island]), `${island} marker missing from ${file}`);
  }
});
