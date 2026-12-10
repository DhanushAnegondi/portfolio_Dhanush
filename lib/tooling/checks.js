// Check evaluator (pure). Reads a checks.json and a captured page state (see collector.js) and
// returns one {id, kind, pass, reason} per check. No browser, no I/O.
//
// checks.json:
// { "ticket": "V5b", "route": "/", "states": [ {name, viewport:[w,h], theme, motion} ],
//   "checks": [ { id, state?, kind, ... } ] }
// state (optional) limits a check to one named state; omitted = every state in the file.
// Kinds:
//   exists  selector                         at least one match
//   count   selector, op, value              match count, op in == != >= <= > <
//   attr    selector, name, equals|matches|present   attribute of the match at `index` (default 0)
//   style   selector, prop, equals|matches   computed style of that match
//   box     selector, prop (x|y|w|h|right|bottom), op, value        or  of: {selector, prop}
//   text    selector, equals|contains|matches       innerText of that match, trimmed
//   axe     max (default 0)                  serious plus critical violations <= max

const OPS = {
  "==": (a, b) => a === b,
  "!=": (a, b) => a !== b,
  ">=": (a, b) => a >= b,
  "<=": (a, b) => a <= b,
  ">": (a, b) => a > b,
  "<": (a, b) => a < b,
};
const BOX_PROPS = ["x", "y", "w", "h", "right", "bottom"];

const ok = (reason) => ({ pass: true, reason });
const bad = (reason) => ({ pass: false, reason });

function probe(state, selector) {
  return (state.probes && state.probes[selector]) || { count: 0, items: [] };
}
function item(state, c) {
  const p = probe(state, c.selector);
  const i = c.index || 0;
  return p.items && p.items[i] ? { el: p.items[i] } : { err: `no element ${i} for ${c.selector} (count ${p.count})` };
}
function strMatch(c, actual, label) {
  if ("equals" in c) return actual === c.equals ? ok(`${label} equals ${JSON.stringify(c.equals)}`) : bad(`${label} is ${JSON.stringify(actual)}, expected ${JSON.stringify(c.equals)}`);
  if ("contains" in c) return String(actual).includes(c.contains) ? ok(`${label} contains ${JSON.stringify(c.contains)}`) : bad(`${label} is ${JSON.stringify(actual)}, expected to contain ${JSON.stringify(c.contains)}`);
  if ("matches" in c) return new RegExp(c.matches).test(actual) ? ok(`${label} matches /${c.matches}/`) : bad(`${label} is ${JSON.stringify(actual)}, expected to match /${c.matches}/`);
  return bad(`check ${c.id} has no equals, contains or matches`);
}
function cmp(op, actual, want, label) {
  if (!OPS[op]) return bad(`unknown op ${op}`);
  if (typeof actual !== "number" || typeof want !== "number" || Number.isNaN(actual) || Number.isNaN(want)) return bad(`${label}: not numbers (${actual}, ${want})`);
  return OPS[op](actual, want) ? ok(`${label} ${actual} ${op} ${want}`) : bad(`${label} is ${actual}, expected ${op} ${want}`);
}

export function evaluateCheck(c, state) {
  switch (c.kind) {
    case "exists": {
      const n = probe(state, c.selector).count;
      return n > 0 ? ok(`${c.selector} found (${n})`) : bad(`${c.selector} not found`);
    }
    case "count":
      return cmp(c.op || "==", probe(state, c.selector).count, c.value, `count of ${c.selector}`);
    case "attr": {
      const { el, err } = item(state, c);
      if (err) return bad(err);
      const has = c.name in el.attrs;
      if (c.present !== undefined) return has === c.present ? ok(`${c.selector}[${c.name}] present=${has}`) : bad(`${c.selector}[${c.name}] present=${has}, expected ${c.present}`);
      if (!has) return bad(`${c.selector} has no attribute ${c.name}`);
      return strMatch(c, el.attrs[c.name], `${c.selector}[${c.name}]`);
    }
    case "style": {
      const { el, err } = item(state, c);
      if (err) return bad(err);
      if (!(c.prop in el.style)) return bad(`style ${c.prop} was not captured for ${c.selector}`);
      return strMatch(c, el.style[c.prop], `${c.selector} ${c.prop}`);
    }
    case "box": {
      if (!BOX_PROPS.includes(c.prop)) return bad(`unknown box prop ${c.prop}`);
      const { el, err } = item(state, c);
      if (err) return bad(err);
      let want = c.value;
      if (c.of) {
        const o = item(state, c.of);
        if (o.err) return bad(o.err);
        want = o.el.box[c.of.prop];
      }
      return cmp(c.op || "==", el.box[c.prop], want, `${c.selector} box.${c.prop}`);
    }
    case "text": {
      const { el, err } = item(state, c);
      if (err) return bad(err);
      return strMatch(c, el.text, `${c.selector} text`);
    }
    case "axe": {
      if (!state.axe) return bad("no axe result captured");
      const max = c.max ?? 0;
      const hits = state.axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      const n = hits.length;
      const list = hits.map((v) => `${v.id}(${v.impact})`).join(", ");
      return n <= max ? ok(`axe serious+critical ${n} <= ${max}${list ? ` [${list}]` : ""}`) : bad(`axe serious+critical ${n} > ${max}: ${list}`);
    }
    default:
      return bad(`unknown check kind ${c.kind}`);
  }
}

// The selectors and style props the collector must record for a checks file.
export function collectProbes(file) {
  const m = new Map();
  const add = (selector, prop) => {
    if (!m.has(selector)) m.set(selector, new Set());
    if (prop) m.get(selector).add(prop);
  };
  for (const c of file.checks) {
    if (c.selector) add(c.selector, c.kind === "style" ? c.prop : null);
    if (c.of && c.of.selector) add(c.of.selector);
  }
  return [...m].map(([selector, props]) => ({ selector, props: [...props] }));
}

export const needsAxe = (file) => file.checks.some((c) => c.kind === "axe");

// captures: { <stateName>: pageState }. Returns [{state, id, kind, pass, reason}].
export function evaluateAll(file, captures) {
  const out = [];
  for (const c of file.checks) {
    const names = c.state ? [c.state] : (file.states || []).map((s) => s.name);
    for (const name of names) {
      const cap = captures[name];
      const r = cap ? evaluateCheck(c, cap) : bad(`no capture for state ${name}`);
      out.push({ state: name, id: c.id, kind: c.kind, ...r });
    }
  }
  return out;
}
