// V24a route status proof (the checks runner cannot read HTTP status). Dev server only.
// node tests/ui/interact/V24a.mjs [--base http://localhost:3100]
// Expects: / 200, /probe 200 (dev-only, notFound in production), /v3 404, /v3/probe 404.
const base = process.argv.includes("--base") ? process.argv[process.argv.indexOf("--base") + 1] : "http://localhost:3100";
const want = { "/": 200, "/probe": 200, "/v3": 404, "/v3/probe": 404 };
let fails = 0;
for (const [route, status] of Object.entries(want)) {
  const res = await fetch(base + route, { redirect: "manual" });
  const ok = res.status === status;
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"} ${route} status ${res.status} (want ${status})`);
}
console.log(`${Object.keys(want).length - fails} passed, ${fails} failed (V24a routes)`);
process.exit(fails ? 1 : 0);
