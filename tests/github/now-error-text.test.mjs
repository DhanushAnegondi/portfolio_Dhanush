// V18-1: the fail-mode UI check "no-error-text" must read only the Now section's own chrome, never the
// project summaries listed under "Recent work" (they legitimately say "wrong" and "failures"). Expected
// strings come from lib/home/content.js (the kb-backed summaries) and from real error phrases.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getProjects } from '../../lib/home/content.js';

const here = dirname(fileURLToPath(import.meta.url));
const checks = JSON.parse(readFileSync(join(here, '..', 'ui', 'V18-fail.checks.json'), 'utf8')).checks;
const scoped = checks.filter((c) => c.id.startsWith('no-error-text'));
const regexes = scoped.map((c) => new RegExp(c.matches));

const ERRORS = [
  'Error', 'Something went wrong', 'Request failed', 'Failed to load', 'GitHub is unavailable',
  'Service Unavailable', 'Please try again', 'Try again later', 'Rate limit exceeded', 'API rate limit hit',
  'Couldn\'t load repositories', 'TypeError: x is not a function\n    at run (file:///app/x.js:10:5)',
  'Traceback (most recent call last)', 'at Object.<anonymous> (/srv/app/index.js:3:9)',
];

test('there is at least one scoped no-error-text check, and none reads the whole #now section', () => {
  assert.ok(scoped.length >= 3);
  for (const c of scoped) {
    assert.equal(c.kind, 'text');
    assert.notEqual(c.selector.trim(), '#now');
    // the only thing read inside the repos list is a row title, never a summary paragraph
    const positive = c.selector.replace(/:not\([^)]*\)\)?/g, '');
    if (positive.includes('data-repos-list')) assert.match(positive, /\[data-row-title\]\s*$/);
  }
});

test('every getProjects() title and summary passes every scoped no-error-text regex', () => {
  const projects = getProjects();
  assert.equal(projects.length, 6);
  for (const p of projects) {
    for (const text of [p.title, p.summary]) {
      assert.ok(text);
      for (const re of regexes) assert.ok(re.test(text), `rejected correct text: ${text}`);
    }
  }
});

test('real error phrases fail the regex', () => {
  for (const e of ERRORS) {
    for (const re of regexes) assert.equal(re.test(e), false, `accepted error text: ${e}`);
  }
});

test('the chrome strings the section renders pass', () => {
  const ok = ['Now', 'Contributions', 'Recent work', 'The contribution calendar is on the GitHub profile: github.com/DhanushAnegondi', 'Streaming platform'];
  for (const t of ok) for (const re of regexes) assert.ok(re.test(t), t);
});
