# Design: portfolio_dhanush

The locked system. Every Hallmark run and every builder reads this first. Change it on purpose
and in this file first; the file is the rule. Tokens live in `app/globals.css`, Tailwind names in
`tailwind.config.js`, usage rules in `.claude/skills/portfolio-design/SKILL.md`.

Rewritten 2026-11-16 to match the page as built. Rules the owner overrode are not carried
forward; the history is at the end.

## System

- Job: hire. Audience: hiring managers and recruiters. Credibility over spectacle.
- Theme: Hallmark Console, retuned to a blue family (owner, 2026-11-16). Amber is gone.
- Colourways: dark (the showcase, default) and light. Both are wired and both are checked.
- One page: `/`. Sections in order: Hero, Experience, Projects, Skills, Education, Contact.
  There is no case-study route and no lineage route. Neither is planned.
- Imagery: a fixed GradientASCII background, company and client logo marks (ink-tinted masks)
  in Experience, and the README sheet. No photographs, stock, testimonials or invented logos.
- Posture: a calm page over a vivid backdrop. Colour carries the hero; sections sit on a scrim.

## Colour

Source of truth: `app/globals.css`. Dark is `:root` and `[data-theme="dark"]`; light is
`[data-theme="light"]`. Components use the roles, never the hex.

| Role | Dark | Light | Used for |
|---|---|---|---|
| `--color-paper` | `#060a18` | `#f6f8ff` | ground |
| `--color-paper-2` | `#0c1226` | `#ffffff` | panels, popovers |
| `--color-paper-3` | `#030610` | `#e8edfb` | deepest well: inputs, terminal, scrim base |
| `--color-ink` | `#f6f8ff` | `#0a1230` | heads, values |
| `--color-ink-2` | `#d3dbf4` | `#26335e` | lead, chat answers |
| `--color-muted` | `#9eacd6` | `#4a5885` | paragraph prose (the `p` default), labels, captions |
| `--color-rule` | `#1b2547` | `#d5ddf3` | hairlines |
| `--color-rule-2` | `#2d3f7a` | `#8f9dc9` | link underline, selected edge |
| `--color-edge` | `#4d64b0` | `#7684b6` | control and input boundaries (3:1) |
| `--color-accent` | `#38bdf8` | `#1e3fd8` | the primary control, current role, terminal prompt, link hover |
| `--color-accent-ink` | `#04101f` | `#ffffff` | text on accent |
| `--color-accent-soft` | `#0b2a4d` | `#dbe5ff` | accent chip |
| `--color-focus` | `#a5ecff` | `#1e3fd8` | focus ring |
| `--color-cool` | `#a5ecff` | `#0a6490` | instrument: dates, command names |
| `--color-cool-soft` | `#0a2a3f` | `#dff3fb` | instrument chip |
| `--color-deep` | `#1e3fd8` | `#1e3fd8` | fills, card tint, glow |
| `--color-sheet`, `-ink`, `-muted` | `#f6f8ff`, `#0a1230`, `#4a5885` | same | the README paper, both colourways |
| `--color-ok` / `-soft`, `--color-bad` / `-soft` | oklch, see css | oklch, see css | status and errors only |
| `--ascii-1..4` | `#1e3fd8 #f6f8ff #a5ecff #38bdf8` | same | the GradientASCII palette (the owner's four colours) |

Signals. Accent marks the one primary control and the current role. Cool marks what an
instrument wrote: dates, command names. ok and bad are status only. There is no third signal.

Contrast, computed (results/T3d/notes.md, results/T3e/notes.md):

- Token pairs, dark: ink on paper 18.59, ink-2 14.29, muted 8.76, accent 9.21, cool 15.07,
  accent-ink on accent 8.92, edge on paper-2 3.33.
- Token pairs, light: ink on paper 17.33, ink-2 11.52, muted on paper-3 5.93, accent on paper-3
  6.50, cool on paper-3 5.54, accent-ink on accent 7.61.
- Over the live backdrop, worst pixel under each text node (T3d): dark 1280 min 4.43, light 1280
  min 2.59. Every node under 4.5 is occluded, either by the fixed nav (the Education line at
  y=53) or by the bottom-right launcher. No unoccluded node fails.
- Experience stack, top card over the logo watermark (T3e): dark 1280 min 6.61, dark 375 min 9.41,
  light 1280 min 4.90, light 375 min 4.90. The light date line first measured 3.99; moving the
  Indiana University mark below the date fixed it.
- The rule: any text over the backdrop or a watermark is measured on the rendered page, not from
  tokens. Below 4.5:1 is a defect unless the node is occluded by fixed chrome.

Colourway switching: `<html data-theme="dark|light">`, set by an inline head script from
`localStorage.theme` before paint. The toggle is the "Theme" item in PillNav.

## Type

- Faces: Host Grotesk (everything a person reads) and Atkinson Hyperlegible Mono (the terminal,
  code, paths, dates). Two families. Self-hosted from `@fontsource-variable/*`.
- Heads: Host Grotesk 500 only, tracking -0.03em, roman, sentence case. One weight, one colour; no
  italic or coloured word inside a head. The exceptions are the name (TechText) and section titles
  (SplitFlapText), which are canvas or tile renderings of the same face with real text for AT.
- Prose: `p` is muted; `.lead` is ink-2; a paragraph that must be ink says `text-ink`.
- Labels, captions, badges, nav: Host Grotesk 500, 14px, sentence case, untracked. No eyebrows, no
  tracked capitals.
- Mono: terminal output, code, paths, dates. Never a label, head or button.
- Links: ink with a 1px `rule-2` underline; hover turns accent and the underline takes the text
  colour. No arrow glued to the text.

| Role | Token | Tailwind |
|---|---|---|
| Hero name | TechText, canvas | n/a |
| Section title | `--text-flap` (26 to 48px) | SplitFlapText |
| Section head | `--text-section` | `text-section` |
| Item title (h3) | `--text-title` | `text-title` |
| Lead | `--text-lead` | `text-lead` |
| Body | `--text-md` 16px | `text-base` |
| Label | `--text-sm` 14px | `text-sm` |

## Space, shape, layers

- Space tokens `--space-3xs` to `--space-4xl` (2 to 144px). `.container`: 1440px cap, gutter 64px
  (24 under 60rem, 16 under 40rem). Sections use `--section-gap` (144px; 96 and 72 on small).
- Radius: `--radius-card` 10px, `--radius-pill` 6px (controls), `--radius-chip` 4px. 1px rules.
- Shadows: none. Blur is allowed only where a vendored effect needs it (the `.pcard` ring, the
  backdrop); it is never a surface shadow or glow around text.
- Layers: `--z-raised` 10, `--z-dropdown` 100, `--z-sticky` 200, `--z-sticky-nav` 300, `--z-modal`
  400, `--z-toast` 500, `--z-tooltip` 600. No other z-index.

## Components

### Background: GradientASCII

One fixed full-viewport instance (`SiteBackdrop`). Palette is `--ascii-1..4`, shape horizon,
cellSize 18, density 0.8, dpr 1. Light colourway uses `lightMode`. A scroll-linked scrim in `paper`
(motion `useScroll`) rises from 0.42 to 0.86 over the first 640px, so the hero is vivid and
sections are calm. Idle when off screen. Reduced motion draws one still frame. Nothing else on the
page may animate full-screen.

### Nav: PillNav

The five sections, Email and a Theme item. Collapses to its own menu button on small screens. Its
`--pn-*` variables are mapped to tokens in `SiteNav`. A scroll spy marks the current section. A 92%
paper band with a hairline bottom edge (`.nav-band`) backs the whole strip so nothing reads through
the gaps between the pills. Skip link to `#main`. Fixed nav height must stay clear of anchored sections (`scroll-mt`).

### Hero

The name (TechText, two stacked lines, canvas, real text in the h1), one line, links (email,
GitHub, LinkedIn), and the interactive Terminal beside it from 60rem, below it on small screens.
The line: "Senior Data Engineer in Los Angeles, making raw data trustworthy." The assistant is not a
field in the hero. The copy column sits on `.hero-scrim`, a 45% paper panel feathered at its edges,
so the line and links hold 4.5:1 (measured 7.3 or more) over the bright ASCII band while the
backdrop stays visible around it.

### Terminal

A real window in the hero only (owner decision): title bar "~/dhanush", scrollback, input line. Mono.
Accent for the prompt, cool for command names. Commands and answers come from `kb/` and `content/`
only. `ask` hands off to the assistant. The caret blink is the one permitted CSS loop; it stops
under reduced motion. Terminal chrome appears nowhere else, and the chat panel is not a terminal.

### Section titles: SplitFlapText

Blank until the heading enters view, then flips once. Reads `--font-display` and tokens through
`.flap-title`. The real heading text stays in the DOM (`.flap-plain`); with scripting off the board
is hidden and the plain text shows. Tiles carry a 1px `--color-rule-2` edge and no drop shadow.

### Experience: ScrollStack

One pinned card per role (`ExperienceStack`). Props are: useWindowScroll, smoothScroll off,
itemDistance 120, itemStackDistance 22, stackPosition 112 (132 under 64rem, below the strip), itemScale 0.04,
baseScale 0.85, dimAmount 0.28, no blur, tilt or rotation, holdDistance 160, snap off.
Smooth scroll stays off because it takes over the wheel and fights PillNav jumps. Cards use the
`.pcard` material, opaque so stacked cards do not show through, and share the tallest card's
height. Logos (`public/logos`, sources in `SOURCES.md`) are SVG masks over `--color-ink` at opacity
0.1: Cognizant, Indiana University, Liberty Mutual, Rocket Mortgage. The Liberty Mutual card adds
"Client: Liberty Mutual"; the Cognizant heading already names its client. Each mark is the card's
last row (right-aligned below the bullets and the client line, a width per logo), so it stays inside
the card, is never cropped and never crosses text at any width. A progress rail with 01 to 04 sits in the left
gutter from 64rem; under it a strip with its own row (solid paper, above the pin line) shows "02 / 04"
and the role name.
The numbering is a real sequence of four roles, not section scaffolding. Under reduced motion: a
plain list of four cards, no rail, no pinning.

### Projects: `.pcard`

After Uiverse red-stingray-37 (MIT). Translucent deep-blue tint, a blurred ring that slides and
sharpens on hover or focus-within (transform, not width or top), title, kind, one-line summary, at
most four stack badges, three buttons: GitHub (a disabled "Private" for a private repo, no link),
README, Ask. Content is summary, three highlights and stack. README opens a PaperCrumple sheet
textured from the content file; hold and release crumples it closed; Escape and a Close button also
close it; focus returns to the README button; the same text is in the dialog for screen readers.
Grid: 3 columns from 64rem, 2 from 40rem, 1 below.

### Skills and Education

Skills: groups separated by `Separator`, each skill a `Badge` chip on the edge token. Education: a
plain list of degrees with their detail line. Owner: leave Education as is. There is no journey
band and no sprites.

### Contact

A lead sentence and links: email, GitHub, LinkedIn. No form.

### Chat: floating launcher and side panel dialog

A fixed bottom-right launcher, safe-area aware, 44px minimum, icon only under 40rem and icon plus
"Ask my AI" above. It opens a side panel dialog that is non-modal: `role="dialog"` with
`aria-modal="false"`, labelled, focus moves to the input on open, Escape closes, and focus returns to
the launcher. There is no focus trap and no inert page behind it; the page stays usable. The input
carries a 1px `--color-muted` edge (the panel is tinted, so `--color-edge` measured 2.92:1 in light; muted
measures 4.5:1 or more). It is the assistant's way in, besides the terminal's `ask` command and the
project card's Ask button. The panel is not a terminal. Surface is paper-2 with a 1px rule;
visitor turns are paper-3 wells; answers are ink-2. A typing state is a static label, not bouncing
dots. Errors say what failed with a Retry button; a rate limit points to email. The launcher
covers the bottom-right corner on phones, so cards leave room for it.

### Buttons, inputs, chips

shadcn primitives in `components/ui/` supply behaviour; their variables point at the roles above.
Primary is accent fill with accent-ink text. Secondary is a 1px edge outline. All 44px tall. Inputs
have a visible label above and helper or error text below. Chips carry state and category only.
Every control has default, hover, `:focus-visible` (2px focus outline, offset 2, instant), active,
disabled, loading (`aria-busy`) and written error states.

## Motion

- Library: `motion/react`. `MotionConfig reducedMotion="user"` wraps the page.
- Reveals: `whileInView`, once, short, staggered across project cards. Content is visible by
  default; with scripting off, `.reveal` is forced visible.
- Scroll progress: `useScroll` into motion values (backdrop scrim, stack rail). Never a
  `scroll` event listener and never React state per frame.
- Only transform and opacity animate on our own elements. No `transition: all`. Easing is
  `--ease-out`; durations `--dur-micro` 120ms, `--dur-short` 220ms, `--dur-long` 420ms.
- Reduced motion: static everywhere. CSS ends all animation; JS-driven pieces (backdrop,
  ScrollStack, SplitFlap, caret) check the query and render a static path.
- Measured: hero at 60 fps, Experience stack at 60 fps (T3d, T3e).

## Content rule

- Every fact comes from `kb/` and `content/` and traces to `kb/PROVENANCE.md`. Nothing is invented:
  no metric, logo, quote or count. If a fact is missing, leave it out.
- Projects are shown as summary, three highlights and stack. Never as claim, measured and proof;
  there are no evidence tables, stat blocks or big-number rows.
- Role names follow the owner's canon: four roles, the current one at Talanton (client Liberty
  Mutual, from Sept 2025). No name on the banned-name list in `lib/chat/banned.js` appears
  anywhere in the UI.
