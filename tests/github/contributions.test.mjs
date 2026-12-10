// V17a: contribution calendar sources. Real inputs: tests/fixtures/github/contrib-calendar.html is a
// live capture (scripts/capture-github-fixtures.mjs). Expected counts below were read by hand from it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCalendarHtml, normaliseGraphql, getContributions } from '../../lib/github/contributions.js';
import { makeNextCache } from '../../lib/github/source.js';

const here = dirname(fileURLToPath(import.meta.url));
const fx = (n) => readFileSync(join(here, '..', 'fixtures', 'github', n), 'utf8');
const HTML = fx('contrib-calendar.html');
const GQL = JSON.parse(fx('contrib-graphql.sample.json'));
const flat = (c) => c.weeks.flat();
const day = (c, date) => flat(c).find((d) => d.date === date);

// ---- fake fetch plumbing ---------------------------------------------------------------------
const res = (status, body, headers = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (k) => headers[k.toLowerCase()] ?? null },
  text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  json: async () => (typeof body === 'string' ? JSON.parse(body) : body),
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
function router(handlers) {
  const calls = [];
  const f = async (url, init = {}) => {
    const kind = String(url).includes('graphql') ? 'graphql' : 'html';
    calls.push(kind);
    return handlers[kind](init);
  };
  f.calls = calls;
  return f;
}
const opts = (over = {}) => ({ user: 'someone', env: {}, timeoutMs: 30, ...over });
const WITH_TOKEN = { GITHUB_TOKEN: 'ghp_notarealtoken' };

// ---- 1. HTML parse: tool-tip[for] id -> cell id -> date/level/count --------------------------
test('live capture: specific days read by hand from the fixture', () => {
  const c = parseCalendarHtml(HTML);
  assert.deepEqual(day(c, '2026-12-07'), { date: '2026-12-07', count: 398, level: 4 });
  assert.deepEqual(day(c, '2026-12-06'), { date: '2026-12-06', count: 330, level: 4 });
  assert.deepEqual(day(c, '2026-12-08'), { date: '2026-12-08', count: 183, level: 4 });
  assert.deepEqual(day(c, '2026-03-16'), { date: '2026-03-16', count: 7, level: 1 });
  assert.deepEqual(day(c, '2026-06-07'), { date: '2026-06-07', count: 1, level: 1 }); // "1 contribution"
  assert.deepEqual(day(c, '2026-12-09'), { date: '2026-12-09', count: 2, level: 1 });
  assert.deepEqual(day(c, '2025-12-07'), { date: '2025-12-07', count: 0, level: 0 }); // "No contributions"
});

test('live capture: total is the sum and matches the page heading (1,138)', () => {
  const c = parseCalendarHtml(HTML);
  assert.equal(c.total, 1138);
  assert.equal(c.total, flat(c).reduce((s, d) => s + d.count, 0));
  assert.equal(flat(c).length, 369);
  assert.equal(c.weeks.length, 53);
  assert.equal(flat(c).filter((d) => d.count > 0).length, 23);
  // the shape: weeks are columns, days in date order, Sunday first
  assert.equal(c.weeks[0][0].date, '2025-12-07');
  for (const w of c.weeks) assert.deepEqual(w.map((d) => d.date), [...w.map((d) => d.date)].sort());
});

test('pairing is by the tool-tip for id, not by document order', () => {
  // Not from the capture: two cells whose tool-tips come first and in the opposite order.
  const html = `
    <tool-tip for="contribution-day-component-0-1">3 contributions on June 14th.</tool-tip>
    <tool-tip for="contribution-day-component-0-0">No contributions on June 7th.</tool-tip>
    <tool-tip for="contribution-day-component-1-0">1,204 contributions on June 8th.</tool-tip>
    <table><tr>
      <td data-date="2026-06-07" id="contribution-day-component-0-0" data-level="0" class="ContributionCalendar-day"></td>
      <td data-date="2026-06-14" id="contribution-day-component-0-1" data-level="2" class="ContributionCalendar-day"></td>
    </tr><tr>
      <td data-date="2026-06-08" id="contribution-day-component-1-0" data-level="4" class="ContributionCalendar-day"></td>
    </tr></table>`;
  const c = parseCalendarHtml(html);
  assert.deepEqual(day(c, '2026-06-07'), { date: '2026-06-07', count: 0, level: 0 });
  assert.deepEqual(day(c, '2026-06-14'), { date: '2026-06-14', count: 3, level: 2 });
  assert.deepEqual(day(c, '2026-06-08'), { date: '2026-06-08', count: 1204, level: 4 });
  assert.equal(c.total, 1207);
});

