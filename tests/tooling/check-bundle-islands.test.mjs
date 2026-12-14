import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkIslands } from '../../lib/tooling/island-markers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const config = {
  routes: ['/a', '/'],
  markers: { Chat: 'Writing the answer', CommandPalette: 'Turn off / shortcut', ReadmeSheet: 'data-readme-ask' },
};
const stats = [
  { route: '/a', firstLoadChunkPaths: ['c/a.js', 'c/b.js'] },
  { route: '/', firstLoadChunkPaths: ['c/a.js'] },
];
const reader = (files) => (p) => Buffer.from(files[p] ?? '');

test('clean chunks: ok, no violations, both routes checked', () => {
  const r = checkIslands(stats, config, reader({ 'c/a.js': 'var x=1', 'c/b.js': 'var y=2' }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.violations, []);
  assert.deepEqual(r.checked, ['/a', '/']);
});

test('a marker in a first-load chunk names route, chunk and island', () => {
  const r = checkIslands(stats, config, reader({ 'c/a.js': 'x', 'c/b.js': 'a("Writing the answer")' }));
  assert.equal(r.ok, false);
  assert.deepEqual(r.violations, [{ route: '/a', chunk: 'c/b.js', island: 'Chat' }]);
});

test('every island is detected, one violation per island and chunk', () => {
  const r = checkIslands(stats, config, reader({ 'c/a.js': 'Turn off / shortcut data-readme-ask', 'c/b.js': '' }));
  assert.deepEqual(r.violations.map((v) => `${v.route} ${v.island}`).sort(), ['/ CommandPalette', '/ ReadmeSheet', '/a CommandPalette', '/a ReadmeSheet']);
});

test('a route absent from the manifest is skipped, not failed', () => {
  const r = checkIslands([stats[0]], config, reader({ 'c/a.js': '', 'c/b.js': '' }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.skipped, ['/']);
  assert.deepEqual(r.checked, ['/a']);
});

test('every configured route absent from the manifest: ok is false with a reason (nothing was checked)', () => {
  const r = checkIslands([{ route: '/other', firstLoadChunkPaths: ['c/a.js'] }], config, reader({ 'c/a.js': '' }));
  assert.equal(r.ok, false);
  assert.deepEqual(r.checked, []);
  assert.deepEqual(r.skipped, ['/a', '/']);
  assert.match(r.reason, /no configured route/i);
});

test('an empty manifest checks nothing and fails', () => {
  const r = checkIslands([], config, reader({}));
  assert.equal(r.ok, false);
  assert.deepEqual(r.checked, []);
});

function sourceFiles(dir, out = []) {
  for (const e of readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) sourceFiles(rel, out);
    else if (/\.(js|mjs|jsx)$/.test(e.name) && !/\.test\./.test(e.name)) out.push(rel);
  }
  return out;
}

test('the real config markers exist in the island sources and nowhere else in components/lib/app', () => {
  const budget = JSON.parse(readFileSync(path.join(root, 'scripts/budget.json'), 'utf8'));
  assert.deepEqual(budget.islands.routes, ['/']);
  const src = {
    // v4: the step caption lives in lib/chat-ui/progress.js (stepLabel), reached only through Chat.js and the chat island
    Chat: 'lib/chat-ui/progress.js',
    CommandPalette: 'components/home/CommandPalette.js',
    ReadmeSheet: 'components/home/ReadmeSheet.js',
  };
  assert.deepEqual(Object.keys(budget.islands.markers).sort(), Object.keys(src).sort());
  for (const [island, file] of Object.entries(src)) {
    const text = readFileSync(path.join(root, file), 'utf8');
    assert.ok(text.includes(budget.islands.markers[island]), `${island} marker missing from ${file}`);
  }
  const files = ['components', 'lib', 'app'].flatMap((d) => sourceFiles(d)).filter((f) => f !== 'lib/tooling/island-markers.js');
  assert.ok(files.length > 20, `walk found only ${files.length} files`);
  for (const [island, marker] of Object.entries(budget.islands.markers)) {
    const hits = files.filter((f) => readFileSync(path.join(root, f), 'utf8').includes(marker));
    assert.deepEqual(hits, [src[island]], `${island} marker "${marker}" must live only in ${src[island]}`);
  }
});
