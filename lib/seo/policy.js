// SEO policy (D73): one pure function of env, called by app/robots.js, app/sitemap.js and the root layout.
// Vercel sets VERCEL_PROJECT_PRODUCTION_URL (host, no protocol) at build and VERCEL_ENV at build and runtime.
const FALLBACK = 'http://localhost:3000';

// Trimmed; blank (or a bare protocol) counts as unset, so new URL() never sees "https:// ".
function productionHost(env) {
  return (env.VERCEL_PROJECT_PRODUCTION_URL || '').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '').trim();
}

export function siteUrl(env = process.env) {
  const host = productionHost(env);
  return host ? `https://${host}` : FALLBACK;
}

// Indexing only on the production deployment; previews, dev and unset env stay out of search.
export function robotsPolicy(env = process.env) {
  if (env.VERCEL_ENV === 'production') {
    // Production with no usable host (misconfigured): stay indexable, since hiding the live site is the worse
    // failure, but never advertise a localhost sitemap.
    const rules = { userAgent: '*', allow: '/' };
    return productionHost(env) ? { rules, sitemap: `${siteUrl(env)}/sitemap.xml` } : { rules };
  }
  return { rules: { userAgent: '*', disallow: '/' } };
}

export function sitemapEntries(env = process.env) {
  if (env.VERCEL_ENV === 'production' && !productionHost(env)) return [];
  return [{ url: `${siteUrl(env)}/` }];
}