test('HTML without a calendar is an error, not an empty calendar', () => {
  assert.throws(() => parseCalendarHtml('<html><body>Not Found</body></html>'), /calendar/i);
});

// ---- 2. one shape for both payloads -----------------------------------------------------------
test('GraphQL sample normalises to { total, weeks: [[{date,count,level}]] }', () => {
  const c = normaliseGraphql(GQL);
  assert.deepEqual(c, {
    total: 10,
    weeks: [
      [
        { date: '2026-03-15', count: 0, level: 0 },
        { date: '2026-03-16', count: 7, level: 2 },
        { date: '2026-03-17', count: 1, level: 1 },
      ],
      [
        { date: '2026-03-22', count: 0, level: 0 },
        { date: '2026-03-23', count: 1, level: 4 },
        { date: '2026-03-24', count: 1, level: 3 },
      ],
    ],
  });
});

test('a GraphQL payload built from the live days normalises to the same object as the HTML', () => {
  const fromHtml = parseCalendarHtml(HTML);
  const L = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];
  const payload = {
    data: { user: { contributionsCollection: { contributionCalendar: {
      totalContributions: fromHtml.total,
      weeks: fromHtml.weeks.map((w) => ({
        contributionDays: w.map((d) => ({ date: d.date, contributionCount: d.count, contributionLevel: L[d.level] })),
      })),
    } } } },
  };
  assert.deepEqual(normaliseGraphql(payload), fromHtml);
});

test('GraphQL errors or a missing user is an error', () => {
  assert.throws(() => normaliseGraphql({ errors: [{ message: 'x' }] }));
  assert.throws(() => normaliseGraphql({ data: { user: null } }));
});

// ---- 3. the chain -----------------------------------------------------------------------------
test('with a token the GraphQL source answers first and HTML is not fetched', async () => {
  const f = router({ graphql: () => res(200, GQL), html: () => res(200, HTML) });
  const r = await getContributions(opts({ env: WITH_TOKEN, fetch: f }));
  assert.equal(r.ok, true);
  assert.equal(r.source, 'graphql');
  assert.equal(r.data.total, 10);
  assert.deepEqual(f.calls, ['graphql']);
});

test('without a token GraphQL is never called; HTML answers', async () => {
  const f = router({ graphql: () => assert.fail('graphql called'), html: () => res(200, HTML) });
  const r = await getContributions(opts({ fetch: f }));
  assert.equal(r.source, 'html');
  assert.equal(r.data.total, 1138);
  assert.deepEqual(f.calls, ['html']);
});

for (const [name, graphql] of [
  ['HTTP 500', () => res(500, 'boom')],
  ['timeout', (init) => hang(init)],
  ['HTTP 403', () => res(403, { message: 'rate limit' })],
  ['HTTP 429', () => res(429, 'slow down')],
  ['x-ratelimit-remaining: 0 on a 200', () => res(200, GQL, { 'x-ratelimit-remaining': '0' })],
  ['GraphQL errors body', () => res(200, { errors: [{ message: 'bad credentials' }] })],
]) {
  test(`GraphQL ${name} falls through to the HTML source`, async () => {
    const f = router({ graphql, html: () => res(200, HTML) });
    const r = await getContributions(opts({ env: WITH_TOKEN, fetch: f }));
    assert.equal(r.ok, true);
    assert.equal(r.source, 'html');
    assert.equal(r.data.total, 1138);
    assert.deepEqual(f.calls, ['graphql', 'html']);
    assert.equal(r.attempts[0].source, 'graphql');
    assert.equal(r.attempts[0].ok, false);
  });
}

