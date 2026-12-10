// In-page collector (pure string builder). The returned source is evaluated in the browser by
// agent-browser (or puppeteer) and returns the page-state JSON that lib/tooling/checks.js reads.
//
// Capture shape:
// { meta: {url, innerWidth, innerHeight, dataTheme, colorScheme, reducedMotion, title},
//   probes: { "<selector>": { count, items: [ {attrs, style, box:{x,y,w,h,right,bottom}, text} ] } },
//   axe: null | { violations: [ {id, impact, nodes} ] } }   // axe is attached by the driver
// Only the first 10 matches per selector are recorded; style holds only the properties asked for.

export function collectorSource(probes) {
  return `(() => {
  const probes = ${JSON.stringify(probes)};
  const out = {};
  for (const p of probes) {
    let els = [];
    try { els = Array.from(document.querySelectorAll(p.selector)); } catch (e) { out[p.selector] = { count: 0, error: String(e) }; continue; }
    out[p.selector] = {
      count: els.length,
      items: els.slice(0, 10).map((el) => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const attrs = {};
        for (const a of el.attributes) attrs[a.name] = a.value;
        const style = {};
        for (const k of p.props || []) style[k] = cs.getPropertyValue(k);
        return {
          attrs, style,
          box: { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom },
          text: (el.innerText || el.textContent || "").trim().slice(0, 300),
        };
      }),
    };
  }
  return JSON.stringify({
    meta: {
      url: location.href, title: document.title,
      innerWidth: innerWidth, innerHeight: innerHeight,
      dataTheme: document.documentElement.getAttribute("data-theme"),
      colorScheme: matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
      reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
    },
    probes: out,
  });
})()`;
}

// Runs axe on the current page; the driver injects node_modules/axe-core/axe.min.js first.
export const AXE_RUN_SOURCE = `(async () => {
  const r = await axe.run(document, { resultTypes: ["violations"] });
  return JSON.stringify(r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })));
})()`;

// Theme setup: the site reads localStorage.theme (light|dark) and mirrors it to <html data-theme>.
export function themeSource(theme) {
  return `(() => { try { localStorage.setItem("theme", ${JSON.stringify(theme)}); } catch (e) {}
  document.documentElement.setAttribute("data-theme", ${JSON.stringify(theme)});
  document.documentElement.classList.toggle("dark", ${theme === "dark"}); return "true"; })()`;
}
