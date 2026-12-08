---
name: portfolio-design
description: "The locked visual system for this portfolio (Console theme, blue family): colour tokens for the dark and light colourways, type, how each React Bits piece is tuned (GradientASCII backdrop, PillNav, TechText, SplitFlapText, ScrollStack, PaperCrumple), project cards, the hero Terminal, the chat launcher and panel, motion and accessibility rules, and what is banned (invented metrics, eyebrows, the evidence table). Use before writing or reviewing any page, component or CSS in app/ or components/."
---

# Portfolio design

`DESIGN.md` at the repo root is the rule and this skill is how to apply it. If they disagree,
DESIGN.md wins: fix this file. Tokens live in `app/globals.css` and Tailwind names in
`tailwind.config.js`. Never add a colour, font, radius, shadow or z-index that is not there.
Amend DESIGN.md first.

## Before you build

- Read DESIGN.md: the sections your component touches, plus Banned and Accessibility.
- Content comes from `content/` and `kb/` (through `lib/content`). Copy every fact exactly. If a
  fact is missing, leave it out and tell the lead. Never write a placeholder figure.
- Interactive behaviour comes from shadcn (`.claude/skills/shadcn-usage`); effects come from React
  Bits, vendored in `components/`. Edit vendored CSS and JS to read tokens, never to add hues.
- Scroll motion follows `.claude/skills/scroll-journey` where it applies.

## The page

One route, `/`: Hero, Experience, Projects, Skills, Education, Contact. No case-study route, no
lineage route, no evidence table. Education stays a plain list.

## Tokens to Tailwind

| Need | Class | Never |
|---|---|---|
| Ground / panel / deepest well | `bg-paper` / `bg-paper-2` / `bg-paper-3` | `bg-white`, `bg-black`, `bg-[#...]` |
| Heads, values / lead, chat answers / prose, labels | `text-ink` / `text-ink-2` / `text-muted-foreground` (a `p` is muted by default) | `text-gray-*`, `text-white` |
| Hairline / selected edge / control edge | `border-rule` / `border-rule-2` / `border-edge` | `border-gray-*` |
| Primary control, current role | `bg-signal text-signal-ink`, `bg-signal-soft`, `text-signal` (the accent: sky blue in dark, deep blue in light; not amber) | any literal hue |
| Instrument: dates, command names | `text-cool`, `bg-cool-soft` | cool as a fill |
| Status only | `text-ok bg-ok-soft`, `text-bad bg-bad-soft` | decoration |
| Faces | `font-sans`, `font-mono` (terminal, code, paths, dates) | mono on a label, head or button |
| Sizes | `text-section`, `text-title`, `text-lead`, `text-base`, `text-sm` | raw px, `text-7xl` |
| Radius | `rounded-card` 10, `rounded-control` 6, `rounded-chip` 4 | `rounded-2xl` |
| Width | `.container` | `max-w-7xl`, `w-screen`, `100vw` |
| Motion | `transition-colors duration-micro ease-out` | `transition-all`, animating width, height, top, left |
| Layers | `z-raised`, `z-dropdown`, `z-sticky`, `z-nav`, `z-modal`, `z-toast`, `z-tooltip` | `z-50`, `z-[999]` |
| Focus | the global 2px outline; on a primitive `focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus` | `outline-none`, ring replacements |

Other tokens: `--color-deep` (fills, card tint), `--color-sheet*` (README paper),
`--ascii-1..4` (backdrop palette). Weights: `font-normal` and `font-medium` only. No shadows.

Palette, dark: ground `#060a18`, ink `#f6f8ff`, accent `#38bdf8`, cool `#a5ecff`. Light: ground
`#f6f8ff`, ink `#0a1230`, accent `#1e3fd8`, cool `#0a6490`. Full table in DESIGN.md. Backdrop colours
are the owner's four: `#1e3fd8 #f6f8ff #a5ecff #38bdf8`.

## Components and how React Bits is tuned

- **Backdrop (GradientASCII, `SiteBackdrop`):** one fixed instance, palette `--ascii-1..4`, horizon,
  cellSize 18, density 0.8, dpr 1, `lightMode` in the light colourway. Scrim in `paper` from 0.42 to
  0.86 over 640px of scroll. Idle off screen; one still frame under reduced motion. Do not add a
  second full-screen effect.
- **Nav (PillNav, `SiteNav`):** five sections, Email, Theme. `--pn-*` mapped to tokens. Scroll spy
  marks the section. `.nav-band` (92% paper, hairline edge) backs the whole strip. Anchored sections keep `scroll-mt` clear of the nav.
- **Name (TechText):** two stacked lines on canvas; the h1 keeps the real text.
- **Section titles (SplitFlapText):** blank until in view, flips once; `.flap-title` sets face and
  tokens; `.flap-plain` keeps real text for AT and no-JS.
