// Captures the live GitHub contribution calendar into tests/fixtures/github/contrib-*.
// Usage: node scripts/capture-github-fixtures.mjs [user]
//   HTML (public, no token): contrib-calendar.html, trimmed to the calendar markup only.
//   GraphQL (only when GITHUB_TOKEN is set; skipped otherwise): contrib-graphql.json.
// The token is read from the environment and never printed or written.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'tests', 'fixtures', 'github');

function userFromProfile() {
  const md = readFileSync(join(root, 'kb', 'profile.md'), 'utf8');
  const m = md.match(/github\.com\/([A-Za-z0-9-]+)/i);
  if (!m) throw new Error('no GitHub link in kb/profile.md');
  return m[1];
}

// Keep only the heading with the year total and the day grid; drop the page
// chrome and the data-hydro-* attributes (they carry ids that are not ours to publish).
export function trimCalendar(html) {
  const h2 = html.match(/<h2[^>]*id="js-contribution-activity-description"[^>]*>([\s\S]*?)<\/h2>/);
  const table = html.match(/<table[\s\S]*?<\/table>/);
  if (!table) throw new Error('calendar table not found in the page');
  const clean = (s) => s.replace(/\sdata-hydro-[a-z-]+="[^"]*"/g, '');
  const head = h2 ? `<h2>${h2[1].replace(/\s+/g, ' ').trim()}</h2>\n` : '';
  return head + clean(table[0]) + '\n';
}

async function main() {
  const user = process.argv[2] || userFromProfile();
  mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString();

  const url = `https://github.com/users/${user}/contributions`;
  const res = await fetch(url, {
    headers: { 'user-agent': 'Mozilla/5.0 (portfolio fixture capture)' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTML capture failed: HTTP ${res.status}`);
  const body = trimCalendar(await res.text());
  const file = join(outDir, 'contrib-calendar.html');
  writeFileSync(file, `<!-- live capture ${stamp} from ${url} (trimmed to the calendar) -->\n${body}`);
  console.log(`wrote ${file} (${Buffer.byteLength(body)} bytes)`);

  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    console.log('GITHUB_TOKEN not set: GraphQL capture skipped');
    return;
  }
  const query = `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount contributionLevel}}}}}}`;
  const gq = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables: { login: user } }),
    signal: AbortSignal.timeout(15000),
  });
  if (!gq.ok) throw new Error(`GraphQL capture failed: HTTP ${gq.status}`);
  const gfile = join(outDir, 'contrib-graphql.json');
  writeFileSync(gfile, JSON.stringify(await gq.json(), null, 1));
  console.log(`wrote ${gfile}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
}
