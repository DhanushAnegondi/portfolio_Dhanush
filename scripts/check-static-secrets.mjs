// Fails if .next/static holds a key or token pattern, or the literal value of a secret env var.
// Prints file path and pattern name only, never a matched value.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const PATTERNS = [
  { name: 'sk-ant', re: /sk-ant-/ },
  { name: 'ghp', re: /ghp_/ },
  { name: 'github_pat', re: /github_pat_/ },
];
export const ENV_NAMES = ['ANTHROPIC_API_KEY', 'UPSTASH_REDIS_REST_TOKEN', 'UPSTASH_REDIS_REST_URL', 'ALLOWED_ORIGINS', 'GITHUB_TOKEN'];

export function scanText(text, patterns) {
  return patterns.filter((p) => p.re.test(text)).map((p) => p.name);
}

function* walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(full);
    else if (e.isFile()) yield full;
  }
}

export function scanDir(dir, env) {
  const values = ENV_NAMES.filter((n) => (env[n] ?? '').length >= 8).map((n) => ({ name: 'env:' + n, value: env[n] }));
  const hits = [];
  for (const file of walk(dir)) {
    const text = readFileSync(file, 'latin1');
    for (const name of scanText(text, PATTERNS)) hits.push({ file, pattern: name });
    for (const v of values) if (text.includes(v.value)) hits.push({ file, pattern: v.name });
  }
  return hits;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ?? path.join(root, '.next/static');
  if (!existsSync(dir)) {
    console.error(`FAIL ${dir} is missing; run the build first`);
    process.exit(1);
  }
  const hits = scanDir(dir, process.env);
  for (const h of hits) console.error(`FAIL ${path.relative(root, h.file)}: ${h.pattern}`);
  if (hits.length) process.exit(1);
  console.log('static secrets ok');
}
