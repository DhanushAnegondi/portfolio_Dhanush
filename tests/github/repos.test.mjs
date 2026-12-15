// V17b: active repos for the Now section. Real inputs: tests/fixtures/github/repos-live.json is a live
// capture of the public REST list (see repos-live.md). Expected values below were derived by hand from
// that file and from the spec (7 days, no forks, no archived, max 8), never from the code under test.
// Banned names are never written here: fixtures use {{BANNED_n}} and variants are built at test time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getRepos, selectRepos, isBannedText, buildNowData } from '../../lib/github/repos.js';
import { BANNED_TOKENS, BANNED_NAMES, RETIRED_NAMES, KB_BANNED_NAMES, fillBanned } from '../../lib/chat/banned.js';

const here = dirname(fileURLToPath(import.meta.url));
const fx = (n) => readFileSync(join(here, '..', 'fixtures', 'github', n), 'utf8');
const LIVE = JSON.parse(fx('repos-live.json'));
const BANNED_ROWS = JSON.parse(fillBanned(fx('repos-banned.json')));

const DAY = 86400000;
const NOW = Date.parse('2026-12-09T12:00:00Z');
const iso = (t) => new Date(t).toISOString();
const row = (over = {}) => ({
  name: 'r', description: 'd', html_url: 'https://github.com/u/r', pushed_at: iso(NOW - DAY),
  language: 'Python', fork: false, archived: false, ...over,
});

const res = (status, body, headers = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (k) => headers[k.toLowerCase()] ?? null },
  json: async () => body,
  text: async () => JSON.stringify(body),
});
// Never answers until the injected AbortSignal fires, like a hung socket. A real hung socket keeps
// the event loop alive; AbortSignal.timeout's own timer is unref'd, so the fake holds a ref'd guard
// until abort. Without it Node 22 sees an empty loop and cancels the test ("Promise resolution is
// still pending but the event loop has already resolved"), taking every later test in the file with it.
const hang = (init) =>
  new Promise((_, rej) => {
    const guard = setInterval(() => {}, 1000);
    const done = () => { clearInterval(guard); rej(init.signal.reason); };
    if (init.signal.aborted) return done();
    init.signal.addEventListener('abort', done, { once: true });
  });
const okFetch = (rows) => async () => res(200, rows);
const PROD = { NODE_ENV: 'production' };
const BUILD = { NODE_ENV: 'production', NEXT_PHASE: 'phase-production-build' };
const run = (fetch, env = {}, extra = {}) => getRepos({ user: 'u', env, fetch, now: () => NOW, ...extra });

// ---- window -----------------------------------------------------------------------------------
test('7-day window: exactly 7 days is in, one second older is out', () => {
  const rows = [
    row({ name: 'edge-in', pushed_at: iso(NOW - 7 * DAY) }),
    row({ name: 'edge-out', pushed_at: iso(NOW - 7 * DAY - 1000) }),
    row({ name: 'fresh', pushed_at: iso(NOW - 1000) }),
    row({ name: 'eight-days', pushed_at: iso(NOW - 8 * DAY) }),
  ];
  assert.deepEqual(selectRepos(rows, NOW).map((r) => r.name), ['fresh', 'edge-in']);
});

test('forks and archived repos are out, everything else mapped to the card shape', () => {
  const rows = [
    row({ name: 'fork', fork: true }),
    row({ name: 'arch', archived: true }),
    row({ name: 'keep', description: null, language: null, html_url: 'https://github.com/u/keep', pushed_at: '2026-12-09T10:00:00Z' }),
  ];
  assert.deepEqual(selectRepos(rows, NOW), [
    { name: 'keep', description: null, url: 'https://github.com/u/keep', pushedAt: '2026-12-09T10:00:00Z', language: null },
  ]);
});

test('max 8, newest first, whatever order the API returned', () => {
  const rows = Array.from({ length: 12 }, (_, i) => row({ name: `r${i}`, pushed_at: iso(NOW - (i + 1) * 3600000) }));
  const out = selectRepos([...rows].reverse(), NOW);
  assert.equal(out.length, 8);
  assert.deepEqual(out.map((r) => r.name), ['r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7']);
});

// ---- banned names -----------------------------------------------------------------------------
test('fixture rows with a banned placeholder in name or description are dropped, clean rows kept', () => {
  const out = selectRepos(BANNED_ROWS, NOW).map((r) => r.name);
  assert.deepEqual(out, BANNED_ROWS.filter((r) => r._expect === 'keep').map((r) => r.name));
  assert.equal(out.length, 2);
});

