// Shot plan (pure). Turns a route config {route, states: [...]} into the list of shots to take.
//
// The 8 standard states (V5b, PLAN s6 TDD: "1440x900 and 390x844, dock also 360x780, light and
// dark, reduced motion"). Fixed here so every ticket gets the same set:
//   d1440-light, d1440-dark            1440x900, motion normal
//   m390-light, m390-dark              390x844,  motion normal
//   d1440-light-reduced                1440x900, light, prefers-reduced-motion
//   m390-dark-reduced                  390x844,  dark,  prefers-reduced-motion
//   s360-light, s360-dark              360x780 (the dock's narrowest width)
// Extra states come from config.states: { name, hover?: selector, focus?: selector,
// viewport?: [w,h] (default 1440x900), theme?: light|dark (default light), motion?: normal|reduced }.
// A hover or focus extra is shot after the action, so the state the ticket names is in the picture.

export const STANDARD_STATES = [
  { name: "d1440-light", viewport: [1440, 900], theme: "light", motion: "normal" },
  { name: "d1440-dark", viewport: [1440, 900], theme: "dark", motion: "normal" },
  { name: "m390-light", viewport: [390, 844], theme: "light", motion: "normal" },
  { name: "m390-dark", viewport: [390, 844], theme: "dark", motion: "normal" },
  { name: "d1440-light-reduced", viewport: [1440, 900], theme: "light", motion: "reduced" },
  { name: "m390-dark-reduced", viewport: [390, 844], theme: "dark", motion: "reduced" },
  { name: "s360-light", viewport: [360, 780], theme: "light", motion: "normal" },
  { name: "s360-dark", viewport: [360, 780], theme: "dark", motion: "normal" },
];

export function routeSlug(route) {
  const s = String(route).replace(/^\/+|\/+$/g, "").replace(/[^a-zA-Z0-9]+/g, "-");
  return s || "home";
}

function fromExtra(x) {
  if (!x || typeof x.name !== "string" || !/^[A-Za-z0-9._-]+$/.test(x.name)) {
    throw new Error(`extra state needs a file-safe name: ${JSON.stringify(x)}`);
  }
  if (x.hover && x.focus) throw new Error(`extra state ${x.name}: hover and focus are separate states`);
  const action = x.hover ? { type: "hover", selector: x.hover } : x.focus ? { type: "focus", selector: x.focus } : null;
  const s = {
    name: x.name,
    viewport: x.viewport || [1440, 900],
    theme: x.theme || "light",
    motion: x.motion || "normal",
  };
  if (action) s.action = action;
  return s;
}

export function shotPlan(config) {
  if (!config || typeof config.route !== "string" || !config.route.startsWith("/")) {
    throw new Error("shot config needs a route starting with /");
  }
  const slug = routeSlug(config.route);
  const states = [...STANDARD_STATES, ...(config.states || []).map(fromExtra)];
  const seen = new Set();
  return states.map((s) => {
    if (seen.has(s.name)) throw new Error(`duplicate state name ${s.name}`);
    seen.add(s.name);
    return {
      ...s,
      route: config.route,
      width: s.viewport[0],
      height: s.viewport[1],
      file: `${slug}-${s.name}.png`,
    };
  });
}

// States named by a checks file: a string names a standard state, an object is taken as is
// ({name, viewport, theme, motion}). No states = d1440-dark.
export function resolveStates(list) {
  const src = list && list.length ? list : ["d1440-dark"];
  return src.map((s) => {
    if (typeof s !== "string") return { motion: "normal", theme: "dark", ...s };
    const hit = STANDARD_STATES.find((x) => x.name === s);
    if (!hit) throw new Error(`unknown standard state ${s}`);
    return hit;
  });
}
