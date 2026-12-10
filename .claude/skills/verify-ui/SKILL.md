---
name: verify-ui
description: Drive the running portfolio in a real browser with agent-browser, prove a UI ticket with a tests/ui/<ticket>.checks.json (exists, count, attr, style, box, text, axe), and take the 8 standard shots. Use for any rendered-behaviour ticket's RED and GREEN, and before a handback.
---

# verify-ui

Scripted proof for rendered behaviour (D33, D56). It drives the lead's dev server; it never builds, installs or starts a server.

## Launch and doctor
- Server: the lead's dev server, `http://localhost:3100` (the v3 home is `/`, the dev-only probe is `/probe`; swapped in by D72). Never start another one.
- Doctor, read-only: `curl -s -o /dev/null -w "%{http_code}" http://localhost:3100/` must print 200, and `agent-browser --version` must print 0.45.0 or newer. If either fails, stop and report.

## Write a checks.json
`tests/ui/<ticket>.checks.json`:
```json
{ "ticket": "V6a", "route": "/",
  "states": ["d1440-dark", "m390-light"],
  "checks": [
    { "id": "one-h1", "kind": "count", "selector": "h1", "op": "==", "value": 1 },
    { "id": "h1-text", "kind": "text", "selector": "h1", "equals": "Dhanush Anegondi" },
    { "id": "lang", "kind": "attr", "selector": "html", "name": "lang", "equals": "en" },
    { "id": "h1-size", "state": "d1440-dark", "kind": "style", "selector": "h1", "prop": "font-size", "equals": "84px" },
    { "id": "dock-bottom", "kind": "box", "selector": "[data-dock]", "prop": "bottom", "op": "<=", "of": {"selector": "html", "prop": "h"} },
    { "id": "axe", "kind": "axe", "max": 0 } ] }
```
- `states`: names from the 8 standard states, or objects `{name, viewport:[w,h], theme, motion}`. Omitted means `d1440-dark`. A check with `state` runs only there.
- Kinds: `exists`; `count` (op `== != >= <= > <`, value); `attr` (name, then `equals`, `contains`, `matches` or `present`); `style` (computed `prop`, then `equals` or `matches`); `box` (prop `x y w h right bottom`, op, `value` or `of: {selector, prop}`); `text` (`equals`, `contains`, `matches`); `axe` (serious plus critical count `<= max`, default 0).
- `index` picks the nth match (default 0). Prefer stable handles: roles, ARIA labels, `data-*`, ids. Expected values come from the spec or the DESIGN.md token, never from reading the output once.
- Selectors are CSS and are evaluated by `querySelectorAll`. `style` returns computed strings (`rgb(...)`, `84px`); some colours come back as `oklab(...)`, so match on a property that resolves to px or keywords where you can.

## RED rule
Before the ticket's code exists, run the checks against the stub or the absent route. They must fail, and for the stated reason (selector not found, text differs, axe count over), not because of a capture error. Save that run to `results/<ticket>/red.out`, then GREEN to `green.out`. A ticket with no unit suite also gets one mutation: delete the line that earns a check, see it fail, restore, prove by sha256. A screenshot of a stub is never RED.

## Run
```
node scripts/verify-ui.mjs tests/ui/<ticket>.checks.json [--base http://localhost:3100]
```
Prints `PASS|FAIL [state] id (kind): reason`, exit 1 on any FAIL or capture error. Raw page-state JSON per state goes to `results/<ticket>/ui-capture-<state>.json`; keep it as the evidence.

## The 8 standard states
`d1440-light`, `d1440-dark` (1440x900); `m390-light`, `m390-dark` (390x844); `d1440-light-reduced` (1440x900, prefers-reduced-motion); `m390-dark-reduced`; `s360-light`, `s360-dark` (360x780, the dock's narrowest width). Defined in `lib/tooling/shotplan.js`. Theme is applied three ways: `set media` colour-scheme emulation, `localStorage.theme`, and `<html data-theme>` (plus a `dark` class), then a reload.

## Shots
```
MSYS_NO_PATHCONV=1 node scripts/shots.mjs --route / --ticket <T> [--states extra.json] [--only a,b]
```
Writes `results/<ticket>/shots/<route>-<state>.png`. Extras are `[{ "name": "nav-hover", "hover": "nav a", "theme": "dark" }]` (`hover` or `focus` takes a selector; default 1440x900, light). Per-route extras can live in `scripts/shots.config.json`. Git Bash turns a bare `/` argument into the Git install directory path; the script maps that back to `/`, but `MSYS_NO_PATHCONV=1` or `--route home` is cleaner. About 30 shots per review, and Read every one.

## Evidence and cleanup
Keep `red.out`, `green.out`, the `ui-capture-*.json` and the shots under `results/<ticket>/`. Each script closes its own session (`verify-<ticket>`, `shots-<ticket>`); if a run died, `agent-browser --session <name> close`. Never use `close --all`: it ends other workers' sessions.

## Gotchas and fallback
- First open of a fresh session can abort with `net::ERR_ABORTED`; the driver retries once.
- `localStorage` throws on `about:blank`; the driver sets the theme only after the page has loaded.
- Fixtures for the evaluator test are live captures in `tests/tooling/fixtures/verify-ui/`; re-record with `results/V5b/record-fixtures.mjs` when the collector shape changes (it writes to `results/V5b/recorded/`; copy over by hand).
- Fallback if agent-browser fails on a machine: puppeteer-core loaded with `createRequire` (never an absolute-path import) and the default Windows Chrome install under Program Files; log it in `results/<ticket>/fallback.md`. `ego-browser` is the named D33 fallback but is not scriptable from node here. Not needed on the machine that built this: agent-browser 0.45.0 did viewport, media emulation, eval, axe injection, hover, focus and screenshots.
