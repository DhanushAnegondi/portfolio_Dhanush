// Contribution calendar for the Now section (V17a). Pure ESM; V17b adds lib/github/index.js.
//
// Normalised shape, the same from every source:
//   { total: number,                       // sum of every day's count
//     weeks: Array<Array<{ date: 'YYYY-MM-DD', count: number, level: 0|1|2|3|4 }>> }
// weeks are calendar columns, Sunday first, days in date order (the first and last week may be short).
//
// Result of getContributions:
//   { ok: true,  source: 'graphql'|'html'|'fixture', data, fetchedAt, attempts }   // fetchedAt: ISO time the data was fetched
//   { ok: false, fallback: 'profile-link', href, attempts }   // UI shows a plain link (D21)
//
// Source chain (D20): GraphQL (only with GITHUB_TOKEN, cached 3600s) -> public HTML scrape ->
// public proxy. No proxy URL is named in docs/v3/decisions.tsv, so the proxy step is recorded as
// skipped and never fetched.
// GITHUB_DATA: live (default) | fixture (reads the live capture, no network) | fail (every source fails).
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchSource, identityCache, DEFAULT_TIMEOUT_MS, SourceError } from './source.js';

const LEVELS = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
// A string path, not a URL object: Turbopack rewrites the URL-from-import.meta form into one node:fs rejects.
const FIXTURE_PATH = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'tests', 'fixtures', 'github', 'contrib-calendar.html');
const GRAPHQL_QUERY =
  'query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount contributionLevel}}}}}}';

function attr(tag, name) {
  const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
  return m ? m[1] : null;
}

// Days from a flat list into Sunday-first week columns.
function toWeeks(days) {
  const byWeek = new Map();
  for (const d of [...days].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    const t = Date.parse(`${d.date}T00:00:00Z`);
    const key = new Date(t - new Date(t).getUTCDay() * 86400000).toISOString().slice(0, 10);
    if (!byWeek.has(key)) byWeek.set(key, []);
    byWeek.get(key).push(d);
  }
  return [...byWeek.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, w]) => w);
}

const withTotal = (days) => ({ total: days.reduce((s, d) => s + d.count, 0), weeks: toWeeks(days) });

// Each day cell is `<td id="..." data-date data-level>`; its count lives in the separate
// `<tool-tip for="<cell id>">N contributions on ...</tool-tip>`. The pair is made by the id, not
// by position: GitHub orders cells by weekday row, and a tool-tip list in document order would
// attach counts to the wrong days as soon as the markup interleaves differently.
export function parseCalendarHtml(html) {
  const counts = new Map();
  for (const m of html.matchAll(/<tool-tip\b[^>]*>([^<]*)<\/tool-tip>/g)) {
    const forId = attr(m[0].slice(0, m[0].indexOf('>') + 1), 'for');
    const t = m[1].match(/^\s*(No|[\d,]+)\s+contributions?\b/i);
    if (forId && t) counts.set(forId, /^no$/i.test(t[1]) ? 0 : Number(t[1].replace(/,/g, '')));
  }
  const days = [];
  for (const m of html.matchAll(/<td\b[^>]*>/g)) {
    const date = attr(m[0], 'data-date');
    const id = attr(m[0], 'id');
    if (!date || !id) continue;
    if (!counts.has(id)) throw new SourceError('parse', `no tool-tip count for day cell ${id}`);
    const level = Number(attr(m[0], 'data-level'));
    days.push({ date, count: counts.get(id), level: level >= 0 && level <= 4 ? level : 0 });
  }
  if (days.length === 0) throw new SourceError('parse', 'no contribution calendar in the page');
  return withTotal(days);
}

export function normaliseGraphql(payload) {
  const cal = payload?.data?.user?.contributionsCollection?.contributionCalendar;
  if (payload?.errors || !cal?.weeks) throw new SourceError('parse', 'GraphQL response has no calendar');
  const days = cal.weeks.flatMap((w) =>
    w.contributionDays.map((d) => ({
      date: d.date,
      count: d.contributionCount,
      level: LEVELS[d.contributionLevel] ?? 0,
    })),
  );
  return withTotal(days);
}

// Resolves { data, fetchedAt }; the stamp lives inside the cached value (V25-15).
async function viaGraphql({ user, token, fetch, timeoutMs, cache, now }) {
  const call = cache(
    async () => {
      const res = await fetchSource(
        fetch,
        'https://api.github.com/graphql',
        {
          method: 'POST',
          headers: { authorization: `bearer ${token}`, 'content-type': 'application/json' },
          body: JSON.stringify({ query: GRAPHQL_QUERY, variables: { login: user } }),
        },
        timeoutMs,
      );
      const data = normaliseGraphql(await res.json()); // a throw here is never cached
      return { data, fetchedAt: new Date(now()).toISOString() };
    },
    ['github-contributions-graphql', user],
    { revalidate: 3600 },
  );
  return call();
}

// Not cached: fetched during this render, so the time is now.
async function viaHtml({ user, fetch, timeoutMs, now }) {
  const res = await fetchSource(
    fetch,
    `https://github.com/users/${encodeURIComponent(user)}/contributions`,
    { headers: { 'user-agent': 'Mozilla/5.0 (portfolio contributions)' } },
    timeoutMs,
  );
  const data = parseCalendarHtml(await res.text());
  return { data, fetchedAt: new Date(now()).toISOString() };
}

export async function getContributions({
  user,
  env = process.env,
  fetch: fetchImpl = globalThis.fetch,
  cache = identityCache,
  now = Date.now,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  const href = `https://github.com/${user}`;
  const attempts = [];
  const fallback = () => ({ ok: false, fallback: 'profile-link', href, attempts });
  const mode = env.GITHUB_DATA || 'live';

  if (mode === 'fail') {
    attempts.push({ source: 'all', ok: false, reason: 'GITHUB_DATA=fail' });
    return fallback();
  }
  if (mode === 'fixture') {
    const { readFile } = await import('node:fs/promises');
    const data = parseCalendarHtml(await readFile(FIXTURE_PATH, 'utf8'));
    return { ok: true, source: 'fixture', data, fetchedAt: new Date(now()).toISOString(), attempts: [{ source: 'fixture', ok: true }] };
  }

  const ctx = { user, fetch: fetchImpl, timeoutMs, cache, now };
  const steps = [];
  if (env.GITHUB_TOKEN) steps.push(['graphql', () => viaGraphql({ ...ctx, token: env.GITHUB_TOKEN })]);
  steps.push(['html', () => viaHtml(ctx)]);
  for (const [source, run] of steps) {
    try {
      const { data, fetchedAt } = await run();
      attempts.push({ source, ok: true });
      return { ok: true, source, data, fetchedAt, attempts };
    } catch (e) {
      attempts.push({ source, ok: false, reason: e instanceof SourceError ? e.message : 'unexpected error' });
    }
  }
  // Skipped graphql (no token) is simply absent from attempts; the proxy slot is always listed.
  attempts.push({ source: 'proxy', ok: false, reason: 'skipped: no proxy named in decisions' });
  return fallback();
}
