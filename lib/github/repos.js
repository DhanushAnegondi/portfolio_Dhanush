// Active repos for the Now section (V17b). Pure ESM: no `server-only`, no static `next/*` import.
// lib/github/index.js (server-only) re-exports this core.
//
// Result of getRepos:
//   { ok: true,  source: 'rest'|'fixture', repos: Array<{name, description, url, pushedAt, language}> }
//   { ok: false, fallback: 'recent-work', attempts }   // at build or outside production; UI shows kb featured projects (D21)
// A full failure THROWS at production runtime so the cached last-good value survives (a throw is never
// cached); at build (NEXT_PHASE=phase-production-build) or when NODE_ENV is not production (dev, test) it
// returns the fallback so the build and the dev server still render.
// GITHUB_DATA: live (default) | fixture (reads tests/fixtures/github/repos-live.json) | fail.
// The token is read from env.GITHUB_TOKEN only and sent only in the authorization header (D45).
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchSource, identityCache, DEFAULT_TIMEOUT_MS, SourceError } from './source.js';
import { getContributions } from './contributions.js';
import { blockedNames } from '../trees/names.js';

export const WINDOW_DAYS = 7;
export const MAX_REPOS = 8;
// A string path, not a URL object: Turbopack rewrites the URL-from-import.meta form into one node:fs rejects.
const FIXTURE_PATH = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'tests', 'fixtures', 'github', 'repos-live.json');

// Banned-name filter (D20, lessons 2026-11-16: normalise before matching). Text and every blocked name go
// through the same fold: NFKC (fullwidth -> ASCII, nbsp -> space), strip \p{Cf} (zero-width space/joiner,
// soft hyphen), lowercase, every run of [^a-z0-9] -> one space. Two comparisons, both containment (over-dropping
// is the safe side, as in lib/trees/names.js): the spaced text against the spaced name, and the separator-free
// text against the separator-free name (camelCase, dotted, `a__b`, slash, `+` joins). The separator-free pass
// is skipped for names under 5 characters (the 3-letter acronyms): there it would match across ordinary
// word boundaries ("md-pipeline"); those still match through the spaced pass, or, spelled one character at a
// time, through a third pass over runs of single-character tokens (singleRuns).
// Out of scope: homoglyphs (Cyrillic look-alikes) and leetspeak; NFKC does not map them.
const fold = (t) =>
  String(t ?? '')
    .normalize('NFKC')
    .replace(/\p{Cf}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const squash = (t) => fold(t).replace(/ /g, '');
const SPACED = [...new Set(blockedNames().map(fold).filter(Boolean))];
const SQUASHED = [...new Set(blockedNames().map(squash).filter((n) => n.length >= 5))];
const SHORT = [...new Set(blockedNames().map(squash).filter((n) => n && n.length < 5))];
// Runs of single-character tokens ("a b c" from a.b.c, a-b-c, a_b_c) joined: the only way a short name spelled
// one character at a time is seen. Two-character tokens end a run, so "md-pipeline" never joins.
const singleRuns = (spaced) => spaced.match(/(?:^| )[a-z0-9](?: [a-z0-9])*(?= |$)/g)?.map((r) => r.replace(/ /g, '')) ?? [];

export const isBannedText = (text) => {
  const spaced = fold(text);
  if (SPACED.some((n) => spaced.includes(n))) return true;
  const sq = spaced.replace(/ /g, '');
  if (SQUASHED.some((n) => sq.includes(n))) return true;
  return singleRuns(spaced).some((run) => SHORT.some((n) => run.includes(n)));
};

// Pure: API rows -> up to 8 cards, newest first. Age is `now - pushed_at <= 7 days` (exactly 7 days is in).
export function selectRepos(rows, now) {
  const cutoff = now - WINDOW_DAYS * 86400000;
  return rows
    .filter((r) => !r.fork && !r.archived)
    .filter((r) => Date.parse(r.pushed_at) >= cutoff)
    .filter((r) => !isBannedText(r.name) && !isBannedText(r.description))
    .sort((a, b) => Date.parse(b.pushed_at) - Date.parse(a.pushed_at))
    .slice(0, MAX_REPOS)
    .map((r) => ({
      name: r.name,
      description: r.description ?? null,
      url: r.html_url,
      pushedAt: r.pushed_at,
      language: r.language ?? null,
    }));
}

async function fetchRows({ user, token, fetch, timeoutMs, cache }) {
  const call = cache(
    async () => {
      const headers = { accept: 'application/vnd.github+json', 'user-agent': 'portfolio-now' };
      if (token) headers.authorization = `Bearer ${token}`;
      const res = await fetchSource(
        fetch,
        `https://api.github.com/users/${encodeURIComponent(user)}/repos?sort=pushed&per_page=100`,
        { headers },
        timeoutMs,
      );
      let rows;
      try {
        rows = await res.json();
      } catch {
        throw new SourceError('parse', 'repos response is not JSON');
      }
      if (!Array.isArray(rows)) throw new SourceError('parse', 'repos response is not a list');
      return rows;
    },
    ['github-repos', user],
    { revalidate: 900 },
  );
  return call();
}

export async function getRepos({
  user,
  env = process.env,
  fetch: fetchImpl = globalThis.fetch,
  now = Date.now,
  cache = identityCache,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  const attempts = [];
  const mode = env.GITHUB_DATA || 'live';
  const fail = (reason) => {
    attempts.push({ source: mode === 'fail' ? 'all' : 'rest', ok: false, reason });
    // D20: the fallback at build or outside production; only production runtime throws (ISR keeps the last good page).
    if (env.NEXT_PHASE === 'phase-production-build' || env.NODE_ENV !== 'production') {
      return { ok: false, fallback: 'recent-work', attempts };
    }
    throw new Error(`GitHub repos unavailable: ${reason}`);
  };

  if (mode === 'fail') return fail('GITHUB_DATA=fail');
  if (mode === 'fixture') {
    const { readFile } = await import('node:fs/promises');
    const rows = JSON.parse(await readFile(FIXTURE_PATH, 'utf8'));
    return { ok: true, source: 'fixture', repos: selectRepos(rows, now()) };
  }
  try {
    const rows = await fetchRows({ user, token: env.GITHUB_TOKEN, fetch: fetchImpl, timeoutMs, cache });
    return { ok: true, source: 'rest', repos: selectRepos(rows, now()) };
  } catch (e) {
    return fail(e instanceof SourceError ? e.message : 'unexpected error');
  }
}

// The Now section's data: calendar result and repos result as the sources return them, plus the time.
// A repos failure at runtime propagates (see above); the calendar never throws.
export async function buildNowData({ user, env = process.env, now = Date.now, ...rest } = {}) {
  const [calendar, repos] = await Promise.all([
    getContributions({ user, env, ...rest }),
    getRepos({ user, env, now, ...rest }),
  ]);
  return { calendar, repos, fetchedAt: new Date(now()).toISOString() };
}