const splitWords = (n) => n.split(/ +|(?<=[a-z])(?=[A-Z])/);
function variantsOf(name) {
  const w = splitWords(name);
  return {
    plain: name, lower: name.toLowerCase(), upper: name.toUpperCase(),
    space: w.join(' '), underscore: w.join('_'), hyphen: w.join('-'), camel: w.join(''),
    spaceLower: w.join(' ').toLowerCase(), hyphenLower: w.join('-').toLowerCase(), underscoreUpper: w.join('_').toUpperCase(),
  };
}
const ALL_NAMES = [...BANNED_TOKENS, ...RETIRED_NAMES, ...KB_BANNED_NAMES];

test('every banned name is dropped in plain, lower, upper, space, underscore, hyphen and camel forms, in name and description', () => {
  for (const n of ALL_NAMES) {
    for (const [form, v] of Object.entries(variantsOf(n))) {
      assert.equal(isBannedText(`my-${v}-x`), true, `${form} in a name`);
      assert.equal(isBannedText(`Pipeline for ${v} data`), true, `${form} in a description`);
      const out = selectRepos([row({ name: `x${v}` }), row({ name: 'clean', description: `uses ${v}` })], NOW);
      assert.equal(out.length, 0, `${form} dropped end to end`);
    }
  }
});

test('look-alikes of banned names are kept (one letter short, one letter inserted)', () => {
  // atomic names only (W20): a compound name minus one letter still contains its banned short form as a whole word,
  // so tokens that contain another BANNED_TOKENS entry as a whole word are left out of this loop.
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const atomic = BANNED_TOKENS.filter((n) => !BANNED_TOKENS.some((o) => o !== n && new RegExp(`\\b${esc(o)}\\b`, 'i').test(n)));
  assert.ok(atomic.length >= 4 && atomic.length < BANNED_TOKENS.length, 'the atomic filter keeps most tokens and drops the compound');
  for (const n of atomic) {
    const short = n.slice(0, -1);
    // a 3-letter acronym with a letter appended at index 3 still contains the acronym, so the insertion point stays inside the token
    const at = Math.min(3, n.length - 1);
    const inserted = n.slice(0, at) + 'q' + n.slice(at);
    for (const v of [short, inserted, short.toLowerCase(), inserted.replace(/ /g, '-')]) {
      assert.equal(isBannedText(v), false, `look-alike kept: ${v.length} chars`);
    }
  }
});

test('false positives: every name and description in the live capture passes the matcher (hand-scanned count 0)', () => {
  const hits = LIVE.filter((r) => isBannedText(r.name) || isBannedText(r.description || ''));
  assert.equal(hits.length, 0);
});

// ---- evasion shapes (V17b-1): built at test time from lib/chat/banned.js, never written out ---------
const ZWJ = '\u200d', ZWSP = '\u200b', SHY = '\u00ad', NBSP = '\u00a0';
const full = (s) => s.replace(/[\x21-\x7e]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0));
const inside = (w, ch) => w[0] + ch + w.slice(1);
function evasions(name) {
  const w = splitWords(name);
  const mixed = w.map((x, i) => x + (i < w.length - 1 ? ['_', '-', '.', ' '][i % 4] : '')).join('');
  return {
    dotted: w.join('.'), doubleUnderscore: w.join('__'), mixedSeparators: mixed, slash: w.join('/'),
    nbsp: w.join(NBSP), softHyphen: w.join(SHY), plus: w.join('+'),
    zwj: inside(name, ZWJ), zwsp: inside(name, ZWSP), zwjBetween: w.join(ZWJ), zwspBetween: w.join(ZWSP),
    softHyphenInside: inside(name, SHY),
    fullwidth: full(name), fullwidthLower: full(name.toLowerCase()), fullwidthUnderscore: full(w.join('_')),
  };
}

test('every blocked name in every evasion shape is dropped, in the repo name and in the description', () => {
  const names = [...new Set([...ALL_NAMES, ...BANNED_NAMES])];
  assert.ok(names.length >= 10);
  for (const n of names) {
    for (const [shape, v] of Object.entries(evasions(n))) {
      assert.equal(isBannedText(`my-${v}-x`), true, `${shape} in a name`);
      assert.equal(isBannedText(`Pipeline for ${v} data`), true, `${shape} in a description`);
      assert.equal(selectRepos([row({ name: `x${v}` })], NOW).length, 0, `${shape} name dropped end to end`);
      assert.equal(selectRepos([row({ name: 'clean', description: `uses ${v}` })], NOW).length, 0, `${shape} description dropped end to end`);
    }
  }
});

test('the zero-width and fullwidth shapes really differ from the plain name (the test inputs are not no-ops)', () => {
  const n = BANNED_TOKENS[0];
  const e = evasions(n);
  for (const k of ['zwj', 'zwsp', 'softHyphenInside', 'fullwidth']) assert.notEqual(e[k].toLowerCase(), n.toLowerCase(), k);
  assert.equal(e.zwj.includes(n), false);
});