- A private repo gets no GitHub link; show a disabled "Private".
- Design-authored copy uses no em dash.

## Accessibility

- Text 4.5:1 and control edges 3:1, measured on the rendered page in both colourways (see Colour).
- Real heading text stays in the DOM wherever a canvas or tile board draws it.
- Keyboard: skip link, a visible focus ring everywhere, no trap in the stack, the README sheet (native modal dialog) traps
  focus, restores it and closes on Escape; the chat panel is non-modal and traps nothing.
- Touch targets at least 44px. No horizontal scroll at 320, 375, 768, 1280 and 1440.
- Both colourways and reduced motion are checked for every change.

## Banned

- Invented metrics, logos, quotes or counts.
- The evidence table (Claim, Measured, Proof), stat blocks, a hero metric.
- Eyebrows, tracked capitals, small caps, middle-dot meta strings, decorative status dots.
- Amber or any hue outside the tokens; literal colours or `font-family` outside the token block
  (vendored React Bits CSS keeps neutral white and black shading alphas).
- Purple-to-blue gradients as decoration, gradient text, a card inside a card, emoji icons.
- `transition: all`; animating width, height, top or left; `overflow-x: hidden` or `100vw`.
- Pill tags over images, scroll cues, locale or weather strips, version footers.
- Terminal or OS window chrome outside the hero Terminal.

