// V24b: the legacy site is deleted and the v3 Tailwind config took its name. Catches: a deleted path coming
// back, tailwind.config.js reverting to the old config, v3.css pointing at a missing config, and a live
// source file importing the deleted components or lib/content.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, posix, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const require = createRequire(import.meta.url);
const GONE = [
  "components/site", "components/ui", "lib/content.js", "components.json", "tailwind.v3.config.js",
  "components/GradientASCII.jsx", "components/GradientASCII.css", "components/PaperCrumple.jsx", "components/PaperCrumple.css",
  "components/PillNav.jsx", "components/PillNav.css", "components/ScrollStack.jsx", "components/ScrollStack.css",
  "components/SplitFlapText.jsx", "components/SplitFlapText.css", "components/TechText.jsx", "components/TechText.css",
];

test("the legacy paths and the v3-named config are gone", () => {
  for (const p of GONE) assert.equal(existsSync(join(ROOT, p)), false, `${p} must not exist`);
});

test("tailwind.config.js is the v3 config", () => {
  assert.ok(existsSync(join(ROOT, "tailwind.config.js")), "tailwind.config.js must exist");
  const cfg = require("../../tailwind.config.js");
  const joined = cfg.content.join("|");
  assert.match(joined, /\.\/app\/\*v3\*\/\*\*/);
  assert.match(joined, /components\/home/);
  assert.doesNotMatch(joined, /components\/ui|components\/site|data\//);
  assert.equal(cfg.theme.colors["mark-tile"], "var(--mark-tile)", "v3-only role token");
  assert.equal(cfg.theme.colors.primary, undefined, "no legacy primary colour");
});

test("v3.css loads the config under its new name", () => {
  const css = readFileSync(join(ROOT, "app", "(v3)", "v3.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").trim();
  assert.ok(css.startsWith('@config "../../tailwind.config.js";'));
  assert.ok(existsSync(join(ROOT, "app", "(v3)", "..", "..", "tailwind.config.js")));
});

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(js|jsx|mjs|ts|tsx)$/.test(name) && name !== "kb.generated.js") out.push(p);
  }
  return out;
}
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)(["'])([^"'\n]+)\1/g;
const LEGACY = /^(components\/(site|ui)(\/|$)|lib\/content(\.js)?$|components\/[^/]+\.(jsx|css)$|components\/(GradientASCII|PaperCrumple|PillNav|ScrollStack|SplitFlapText|TechText)$)/;

export function legacyImports(file, src) {
  const hits = [];
  for (const m of src.matchAll(SPEC)) {
    const s = m[2];
    let target;
    if (s.startsWith("@/")) target = s.slice(2);
    else if (s.startsWith(".")) target = posix.normalize(posix.join(dirname(relative(ROOT, file).split(sep).join("/")), s));
    else continue;
    if (LEGACY.test(target)) hits.push(`${relative(ROOT, file)} imports ${s}`);
  }
  return hits;
}

test("no source under app, components, lib, scripts imports the deleted code", () => {
  const hits = [];
  for (const d of ["app", "components", "lib", "scripts"]) {
    const dir = join(ROOT, d);
    if (!existsSync(dir)) continue;
    for (const f of walk(dir)) hits.push(...legacyImports(f, readFileSync(f, "utf8")));
  }
  assert.deepEqual(hits, []);
});

test("scanner flags each legacy specifier form (hand-written strings)", () => {
  const f = join(ROOT, "lib", "x", "y.js");
  assert.equal(legacyImports(f, 'import { Button } from "@/components/ui/button";').length, 1);
  assert.equal(legacyImports(f, 'import "@/components/site/Hero";').length, 1);
  assert.equal(legacyImports(f, 'const c = await import("./content");').length, 0, "lib/x/content is not lib/content");
  assert.equal(legacyImports(f, 'import c from "../content.js";').length, 1, "lib/x/../content.js is lib/content.js");
  assert.equal(legacyImports(join(ROOT, "lib", "y.js"), 'import c from "./content.js";').length, 1);
  assert.equal(legacyImports(f, 'const P = dynamic(() => import("@/components/PillNav"));').length, 1);
  assert.equal(legacyImports(f, 'import h from "@/components/home/Dock";').length, 0);
  assert.equal(legacyImports(f, "// import x from '@/components/ui/button'").length, 1, "regex scan is comment-blind by design: comments must not hold an import line");
});