for (const [name, html] of [
  ['HTTP 500', () => res(500, 'boom')],
  ['timeout', (init) => hang(init)],
  ['HTTP 429', () => res(429, 'slow down')],
  ['x-ratelimit-remaining: 0', () => res(200, HTML, { 'x-ratelimit-remaining': '0' })],
  ['a page with no calendar', () => res(200, '<html>Not Found</html>')],
]) {
  test(`HTML ${name} with no proxy named gives the profile-link fallback`, async () => {
    const f = router({ graphql: () => res(500, 'x'), html });
    const r = await getContributions(opts({ env: WITH_TOKEN, user: 'someone', fetch: f }));
    assert.equal(r.ok, false);
    assert.equal(r.fallback, 'profile-link');
    assert.equal(r.href, 'https://github.com/someone');
    assert.deepEqual(r.attempts.map((a) => [a.source, a.ok]), [['graphql', false], ['html', false], ['proxy', false]]);
    assert.match(r.attempts[2].reason, /skipped/);
  });
}

test('the token is never present in the result or its error text', async () => {
  const f = router({ graphql: () => res(500, 'echo ghp_notarealtoken'), html: () => res(500, 'x') });
  const r = await getContributions(opts({ env: WITH_TOKEN, fetch: f }));
  assert.ok(!JSON.stringify(r).includes('ghp_notarealtoken'));
});

test('the GraphQL request sends the token as a bearer header and a timeout signal', async () => {
  let seen;
  const f = router({ graphql: (init) => { seen = init; return res(200, GQL); }, html: () => res(200, HTML) });
  await getContributions(opts({ env: WITH_TOKEN, fetch: f }));
  assert.equal(seen.headers.authorization, 'bearer ghp_notarealtoken');
  assert.equal(seen.method, 'POST');
  assert.ok(seen.signal instanceof AbortSignal);
});

// ---- 4. cache wrapper -----------------------------------------------------------------------
test('the GraphQL call goes through the injected cache wrapper with revalidate 3600', async () => {
  const seen = [];
  const cache = (fn, keys, o) => { seen.push({ keys, o }); return fn; };
  const f = router({ graphql: () => res(200, GQL), html: () => res(200, HTML) });
  await getContributions(opts({ env: WITH_TOKEN, fetch: f, cache }));
  assert.equal(seen.length, 1);
  assert.equal(seen[0].o.revalidate, 3600);
  assert.ok(seen[0].keys.includes('someone'));
});

test('a failed GraphQL call inside the cache wrapper throws, so a failure is never cached as data', async () => {
  const store = new Map();
  const cache = (fn, keys) => async () => {
    const k = keys.join('|');
    if (!store.has(k)) store.set(k, await fn()); // like unstable_cache: a throw stores nothing
    return store.get(k);
  };
  const f = router({ graphql: () => res(500, 'x'), html: () => res(200, HTML) });
  await getContributions(opts({ env: WITH_TOKEN, fetch: f, cache }));
  assert.equal(store.size, 0);
});

test('makeNextCache returns a wrapper without loading next/cache at import time', () => {
  assert.equal(typeof makeNextCache(), 'function');
});

// ---- 5. GITHUB_DATA ---------------------------------------------------------------------------
test('GITHUB_DATA=fixture reads the capture and never fetches', async () => {
  const f = router({ graphql: () => assert.fail('net'), html: () => assert.fail('net') });
  const r = await getContributions(opts({ env: { GITHUB_DATA: 'fixture', ...WITH_TOKEN }, fetch: f }));
  assert.equal(r.ok, true);
  assert.equal(r.source, 'fixture');
  assert.deepEqual(r.data, parseCalendarHtml(HTML));
  assert.equal(f.calls.length, 0);
});

test('GITHUB_DATA=fail makes every source fail and returns the profile-link fallback without fetching', async () => {
  const f = router({ graphql: () => assert.fail('net'), html: () => assert.fail('net') });
  const r = await getContributions(opts({ env: { GITHUB_DATA: 'fail', ...WITH_TOKEN }, fetch: f }));
  assert.equal(r.ok, false);
  assert.equal(r.fallback, 'profile-link');
  assert.equal(r.href, 'https://github.com/someone');
  assert.equal(f.calls.length, 0);
});

test('GITHUB_DATA=live (or unset) uses the network', async () => {
  const f = router({ graphql: () => res(200, GQL), html: () => res(200, HTML) });
  const r = await getContributions(opts({ env: { GITHUB_DATA: 'live' }, fetch: f }));
  assert.equal(r.source, 'html');
});