## Floor

Hallmark's 16-point Floor binds, with the owner exceptions above (the hero Terminal window, the
GradientASCII backdrop, one hard caret blink, the PillNav and card blur effects). Stamp lines stay
the first lines of `app/globals.css`. `sloplint --render --url <page>` runs before handback.

## Waivers

Stamped in `app/globals.css`, with evidence in `results/T3f/waivers.md`. Floor 58 (about 80 words
per screen) is a NOTE at the Experience stack, 194 words: the owner chose full bullets on the cards.
REFLEX 44c (the hero ends short of the screen, 579 of 900 at 1440) and 79 (the band under it): the
Experience stack follows the hero directly. REFLEX 77: Education and Contact are thin by choice
("leave Education as is"; Contact is a lead and links). The PillNav parked hover face
(`.pill-nav__face-alt`, aria-hidden) read 1.06:1 to sloplint; that is a Floor gate, so it is fixed
with `visibility: hidden`, not waived.

## Decisions history

Dated, newest first. Superseded lines are kept so the reasoning survives.

- 2026-11-16, T3f. Full-page review fixes: hero copy scrim, solid nav band, the stack's count strip
  on its own row, logo marks as the card's last row, non-modal chat panel stated, flat split-flap
  tiles, outside focus ring on pills, waivers recorded.
- 2026-11-16, T3e. Experience becomes a React Bits ScrollStack with ink-tinted logo masks and a
  01 to 04 rail; the scroll-filled timeline is removed.
- 2026-11-16, T3d. Blue family replaces amber. GradientASCII fixed backdrop with a scroll scrim,
  TechText name, SplitFlapText section titles, PillNav, `.pcard` project cards with a PaperCrumple
  README. GSAP, FaultyTerminal, DecryptedText, SpotlightCard and AnimatedContent are removed.
- 2026-11-16, T3c. Interactive Terminal in the hero (overrides the no-terminal rule for the hero
  only); floating "Ask my AI" launcher replaces the hero field, the Contact button and the nav
  pill. Skills and Education are chips and plain lists.
- 2026-11-16, owner. The evidence table is rejected (the lead's idea, not the owner's). The home
  page is Hero, Experience, Projects, Skills, Education, Contact. Case-study pages and the lineage
  page were never built and are dropped.
- 2026-11-15, checkpoint 1. Console theme with graphite and paper colourways, amber and cool
  signals, Split Studio, the evidence table as signature. Superseded entirely by the entries above,
  except the type faces, the token structure and the Floor.