- **Hero Terminal:** the only window chrome on the site: title bar "~/dhanush", scrollback, input.
  Mono; accent prompt, cool command names; answers from `kb/` and `content/` only. Caret blink is
  the one allowed CSS loop. The chat panel is not a terminal.
- **Experience (ScrollStack, `ExperienceStack`):** useWindowScroll, smoothScroll off, itemDistance
  120, itemStackDistance 22, stackPosition 112 (132 under 64rem, below the strip), itemScale 0.04, baseScale 0.85,
  dimAmount 0.28, no blur, tilt or rotation, holdDistance 160, snap off. Cards use `.pcard`
  material, opaque, equal height. Logos in `public/logos` are masks over `--color-ink` at opacity
  0.1, as the card's last row below the bullets (inside the card, never cropped, never behind text). Rail 01 to 04 from 64rem; below it a strip with its own row above the pin line.
  Reduced motion: plain list, no rail.
- **Projects (`.pcard`, `ProjectCard`):** title, kind, one-line summary, at most four badges, bar of
  GitHub (disabled "Private" for private repos), README, Ask. README is a PaperCrumple sheet
  (Escape, Close and hold-release close it; focus returns). Show summary, three highlights and
  stack; never claim, measured, proof. Grid 3 / 2 / 1 columns at 64rem / 40rem.
- **Skills and Education:** `Badge` chips under `Separator`; Education a plain list.
- **Chat: floating launcher plus side panel dialog.** Fixed bottom-right, safe-area aware, 44px
  minimum, icon only under 40rem, "Ask my AI" above. The panel is a non-modal dialog
  (`aria-modal="false"`: label, focus moves in on open, Escape closes, focus returns; no focus trap).
  The input takes `border-muted-foreground` (the tinted panel puts `border-edge` under 3:1 in light). Visitor turns `bg-paper-3`, answers `text-ink-2`, a static "Answering"
  label, errors with words and Retry. Never styled as a terminal.
- **Buttons, inputs, chips:** start from `components/ui/button.jsx`, `input.jsx`, `badge.jsx`. All
  controls 44px. Label above inputs, error text below plus `aria-invalid`. Chips carry state or
  category only; anything clickable is a button. Links: base style, no glued arrow.
- **Headings and labels:** one weight and colour, no italic or coloured word, no eyebrow. Labels
  are sentence case, untracked, `text-sm`. No `uppercase`, no `tracking-*`, no middle-dot strings.

## Motion

- `motion/react` only. `MotionConfig reducedMotion="user"`. Reveals: `whileInView`, `once`, short,
  staggered on card grids, visible by default.
- Scroll progress through `useScroll` and motion values. No `scroll` listeners, no per-frame React
  state.
- Animate transform and opacity only. Reduced motion is static everywhere, including JS-driven
  pieces.

## Accessibility

- Text 4.5:1, control edges 3:1, measured on the rendered page over the backdrop and watermarks in
  both colourways, not from tokens alone. Worst nodes may only be occluded by fixed chrome.
- Real text stays in the DOM under canvas or tile renderings.
- Skip link, visible focus, 44px targets, no horizontal scroll at 320, 375, 768, 1280, 1440.

## Floor additions

1. Every fact comes from `content/` and `kb/PROVENANCE.md`, copied exactly. No invented metric,
   logo, quote or count.
2. No evidence table, stat block or big-number row.
3. Accent marks the primary control and the current role; cool marks instruments; ok and bad are
   status only. No amber.
4. Mono only in the terminal, code, paths and dates.
5. Logos only from `public/logos` (see `SOURCES.md`); no others.
6. No name on the banned-name list in `lib/chat/banned.js` appears anywhere in the UI.
7. No GitHub link or "view code" for a private repo.
8. No em dash in design-authored copy.
9. Check every screen in both colourways and under reduced motion.
10. No window chrome outside the hero Terminal, no decorative status dot, no eyebrow.

## Verify before handback

- No other `next build` or `next start` is running. `npm run build` passes; the console is clean on
  each route you touched.
- Screens at 375, 768, 1280x800, 1440 and 1920, both colourways. Look at them.
- With the page running:
  `node .claude/skills/hallmark/scripts/sloplint.mjs <changed files> --genre modern-minimal --render --url http://localhost:<port>/`.
  Set `CHROME_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe"` if needed. Fix every
  FAIL; waive a REFLEX only with a reason in the stamp.
- grep your diff for `uppercase`, `tracking-`, `shadow-`, `font-bold`, `font-semibold`,
  `transition-all`, `outline-none`, `#[0-9a-f]{3,6}`, `·`, em dashes and the banned names.
- Stop any server you started. You never mark your own work passed; `ui-inspector` reviews it.
