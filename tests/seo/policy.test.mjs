// V27-F (V25-05, D73): the SEO policy as a pure function of env. Expected values come from D73's wording.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { siteUrl, robotsPolicy, sitemapEntries } from '../../lib/seo/policy.js';

const PROD = { VERCEL_ENV: 'production', VERCEL_PROJECT_PRODUCTION_URL: 'example.vercel.app' };

test('siteUrl: https of VERCEL_PROJECT_PRODUCTION_URL, else http://localhost:3000', () => {
  assert.equal(siteUrl(PROD), 'https://example.vercel.app');
  assert.equal(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: 'https://example.vercel.app' }), 'https://example.vercel.app');
  assert.equal(siteUrl({}), 'http://localhost:3000');
});

test('robots: production allows all and lists the sitemap', () => {
  assert.deepEqual(robotsPolicy(PROD), {
    rules: { userAgent: '*', allow: '/' },
    sitemap: 'https://example.vercel.app/sitemap.xml',
  });
});

test('robots: preview, development and unset all disallow everything with no sitemap', () => {
  for (const env of [{ ...PROD, VERCEL_ENV: 'preview' }, { ...PROD, VERCEL_ENV: 'development' }, {}, { VERCEL_ENV: 'Production' }]) {
    assert.deepEqual(robotsPolicy(env), { rules: { userAgent: '*', disallow: '/' } }, JSON.stringify(env));
  }
});

test('sitemap lists the home page only', () => {
  assert.deepEqual(sitemapEntries(PROD), [{ url: 'https://example.vercel.app/' }]);
  assert.deepEqual(sitemapEntries({}), [{ url: 'http://localhost:3000/' }]);
});

test('siteUrl: a blank or whitespace-only host is unset; surrounding whitespace is trimmed', () => {
  for (const v of ['', ' ', '   \t', 'https:// ', 'https://']) {
    assert.equal(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: v }), 'http://localhost:3000', JSON.stringify(v));
  }
  assert.equal(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: '  example.vercel.app \n' }), 'https://example.vercel.app');
  assert.equal(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: ' https://example.vercel.app/ ' }), 'https://example.vercel.app');
  assert.doesNotThrow(() => new URL(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: '  ' })));
});

test('robots: production without a usable URL allows indexing but never advertises a localhost sitemap', () => {
  for (const url of [undefined, '', '   ']) {
    const env = { VERCEL_ENV: 'production', VERCEL_PROJECT_PRODUCTION_URL: url };
    assert.deepEqual(robotsPolicy(env), { rules: { userAgent: '*', allow: '/' } }, JSON.stringify(url));
  }
});

test('sitemap: production without a usable URL lists nothing rather than localhost', () => {
  assert.deepEqual(sitemapEntries({ VERCEL_ENV: 'production' }), []);
  assert.deepEqual(sitemapEntries({ VERCEL_ENV: 'production', VERCEL_PROJECT_PRODUCTION_URL: ' ' }), []);
});