test('false positives: all live-capture repos survive the filter (0 drops)', () => {
  // selectRepos caps at 8, so count the filter's own drops row by row
  const drops = LIVE.filter((r) => isBannedText(r.name) || isBannedText(r.description));
  assert.equal(LIVE.length, 29);
  assert.equal(drops.length, 0);
});

// ---- live capture, fake clock -----------------------------------------------------------------
test('live capture at a fake clock: the 5 repos pushed within 7 days of 2026-12-09T20:00Z, newest first', async () => {
  const now = Date.parse('2026-12-09T20:00:00Z');
  const out = await getRepos({ user: 'u', env: {}, fetch: okFetch(LIVE), now: () => now });
  assert.equal(out.ok, true);
  assert.deepEqual(out.repos.map((r) => r.name), [
    'portfolio_Dhanush', 'lakehouse-from-scratch', 'Unishare_asc', 'blogsite', 'System-Design-DE',
  ]);
  assert.equal(out.repos[2].language, 'JavaScript');
  assert.equal(out.repos[1].description, null);
  assert.equal(out.repos[0].url, 'https://github.com/DhanushAnegondi/portfolio_Dhanush');
});

// ---- request shape, token ---------------------------------------------------------------------
test('request: REST list URL, token only in the authorization header and only when set', async () => {
  const seen = [];
  const f = async (url, init) => (seen.push({ url, init }), res(200, []));
  await run(f, {});
  await run(f, { GITHUB_TOKEN: 'tok_test_123' });
  assert.equal(seen[0].url, 'https://api.github.com/users/u/repos?sort=pushed&per_page=100');
  assert.equal(seen[0].init.headers.authorization, undefined);
  assert.equal(seen[1].init.headers.authorization, 'Bearer tok_test_123');
  assert.equal(JSON.stringify({ ...seen[1].init, headers: { ...seen[1].init.headers, authorization: '' } }).includes('tok_test_123'), false);
});

// ---- failure modes ----------------------------------------------------------------------------
const FAILS = {
  'HTTP 500': () => async () => res(500, {}),
  'rate limit header': () => async () => res(200, [], { 'x-ratelimit-remaining': '0' }),
  'HTTP 403': () => async () => res(403, {}),
  'network error': () => async () => { throw new TypeError('fetch failed'); },
  'not an array': () => async () => res(200, { message: 'weird' }),
};

for (const [label, mk] of Object.entries(FAILS)) {
  test(`failure (${label}): throws in production runtime, token never in the message`, async () => {
    await assert.rejects(run(mk(), { ...PROD, GITHUB_TOKEN: 'tok_test_123' }), (e) => {
      assert.equal(e.message.includes('tok_test_123'), false);
      return e instanceof Error && /repos/i.test(e.message);
    });
  });
  test(`failure (${label}): returns the recent-work fallback at build`, async () => {
    const out = await run(mk(), BUILD);
    assert.equal(out.ok, false);
    assert.equal(out.fallback, 'recent-work');
  });
}

test('failure (timeout): a hung fetch is aborted, throws at runtime and falls back at build', async () => {
  await assert.rejects(run((u, init) => hang(init), PROD, { timeoutMs: 20 }));
  const out = await run((u, init) => hang(init), BUILD, { timeoutMs: 20 });
  assert.equal(out.fallback, 'recent-work');
});

test('a successful fetch with nothing recent is ok with an empty list, not a failure', async () => {
  const out = await run(okFetch([row({ pushed_at: iso(NOW - 30 * DAY) })]), PROD);
  assert.deepEqual(out, { ok: true, source: 'rest', repos: [], fetchedAt: '2026-12-09T12:00:00.000Z' });
});

// ---- GITHUB_DATA ------------------------------------------------------------------------------
test('GITHUB_DATA=fail never fetches: throws at runtime, fallback at build', async () => {
  const never = async () => assert.fail('fetched');
  await assert.rejects(run(never, { ...PROD, GITHUB_DATA: 'fail' }));
  assert.equal((await run(never, { ...BUILD, GITHUB_DATA: 'fail' })).fallback, 'recent-work');
});

test('GITHUB_DATA=fixture reads the live capture with no network', async () => {
  const never = async () => assert.fail('fetched');
  const now = Date.parse('2026-12-09T20:00:00Z');
  const out = await getRepos({ user: 'u', env: { GITHUB_DATA: 'fixture' }, fetch: never, now: () => now });
  assert.equal(out.source, 'fixture');
  assert.equal(out.repos.length, 5);
});

