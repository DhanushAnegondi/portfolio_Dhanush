// CI-1: Turbopack rewrites `new URL(<literal>, import.meta.url)` into its own URL object, which node:fs
// rejects (ERR_INVALID_ARG_TYPE) during `GITHUB_DATA=fixture npm run build`. Plain node accepts the URL form,
// so the behaviour tests below cannot see the defect; the static scan is the guard that can.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getContributions } from '../../lib/github/contributions.js';
import { getRepos } from '../../lib/github/repos.js';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'lib', 'github');

test('no lib/github module builds a file path from new URL(..., import.meta.url)', () => {
  const offenders = [];
  for (const f of readdirSync(DIR).filter((n) => n.endsWith('.js'))) {
    const src = readFileSync(join(DIR, f), 'utf8');
    if (/new\s+URL\s*\([^)]*import\.meta\.url/.test(src)) offenders.push(f);
  }
  assert.deepEqual(offenders, []);
});

test('getContributions in fixture mode reads the calendar fixture', async () => {
  const r = await getContributions({ user: 'x', env: { GITHUB_DATA: 'fixture' } });
  assert.equal(r.ok, true);
  assert.equal(r.source, 'fixture');
  assert.ok(r.data.weeks.length > 0);
});

test('getRepos in fixture mode reads the repos fixture', async () => {
  const r = await getRepos({ user: 'x', env: { GITHUB_DATA: 'fixture' } });
  assert.equal(r.ok, true);
  assert.equal(r.source, 'fixture');
  assert.ok(Array.isArray(r.repos));
});
