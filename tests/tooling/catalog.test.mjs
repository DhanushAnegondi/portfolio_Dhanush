// Every tracked test file has a CATALOG row; every row that names a test path points at a tracked file.
// The file set comes from `git ls-files`, so untracked local files neither need nor satisfy a row.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

function tracked() {
  try {
    const out = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    return out.split('\0').filter(Boolean).map((p) => p.replaceAll('\\', '/'));
  } catch (e) {
    assert.fail(`git ls-files failed (git missing or not a repo): ${e.message}`);
  }
}

const isTestFile = (p) =>
  /^tests\/.*\.test\.mjs$/.test(p) ||
  /^tests\/ui\/[^/]+\.checks\.json$/.test(p) ||
  /^tests\/ui\/interact\/[^/]+\.mjs$/.test(p) ||
  /^tests\/logos\/[^/]+\.live\.mjs$/.test(p);

const files = tracked();
const testFiles = files.filter(isTestFile).sort();
const catalog = readFileSync(resolve(root, 'tests/CATALOG.md'), 'utf8');
const lines = catalog.split('\n');

// Same match as the V26 structure check: basename, not part of a longer word or path segment.
const hasRow = (file) => {
  const name = basename(file).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\w.-])${name}(?![\\w-])`).test(catalog);
};

test('git is available and the test file set is not empty', () => {
  assert.ok(testFiles.length > 50, `only ${testFiles.length} tracked test files found`);
});

test('every tracked test file has a CATALOG row', () => {
  const missing = testFiles.filter((f) => !hasRow(f));
  assert.deepEqual(missing, [], `tracked test files with no row in tests/CATALOG.md:\n${missing.join('\n')}`);
});

test('every CATALOG row that names a test path points at a tracked file, unless retired', () => {
  const set = new Set(files);
  const re = /tests\/[\w./-]+?(?:\.test\.mjs|\.checks\.json|\.live\.mjs|\/interact\/[\w.-]+\.mjs)(?![\w-])/g;
  const dangling = [];
  for (const line of lines) {
    if (!line.startsWith('|') || /retired/i.test(line)) continue;
    for (const m of line.match(re) ?? []) if (!set.has(m)) dangling.push(`${m}  <- ${line.slice(0, 80)}`);
  }
  assert.deepEqual(dangling, [], `CATALOG rows naming a path that is not tracked:\n${dangling.join('\n')}`);
});
