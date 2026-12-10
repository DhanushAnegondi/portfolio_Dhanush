// Server-only entry for the Now section's GitHub data (V17b). Tests import the pure core
// (repos.js, contributions.js), never this file: `server-only` throws outside a Next server build.
import 'server-only';
import { buildNowData } from './repos.js';
import { makeNextCache } from './source.js';

export { getContributions, parseCalendarHtml, normaliseGraphql } from './contributions.js';
export { getRepos, selectRepos, isBannedText, buildNowData } from './repos.js';

// -> { calendar: {ok,...}, repos: {ok,...}, fetchedAt }. Throws at runtime when repos fail so the
// cached last-good page stays; returns fallbacks at build.
export const getNowData = (user) => buildNowData({ user, cache: makeNextCache() });
