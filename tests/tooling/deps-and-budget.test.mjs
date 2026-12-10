import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// V24c: D31 cap for "/" (V0a floor 136,904 + 92,160), dead dependencies gone, orphan lib/utils.js gone.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const REMOVED = [
  'three',
  '@fontsource-variable/atkinson-hyperlegible-mono',
  '@fontsource-variable/host-grotesk',
  '@radix-ui/react-separator',
  '@radix-ui/react-slot',
  'tailwindcss-animate',
  '@gsap/react',
];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(m?js|cjs|jsx|ts|tsx|css)$/.test(name)) out.push(p);
  }
  return out;
}

test('budget.json: "/" cap is the D31 figure 229064', () => {
  const budget = JSON.parse(readFileSync(path.join(root, 'scripts/budget.json'), 'utf8'));
  assert.equal(budget.routes['/'], 136904 + 92160);
  assert.equal(budget.routes['/'], 229064);
});

test('package.json: no removed dependency remains', () => {
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  const all = { ...pkg.dependencies, ...pkg.devDependencies };
  for (const name of REMOVED) assert.equal(Object.hasOwn(all, name), false, `${name} still in package.json`);
});

test('lib/utils.js (orphan cn duplicate) is deleted; lib/ui/cn.js stays', () => {
  assert.equal(existsSync(path.join(root, 'lib/utils.js')), false);
  assert.equal(existsSync(path.join(root, 'lib/ui/cn.js')), true);
});

test('no removed package is imported in app/ components/ lib/ scripts/ or the root configs', () => {
  const files = ['app', 'components', 'lib', 'scripts'].flatMap((d) => (existsSync(path.join(root, d)) ? walk(path.join(root, d)) : []));
  for (const f of ['tailwind.config.js', 'postcss.config.js', 'eslint.config.mjs']) files.push(path.join(root, f));
  const hits = [];
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    for (const name of REMOVED) {
      const re = new RegExp(`(from\\s*|import\\s*\\(?\\s*|require\\(\\s*|@import\\s+|@plugin\\s+)['"]${name.replace(/[/@.]/g, '\\$&')}(['"/])`);
      if (re.test(src)) hits.push(`${path.relative(root, f)} imports ${name}`);
    }
  }
  assert.deepEqual(hits, []);
});
