---
name: portfolio-design
description: "Usage rules for the v3 portfolio design system: the isolation rule (no components/ui, no v2 tokens), colour roles in light and dark, the surface, border, radius, elevation and space grammar, the Banned list, the G1 character pick (Form B pipe mouth, Composition B gaze) and an index into DESIGN.md. Use when writing or reviewing any v3 page, component or CSS in app/(v3)/, components/home/ or lib/<area>/."
---

# Portfolio design (v3)

`DESIGN.md` at the repo root is the rule; this skill is how to apply it. If they disagree, DESIGN.md wins: fix this file. Change a token, role or rule in DESIGN.md first (design-director), never here. Values below are copied from it and `results/V8/check.mjs` compares them.

## Isolation rule

- Isolation rule (D46, D54): v3 code never imports `components/ui/*` or v2 tokens or the v2 Tailwind config; tokens come from `app/(v3)/v3.css` through `tailwind.v3.config.js`. Copy a primitive into `components/home/ui/` instead.
- Components in `components/home/`, sections in `components/home/sections/`, logic in `lib/<area>/`, routes in `app/(v3)/`.
- Use roles only. No literal colour, no `font-family`, no radius, shadow, z-index or duration outside the token block. A missing token is a request to design-director, not an invention.
- Tailwind names are whatever `tailwind.v3.config.js` defines. Read it; do not guess a class.

## Before you build

- Read the DESIGN.md sections your component touches (index below), plus Banned and Accessibility.
- Content comes from `kb/` and `content/` through `lib/home/`. Copy every fact exactly. A number not in `kb/` is absent, never estimated. If a fact is missing, leave it out and tell the lead.
- JavaScript, the `@/` alias, server components by default, `"use client"` only where state or effects need it.
- Floor: `:focus-visible` on every control, a reduced-motion path for every effect, no horizontal scroll at 320 or any width in DESIGN.md Accessibility, no eyebrows, no invented numbers.
- Motion behaviour belongs to motion-engineer (`scroll-journey`); take durations and easings from DESIGN.md Motion.

## Grammar

DESIGN.md Grammar, stated once. Entries in Anatomy cite it.

Surface ladder:
- Ground: `--bg`, no edge, no shadow: the page.
- Surface: `--surface`, optional hairline, no shadow: in-flow containers.
- Raised: `--bg`, hairline `--border`, `--elev`: floating layers only (dock, tooltip, hover card, palette, chat panel, toast).
- A surface never holds another surface (no card in a card); inside one, the only fill is a step back to `--bg`.
- Hover: on ground an interactive row takes `--surface`; on a surface it takes `--surface-hover`. Edges never change on hover.

Border rule:
- Hairline: 1px `--border`. Divides and edges containers. Decorative.
- Control edge: 1px `--border-strong`. Inputs, secondary buttons, toggles. The only edge that must reach 3:1.
- Two 2px exceptions, both semantic: the `--focus` outline and the current-role tick.

Radius: `--r-1` 4, `--r-2` 8, `--r-3` 12, `--r-4` 16, `--r-full` 9999 (year pills only). Outer = inner + padding when the inner sits 8px or less from the edge.

Elevation, raised layers only:
- Light: `--elev: 0 1px 2px oklch(0.22 0.014 250 / 0.08), 0 12px 32px -12px oklch(0.22 0.014 250 / 0.24)`
- Dark: `--elev: 0 0 0 1px oklch(0.95 0.004 250 / 0.06), 0 16px 40px -12px oklch(0 0 0 / 0.72)`

Space: 4px base: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128. Component padding uses 8, 12, 16, 24 only. Section gap 128 desktop, 96 phone. Container 60rem, prose measure 36rem.

## Colour roles

Two themes, light and dark, one set of role names. Themes (D12): next-themes, `data-theme` on `<html>`, default system; no hard-coded `data-theme` in markup. Values live in `app/(v3)/v3.css`; contrast in DESIGN.md Colour.

