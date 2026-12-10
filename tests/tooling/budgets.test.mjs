import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sumRoute, checkBudget } from '../../scripts/check-bundle.mjs';
import { PATTERNS, scanText, scanDir } from '../../scripts/check-static-secrets.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// Route entries shaped like a real .next/diagnostics/route-bundle-stats.json capture.
const stats = [
  { route: '/', firstLoadUncompressedJsBytes: 709549, firstLoadChunkPaths: ['.next/static/chunks/a.js', '.next/static/chunks/b.js', '.next/static/chunks/c.js'] },
  { route: '/_not-found', firstLoadUncompressedJsBytes: 458701, firstLoadChunkPaths: ['.next/static/chunks/a.js'] },
];
const files = {
  '.next/static/chunks/a.js': Buffer.alloc(0),
  '.next/static/chunks/b.js': Buffer.alloc(0),
  '.next/static/chunks/c.js': Buffer.from('console.log("x".repeat(5000));'.repeat(50)),
};
const read = (p) => files[p];

test('sumRoute: known chunk set gives known gzip sum', () => {
  // Hand-derived: gzip of an empty buffer is 20 bytes (10 header + 2 empty deflate block + 8 trailer).
  assert.equal(sumRoute(stats, '/_not-found', read), 20);
  const expected = 20 + 20 + gzipSync(files['.next/static/chunks/c.js']).length;
  assert.equal(sumRoute(stats, '/', read), expected);
});

test('sumRoute: missing route throws naming it', () => {
  assert.throws(() => sumRoute(stats, '/v3', read), /\/v3/);
});

test('checkBudget: over cap fails with route, measured and cap; under cap passes', () => {
  const measured = sumRoute(stats, '/', read);
  const bad = checkBudget(stats, { floor: '/_not-found', routes: { '/': measured - 1 } }, read);
  assert.equal(bad.ok, false);
  assert.match(bad.failures[0], new RegExp(`/.*${measured}.*${measured - 1}`));
  const good = checkBudget(stats, { floor: '/_not-found', routes: { '/': measured } }, read);
  assert.equal(good.ok, true);
  assert.equal(good.rows.length, 2);
});

test('checkBudget: budget route absent from stats fails loudly', () => {
  const r = checkBudget(stats, { floor: '/_not-found', routes: { '/v3': 100 } }, read);
  assert.equal(r.ok, false);
  assert.match(r.failures.join('\n'), /\/v3/);
});

const fakeKey = 'sk-ant-' + 'x'.repeat(20);
const fakePat = 'ghp_' + 'y'.repeat(20);
const fakeFine = 'github_pat_' + 'z'.repeat(20);

test('scanText flags sk-ant-, ghp_ and github_pat_ and passes clean text', () => {
  assert.deepEqual(scanText(`var k="${fakeKey}"`, PATTERNS), ['sk-ant']);
  assert.deepEqual(scanText(`var k="${fakePat}"`, PATTERNS), ['ghp']);
  assert.deepEqual(scanText(`var k="${fakeFine}"`, PATTERNS), ['github_pat']);
  assert.deepEqual(scanText('const ask = "ant-farm sk ant"; // nothing here', PATTERNS), []);
});

function tree(content) {
  const dir = mkdtempSync(path.join(tmpdir(), 'v5a-'));
  mkdirSync(path.join(dir, 'chunks'), { recursive: true });
  writeFileSync(path.join(dir, 'chunks', 'one.js'), content);
  return dir;
}

test('scanDir: planted key flagged by file and pattern name; clean tree passes', () => {
  const dir = tree(`x=1;var k="${fakeKey}";`);
  try {
    const hits = scanDir(dir, {});
    assert.equal(hits.length, 1);
    assert.equal(hits[0].pattern, 'sk-ant');
    assert.match(hits[0].file, /one\.js$/);
    assert.ok(!JSON.stringify(hits).includes(fakeKey));
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const clean = tree('x=1;console.log("hello");');
  try { assert.deepEqual(scanDir(clean, {}), []); } finally { rmSync(clean, { recursive: true, force: true }); }
});

test('scanDir: env var value flagged; short values ignored', () => {
  const secret = 'not-a-pattern-' + 'q'.repeat(12);
  const dir = tree(`var v="${secret}";var s="short";`);
  try {
    const hits = scanDir(dir, { UPSTASH_REDIS_REST_TOKEN: secret, ALLOWED_ORIGINS: 'short' });
    assert.deepEqual(hits.map((h) => h.pattern), ['env:UPSTASH_REDIS_REST_TOKEN']);
    assert.ok(!JSON.stringify(hits).includes(secret));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('CLI: never prints the secret value, exits 1 on hit and on missing dir', () => {
  const dir = tree(`var k="${fakeKey}";`);
  try {
    const r = spawnSync(process.execPath, [path.join(root, 'scripts/check-static-secrets.mjs'), dir], {
      encoding: 'utf8', env: { ...process.env, GITHUB_TOKEN: 'envvalue-' + 'w'.repeat(12) },
    });
    assert.equal(r.status, 1);
    assert.match(r.stdout + r.stderr, /one\.js/);
    assert.ok(!(r.stdout + r.stderr).includes(fakeKey));
    const missing = spawnSync(process.execPath, [path.join(root, 'scripts/check-static-secrets.mjs'), path.join(dir, 'nope')], { encoding: 'utf8' });
    assert.equal(missing.status, 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