// ---- cache contract ---------------------------------------------------------------------------
test('the REST call goes through the injected cache with a 900s revalidate (D20)', async () => {
  const calls = [];
  const cache = (fn, key, opts) => (calls.push({ key, opts }), fn);
  await run(okFetch([]), {}, { cache });
  assert.deepEqual(calls, [{ key: ['github-repos', 'u'], opts: { revalidate: 900 } }]);
});

// ---- Now data ---------------------------------------------------------------------------------
test('buildNowData returns calendar, repos and fetchedAt; a repos failure at runtime propagates', async () => {
  const env = { GITHUB_DATA: 'fixture' };
  const d = await buildNowData({ user: 'u', env, now: () => Date.parse('2026-12-09T20:00:00Z') });
  assert.equal(d.calendar.ok, true);
  assert.equal(d.repos.ok, true);
  assert.equal(d.fetchedAt, '2026-12-09T20:00:00.000Z');
  await assert.rejects(buildNowData({ user: 'u', env: { ...PROD, GITHUB_DATA: 'fail' }, now: () => NOW }));
  const b = await buildNowData({ user: 'u', env: { ...BUILD, GITHUB_DATA: 'fail' }, now: () => NOW });
  assert.equal(b.calendar.ok, false);
  assert.equal(b.repos.fallback, 'recent-work');
});

// ---- per-character separation of the short names (V17b-2): built at test time, never written out ---
// A name under 5 characters folds to e.g. "a b c"; the spaced pass needs the contiguous token, so the
// run of single-character tokens is joined and tested too. Two-character tokens stay untouched.
const SHORT = [...new Set([...ALL_NAMES, ...BANNED_NAMES].map((n) => n.toLowerCase().replace(/[^a-z0-9]/g, '')).filter((n) => n.length < 5))];
const charSeps = { dot: '.', hyphen: '-', underscore: '_', space: ' ' };

test('every blocked name under 5 chars, one character at a time, is dropped in name and description', () => {
  assert.equal(SHORT.length, 2);
  for (const n of SHORT) {
    for (const [label, sep] of Object.entries(charSeps)) {
      for (const cased of [n, n.toUpperCase()]) {
        const v = [...cased].join(sep);
        assert.equal(isBannedText(v), true, `${label} bare`);
        assert.equal(isBannedText(`my-${v}-x`), true, `${label} in a name`);
        assert.equal(isBannedText(`Pipeline for ${v} data`), true, `${label} in a description`);
        assert.equal(selectRepos([row({ name: `my-${v}-x` })], NOW).length, 0, `${label} name dropped end to end`);
        assert.equal(selectRepos([row({ name: 'clean', description: `uses ${v} loans` })], NOW).length, 0, `${label} description dropped end to end`);
      }
    }
  }
});

test('single letters that do not spell a short blocked name, and two-char tokens, are kept', () => {
  for (const t of ['md-pipeline', 'md pipeline', 'a b testing for x y z', 'plan a b c', 'x-y-z tooling', 'v 2 d 4 notes', 'ml.ops']) {
    assert.equal(isBannedText(t), false, t);
    assert.equal(selectRepos([row({ name: 'clean', description: t })], NOW).length, 1, t);
  }
  for (const n of SHORT) { // a two-char prefix token plus the rest must not join into the name
    assert.equal(isBannedText(`${n.slice(0, 2)}-${n.slice(2)}x`), false, 'split into a two-char token');
    assert.equal(isBannedText([...n.slice(0, -1)].join('.')), false, 'one letter short');
  }
});

// ---- dev and non-production (V18-1, D20: "at build or outside production it returns the D21 fallback") ----
const DEV = { NODE_ENV: 'development' };

test('V18-1 dev + GITHUB_DATA=fail returns the recent-work fallback and does not throw', async () => {
  const never = async () => assert.fail('fetched');
  const out = await run(never, { ...DEV, GITHUB_DATA: 'fail' });
  assert.equal(out.ok, false);
  assert.equal(out.fallback, 'recent-work');
});

test('V18-1 no NODE_ENV at all counts as outside production: fallback, no throw', async () => {
  const out = await run(async () => res(500, {}), { GITHUB_DATA: 'fail' });
  assert.equal(out.fallback, 'recent-work');
});

test('V18-1 dev + a failing fetch returns the fallback; production runtime with the same fetch still throws', async () => {
  const bad = async () => res(500, {});
  assert.equal((await run(bad, DEV)).fallback, 'recent-work');
  await assert.rejects(run(bad, PROD), /GitHub repos unavailable/);
});

test('V18-1 buildNowData in dev with GITHUB_DATA=fail gives both fallbacks, no throw', async () => {
  const d = await buildNowData({ user: 'u', env: { ...DEV, GITHUB_DATA: 'fail' }, now: () => NOW });
  assert.equal(d.calendar.ok, false);
  assert.equal(d.repos.fallback, 'recent-work');
});
