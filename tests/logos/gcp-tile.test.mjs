// V4-W4: the GCP tile beside the AWS tile (owner 2026-12-14): BigQuery, Cloud Storage, Google Analytics and
// Google Search Console, each with its icon and each citing its kb/skills.md row. Expected values are literals or
// read by this test (own regexes, own WCAG formula).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const home = () => import("../../lib/home/content.js");
const STACK = JSON.parse(read("content/stack.json"));
const KB = Object.fromEntries(
  read("kb/skills.md").split("\n")
    .map((l) => l.match(/^\|\s*(.+?)\s*\|\s*(production|learning)\s*\|\s*(.*?)\s*\|\s*$/))
    .filter(Boolean)
    .map((m) => [m[1], { label: m[2], where: m[3] }]),
);

const lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (hex) => { const h = hex.replace("#", ""); const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
const LIGHT_BG = "#fafbfc";
const DARK_BG = "#0d1013";
const fillOf = (file) => read(`public${file}`).match(/<svg[^>]*\sfill="(#[0-9A-Fa-f]{6})"/)[1];

const gcpTile = async () => (await home()).getStack().work.find((t) => t.gcp);

test("content/stack.json: a gcp entry sits next to the aws entry in the work list; no standalone BigQuery item", () => {
  const w = STACK.work;
  const a = w.findIndex((x) => x.aws);
  const g = w.findIndex((x) => x.gcp);
  assert.ok(a >= 0 && g >= 0 && Math.abs(a - g) === 1, `aws at ${a}, gcp at ${g}`);
  assert.equal(w.some((x) => x.skill === "BigQuery"), false);
  assert.equal(STACK.gcp.label, "GCP");
});

test("getStack: one GCP tile with exactly BigQuery, Cloud Storage, Google Analytics and Google Search Console, each a kb row", async () => {
  const t = await gcpTile();
  assert.ok(t, "GCP tile in work");
  assert.equal(t.name, "GCP");
  assert.deepEqual(t.services.map((x) => x.name), ["BigQuery", "Cloud Storage", "Google Analytics", "Google Search Console"]);
  const rows = ["BigQuery", "Google Cloud Storage", "Google Analytics", "Google Search Console"];
  t.services.forEach((x, i) => {
    assert.equal(x.where, KB[rows[i]].where, x.name);
    assert.equal(x.label, "work", `${x.name}: production row`);
    assert.equal(KB[rows[i]].label, "production");
  });
  const all = (await home()).getStack();
  assert.equal([...all.work, ...all.project].filter((x) => x.gcp).length, 1);
  assert.equal([...all.work, ...all.project].some((x) => x.skill === "BigQuery"), false);
});

test("each GCP service has an icon file that is plain SVG with a fill reaching 2:1 on its theme's ground (the --fg role where the brand cannot)", async () => {
  const t = await gcpTile();
  assert.equal(t.services.length, 4);
  for (const x of t.services) {
    for (const [file, bg] of [[x.icon, LIGHT_BG], [x.iconDark || x.icon, DARK_BG]]) {
      assert.match(file, /^\/logos\/gcp\/[A-Za-z]+\.svg$/, x.name);
      assert.ok(existsSync(new URL(`../../public${file}`, import.meta.url)), file);
      const svg = read(`public${file}`);
      assert.doesNotMatch(svg, /<script|foreignObject|\son[a-z]+=/i, file);
      const fill = fillOf(file);
      assert.ok(ratio(fill, bg) >= 2, `${file}: fill ${fill} is ${ratio(fill, bg).toFixed(2)}:1 on ${bg}`);
    }
  }
  // Hand-derived: the Cloud Storage brand (AECBFA) is 1.59:1 on the light page, so it ships a light file in --fg.
  const cs = t.services[1];
  assert.notEqual(cs.icon, cs.iconDark);
  assert.equal(fillOf(cs.iconDark).toLowerCase(), "#aecbfa");
  assert.equal(fillOf(cs.icon).toLowerCase(), "#161b21");
  assert.equal(fillOf(t.services[0].icon).toLowerCase(), "#669df6");
  assert.ok(existsSync(new URL(`../../public${t.logo}`, import.meta.url)));
});

test("public/logos/gcp/SOURCES.md and public/logos/SOURCES.md record every GCP file with its source and licence", async () => {
  const t = await gcpTile();
  const files = [t.logo, ...t.services.flatMap((x) => [x.icon, x.iconDark])].filter(Boolean).map((f) => f.split("/").pop());
  const gcp = read("public/logos/gcp/SOURCES.md");
  for (const f of new Set(files)) assert.ok(gcp.includes(f), `${f} not in gcp/SOURCES.md`);
  assert.match(gcp, /simple-icons/);
  assert.match(gcp, /CC0/);
  assert.match(read("public/logos/SOURCES.md"), /gcp\//);
});

const gcpSrc = () => read("components/home/GcpTile.js");
test("GcpTile.js mirrors AwsTile: client island, one roving item, always-in-DOM described card, Escape, edge fit, 120ms delay, tap on touch, reduced motion", () => {
  const s = gcpSrc();
  assert.match(s, /^"use client"/);
  assert.doesNotMatch(s, /from\s+["'][^"']*components\/ui\//);
  assert.doesNotMatch(s, /addEventListener\("scroll"|100vw|transition-all|overflow-x-hidden/);
  assert.match(s, /data-stack-item=""/);
  assert.match(s, /data-gcp=""/);
  assert.match(s, /aria-describedby/);
  assert.match(s, /role="tooltip"/);
  assert.match(s, /"Escape"/);
  assert.match(s, /closest\("main"\)/);
  assert.match(s, /edgeBounds/);
  assert.match(s, /delay:\s*120\b/);
  assert.match(s, /pointerType/);
  assert.match(s, /motion-reduce:scale-100/);
  assert.match(s, /min-h-10/);
  assert.match(s, /\[@media\(pointer:coarse\)\]:min-h-11/);
  assert.match(s, /text-small text-fg transition-colors duration-1 ease-out/);
  assert.match(s, /\{tile\.name\}<\/span>/);
});

test("GcpTile.js renders one card entry per service: an img with empty alt, the theme-swapped dark file, and the name as text", () => {
  const s = gcpSrc();
  assert.match(s, /tile\.services|\.services\b/);
  assert.match(s, /data-gcp-service=""/);
  assert.match(s, /<img[^>]*src=\{s\.icon\}[^>]*alt=""/s);
  assert.match(s, /s\.iconDark/);
  assert.match(s, /\{s\.name\}/);
  assert.match(s, /id=\{cardId\}/);
  assert.match(s, /gcp-services-card/);
  assert.doesNotMatch(s, /aws-services-card/);
});

test("Stack.js places the GCP tile through GcpTile beside AwsTile", () => {
  const s = read("components/home/sections/Stack.js");
  assert.match(s, /import GcpTile from ["']\.\.\/GcpTile["']/);
  assert.match(s, /<GcpTile\b/);
  assert.match(s, /t\.gcp/);
});