| Role | Job |
|---|---|
| `--bg` | ground, raised fills, the character's paper |
| `--surface` | in-flow containers, hover on ground |
| `--surface-hover` | hover on a surface, phone dock active fill |
| `--border` | hairlines, spine, ticks |
| `--border-strong` | control edges, link underline |
| `--fg` | heads, body, primary button fill, the character's ink |
| `--fg-muted` | secondary lines, captions, inactive dock labels |
| `--fg-subtle` | icons only, never text |
| `--accent` | focus, link hover, active dock item, current-role tick: those four jobs only |
| `--accent-fg` | text on an accent fill, if one is ever needed |
| `--focus` | the 2px focus outline (= accent) |
| `--ok` | success text, always with a word |
| `--bad` | error text and error edges, always with a word |
| `--elev` | raised layers |
| `--mark-tile` | fill behind company marks (D14) |

- ok and bad are status only; colour never carries meaning alone.
- Brand colour appears only inside a mark from `public/logos/` or `simple-icons`.

## Character and Hero (G1 pick, D59)

- Built: Form B, the pipe mouth, in Composition B, the gaze. Coordinates, shading, eye offsets, bubble and polarity: DESIGN.md Character. Layout, gaze target and reduced motion: DESIGN.md Hero.
- Form A (the tile) is not built, a record only. Composition A (the page icon) is not built, a record only. No ticket builds either.
- Never re-derive a coordinate here; read DESIGN.md Character.

## Index into DESIGN.md

| Section | Read it when |
|---|---|
| System | scope, material, files |
| Grammar | any container, edge, radius, shadow, spacing |
| Colour | any colour, contrast, theme wiring |
| Type | any text, link or label |
| Layers and scroll | z order, sticky, scroll padding, overflow |
| Motion | any transition, reveal or reduced-motion path |
| Character | the dither character canvas |
| Hero | the first screen |
| Anatomy | one entry per component, below |
| Accessibility | before every handback |
| Banned | before every handback |
| Floor and checks | budgets, sloplint, checks.json |

Anatomy entries: Dock, Project card: the folder card, Experience timeline, Stack grid, Now and contributions, Hover card, Command palette, Chat panel (visual shell only), Contact, Controls: buttons, inputs, tooltips, kbd.

## Banned

Copied from DESIGN.md Banned.

- Invented metrics, quotes, testimonials, logo walls or counts; any number beyond D49 (one sourced,
  rounded number per role or project, never in the hero).
- Eyebrows, tracked capitals, small caps; middle-dot meta strings; arrows glued to link text;
  decorative status dots.
- v2 leftovers: the ASCII gradient backdrop and its scroll scrim, canvas-drawn name, split-flap section
  titles, the pill nav, the pinned role stack and its 01 to 04 rail, the blurred card ring, the crumpled
  README sheet, the hero terminal and any terminal or OS window chrome, amber, the v2 token names
  (`--color-paper`, `--color-ink` and the rest), and any import of `components/ui/*` or the v2 Tailwind
  config (D46, D54).
- Top navigation, full-page backdrops, wave grids, rotating hero copy, stat blocks, gradient text,
  purple-to-blue gradients, glows, glassmorphism, a card inside a card, emoji as icons.
- A second accent hue; accent on anything beyond its four jobs; brand colour outside a mark; literal
  colours or `font-family` outside the token block.
- Shadows on in-flow content; borders thicker than 1px except focus and the current-role tick.
- `transition: all`; animating width, height, top, left or grid rows; `overflow-x: hidden`; `100vw`;
  `100vh` heroes; animation on keyboard-opened UI; scroll event listeners.
- Mono for heads, buttons or labels; Inter or any third family; an italic word in a roman head.
- Placeholder as label; scroll cues; locale, clock or weather strips; version footers.
- "Listening now" or any live-audio claim; the Spotify API; audio.
- Em dashes in design-authored copy.
- A name on the banned-name list in `lib/chat/banned.js`, anywhere.

## Verify before handback

- The lead owns the dev server (port 3100) and builds; never start one.
- Write `tests/ui/<ticket>.checks.json`, run it red first (`verify-ui`), then green. Look at every shot, both themes, 390 and 1440, plus reduced motion.
- `node .claude/skills/hallmark/scripts/sloplint.mjs <changed files> --genre modern-minimal --render --url http://localhost:3100/` (v3 home is `/`, dev-only probe `/probe`; D72 swap). Fix every FAIL; waive a REFLEX only with a reason in the stamp.
- Grep your diff for `uppercase`, `tracking-`, `shadow-`, `font-bold`, `transition-all`, `outline-none`, `100vw`, `100vh`, `overflow-x: hidden`, hex colours, middle dots, em dashes and banned names.
- You never mark your own work passed; `ui-inspector` reviews it.
