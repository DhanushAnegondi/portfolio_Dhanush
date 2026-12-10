// V27-F (V25-15): "Fetched <time>" is the time the cached fetch ran, not the render time. A memoising cache
// stub behaves like unstable_cache (first result kept, a throw stores nothing); the clock is a fake that
// moves forward between calls. Expected times are written as literals from the scenario, not recomputed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getRepos, buildNowData } from '../../lib/github/repos.js';
import { getContributions } from '../../lib/github/contributions.js';

const here = dirname(fileURLToPath(import.meta.url));
const fx = (n) => readFileSync(join(here, '..', 'fixtures', 'github', n), 'utf8');
const T_FETCH = Date.parse('2026-12-10T10:00:00Z');
const T_RENDER = Date.parse('2026-12-10T11:00:00Z');

const memoCache = () => {
  const store = new Map();
  return (fn, keys) => async (...a) => {
    const k = JSON.stringify(keys);
    if (!store.has(k)) store.set(k, await fn(...a));
    return store.get(k);
  };
};
const res = (body) => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => body, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });
const rows = [{ name: 'r', description: 'd', html_url: 'https://github.com/u/r', pushed_at: '2026-12-10T09:30:00Z', language: 'Python', fork: false, archived: false }];
const gql = { data: { user: { contributionsCollection: { contributionCalendar: { totalContributions: 1, weeks: [{ contributionDays: [{ date: '2026-12-09', contributionCount: 1, contributionLevel: 'FIRST_QUARTILE' }] }] } } } } };

test('repos: a cached row set fetched at 10:00 and rendered at 11:00 reports 10:00', async () => {
  const cache = memoCache();
  const f = async () => res(rows);
  const first = await getRepos({ user: 'u', env: {}, fetch: f, cache, now: () => T_FETCH });
  assert.equal(first.fetchedAt, '2026-12-10T10:00:00.000Z');
  let calls = 0;
  const g = async () => { calls++; return res(rows); };
  const later = await getRepos({ user: 'u', env: {}, fetch: g, cache, now: () => T_RENDER });
  assert.equal(calls, 0, 'served from the cache');
  assert.equal(later.fetchedAt, '2026-12-10T10:00:00.000Z');
});

test('contributions: a cached GraphQL result fetched at 10:00 and rendered at 11:00 reports 10:00', async () => {
  const cache = memoCache();
  const env = { GITHUB_TOKEN: 'ghp_notarealtoken' };
  await getContributions({ user: 'u', env, fetch: async () => res(gql), cache, now: () => T_FETCH });
  const later = await getContributions({ user: 'u', env, fetch: async () => { throw new Error('no network'); }, cache, now: () => T_RENDER });
  assert.equal(later.ok, true);
  assert.equal(later.fetchedAt, '2026-12-10T10:00:00.000Z');
});

test('contributions: the uncached HTML source was fetched during this render, so it reports now', async () => {
  const out = await getContributions({ user: 'u', env: {}, fetch: async () => res(fx('contrib-calendar.html')), now: () => T_RENDER });
  assert.equal(out.ok, true);
  assert.equal(out.fetchedAt, '2026-12-10T11:00:00.000Z');
});

test('buildNowData reports the older of the two fetch times', async () => {
  const cache = memoCache();
  const env = { GITHUB_TOKEN: 'ghp_notarealtoken' };
  const fetch = async (url) => (String(url).includes('graphql') ? res(gql) : res(rows));
  await getContributions({ user: 'u', env, fetch, cache, now: () => T_FETCH }); // calendar cached at 10:00
  const d = await buildNowData({ user: 'u', env, fetch, cache, now: () => T_RENDER }); // repos fetched fresh at 11:00
  assert.equal(d.fetchedAt, '2026-12-10T10:00:00.000Z');
});

test('fixture mode keeps its behaviour: fetchedAt is the clock', async () => {
  const d = await buildNowData({ user: 'u', env: { GITHUB_DATA: 'fixture' }, now: () => T_RENDER });
  assert.equal(d.fetchedAt, '2026-12-10T11:00:00.000Z');
});
