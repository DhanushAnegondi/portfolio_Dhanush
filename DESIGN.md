# Design: portfolio_dhanush, v3

The locked system for v3. Every Hallmark run and every builder reads this first. Change it on purpose
and in this file first; the file is the rule.

Rewritten 2026-12-09 in ticket V3 (PLAN s4). It replaces the v2 system entirely. The v2 site keeps
serving `/` with its own tokens until the swap (V24); v3 never imports them (D46, D54). Every open
choice went through antialgorithm and is logged with its rejected default in
`docs/v3/design-moves.tsv` (M01 to M18). Contrast values come from `results/V3/contrast.mjs`
(output `results/V3/contrast.out`); the V6b test on the built tokens is the final word.

## System

- Job: hire. Audience: hiring managers, recruiters and engineering leads skimming on a laptop in about
  a minute (PRODUCT.md, PLAN s1). Credibility over spectacle.
- Register: a quiet document page, Notion-level clean (owner). The surface reads at a glance; detail
  sits one hover, focus or disclosure away.
- One page, six sections in PLAN s3 order: Hero, Experience, Projects, Stack, Contact, Now. No top
  nav; one floating dock (D08). Route `/v3` until the swap, then `/`.
- Material, real only: name and facts from `kb/`, company marks from `public/logos/` (D14), repo trees
  from `content/trees/` (D23), the owner's own repo diagrams in `public/work/` where they exist, live
  GitHub data (D20). Absent: photographs of the owner, quotes, logo walls, any number beyond D49.
- Signature: the dither character (D06), drawn in the same 16 ink levels as every neutral on the page.
- Files: tokens in `app/(v3)/v3.css`, Tailwind names in `tailwind.v3.config.js` loaded through
  `@config` (D54), components in `components/home/`, primitives in `components/home/ui/` (D46).
  Builders' usage rules live in the `portfolio-design` skill, rewritten from this file in W5.

## Grammar

Stated once. Every anatomy entry below cites it as "Grammar:" and adds nothing that contradicts it.

### Surface ladder

| Level | Fill | Edge | Shadow | Used by |
|---|---|---|---|---|
| Ground | `--bg` | none | none | the page |
| Surface | `--surface` | optional hairline | none | in-flow containers: project folder card, timeline disclosure body, visitor turns in chat, kbd and inline code |
| Raised | `--bg` | hairline `--border` | `--elev` | floating layers only: dock, tooltip, hover card, palette, chat panel, toast |

- A surface never holds another surface (no card in a card). The only fill allowed inside a surface is a
  step back down to `--bg`: the folder card's paper sheet and an input well.
- Hover: on ground, an interactive row or tile takes `--surface`; on a surface it takes
  `--surface-hover`. Edges never change on hover.
- In-flow content never casts a shadow. `--elev` is the one elevation and belongs to raised layers.

### Border rule

- Hairline: 1px `--border`. Divides and edges containers. Decorative, no contrast minimum.
- Control edge: 1px `--border-strong`. Inputs, secondary buttons, toggles, the chat input. The only edge
  that must reach 3:1 (SC 1.4.11).
- Two exceptions to 1px, both semantic: the 2px `--focus` outline and the 2px current-role tick in the
  timeline.
- No thickened bottom borders, no double borders where two containers meet.

### Radius scale

| Token | px | Used by |
|---|---|---|
| `--r-1` | 4 | kbd, inline code, the send button inside the chat input |
| `--r-2` | 8 | buttons, inputs, dock items, palette rows, mark tiles, stack items, the folder's paper sheet, tooltips, timeline disclosure body |
| `--r-3` | 12 | dock, hover card |
| `--r-4` | 16 | project folder card, palette, chat panel |
| `--r-full` | 9999 | sticky year pills only |

- Outer = inner + padding whenever an inner rounded element sits 8px or less from the outer edge:
  dock 12 = item 8 + padding 4; folder card 16 = sheet 8 + inset 8; palette 16 = row 8 + padding 8;
  chat input 8 = send button 4 + inset 4. With more padding the outer takes the step for its size
  (small floating 12, large containers 16).
- Why 4px steps: at 4x scale one character pixel is 4 CSS px, so every corner is a whole number of
  character pixels (M07).

### Elevation

One value per theme, raised layers only.

- Light: `--elev: 0 1px 2px oklch(0.22 0.014 250 / 0.08), 0 12px 32px -12px oklch(0.22 0.014 250 / 0.24)`
- Dark: `--elev: 0 0 0 1px oklch(0.95 0.004 250 / 0.06), 0 16px 40px -12px oklch(0 0 0 / 0.72)`

Dark adds a faint ink ring because a shadow alone does not show on a dark ground.

### Space

- 4px base: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128. Component padding uses 8, 12, 16, 24 only.
- Section gap 128 desktop, 96 phone. One grid gap below the hero: 16 phone, 24 from 768px.
- Container 60rem, centred; gutters 24 from 768px, 16 below. At 1920 the gutters grow; the measure and
  the grids do not. Prose measure 36rem.

## Colour

Components use roles, never raw values. Every neutral is ink mixed into paper in oklab at k/16, the 17
levels a 4x4 Bayer dither can draw (M01); a theme is two inputs plus accent, ok, bad and mark-tile.
Ship the hex values below; the k/16 column records how they were made. Any change reruns
`results/V3/contrast.mjs`.

### Colour roles, light theme

| Role | Value | Made as | Used for |
|---|---|---|---|
| `--bg` | `#fafbfc` | paper, oklch(0.988 0.002 250) | ground, raised fills, the character's paper |
| `--surface` | `#eaebed` | ink 1/16 | in-flow containers, hover on ground |
| `--surface-hover` | `#dadbde` | ink 2/16 | hover on a surface, phone dock active fill |
| `--border` | `#caccce` | ink 3/16 | hairlines, spine, ticks |
| `--border-strong` | `#7e8286` | ink 8/16 | control edges, link underline |
| `--fg` | `#161b21` | ink, oklch(0.22 0.014 250) | heads, body, primary button fill, the character's ink |
| `--fg-muted` | `#54595e` | ink 11/16 | secondary lines, captions, inactive dock labels |
| `--fg-subtle` | `#7e8286` | ink 8/16 | icons only, never text |
| `--accent` | `#0063bd` | oklch(0.5 0.165 252) | focus, link hover, active dock item, current-role tick |
| `--accent-fg` | `#fafbfc` | paper | text on an accent fill, if one is ever needed |
| `--focus` | `#0063bd` | = accent | 2px focus outline |
| `--ok` | `#21763c` | oklch(0.5 0.12 150) | success text, always with a word |
| `--bad` | `#be2323` | oklch(0.52 0.19 27) | error text and error edges, always with a word |
| `--elev` | see Elevation | | raised layers |
| `--mark-tile` | `#fafbfc` | paper | fill behind company marks |

### Colour roles, dark theme

| Role | Value | Made as | Used for |
|---|---|---|---|
| `--bg` | `#0d1013` | paper, oklch(0.17 0.008 250) | as light |
| `--surface` | `#181b1e` | ink 1/16 | as light |
| `--surface-hover` | `#232629` | ink 2/16 | as light |
| `--border` | `#2f3235` | ink 3/16 | as light |
| `--border-strong` | `#727578` | ink 8/16 | as light |
| `--fg` | `#eceff1` | ink, oklch(0.95 0.004 250) | as light |
| `--fg-muted` | `#9ea1a3` | ink 11/16 | as light |
| `--fg-subtle` | `#727578` | ink 8/16 | icons only |
| `--accent` | `#6fb8f5` | oklch(0.76 0.115 245) | as light |
| `--accent-fg` | `#0d1013` | paper | as light |
| `--focus` | `#6fb8f5` | = accent | as light |
| `--ok` | `#6fd087` | oklch(0.78 0.14 150) | as light |
| `--bad` | `#f87e77` | oklch(0.73 0.15 25) | as light |
| `--elev` | see Elevation | | raised layers |
| `--mark-tile` | `#e6e8ea` | oklch(0.93 0.004 250) | light tile behind multi-colour marks (D14) |

### Contrast, computed

From `results/V3/contrast.out`, all 21 checks per theme pass.

- Text (min 4.5): light `--fg` 16.71 on bg, 14.52 on surface; `--fg-muted` 6.83 bg, 5.93 surface,
  5.11 surface-hover; `--accent` 5.76 bg, 5.00 surface; `--ok` 5.45 / 4.73; `--bad` 5.87 / 5.10; paper
  on the ink button 16.71. Dark: `--fg` 16.52 / 14.97; `--fg-muted` 7.34 / 6.65 / 5.85; `--accent` 8.95 /
  8.11; `--ok` 10.04 / 9.10; `--bad` 7.49 / 6.79.
- Non-text (min 3, SC 1.4.11): `--border-strong` light 3.74 bg, 3.25 surface; dark 4.12 / 3.73.
  `--focus` light 5.76 / 5.00; dark 8.95 / 8.11. `--fg-subtle` equals `--border-strong`. Accent icon on
  the phone dock's active fill: light 4.31, dark 7.13.
- The focus ring never sits against an ink button: its 2px offset always puts `--bg` between them.

### Colour rules

- The accent hue is the only hue outside ok and bad, and it has exactly four jobs: focus, link hover,
  active dock item, current-role tick (M04, M05). Never a button fill, badge, rule or heading.
- ok and bad are status only and always carry a word; colour never carries meaning alone.
- Brand colours appear only inside a mark, as image data from `public/logos/` or `simple-icons`; a
  brand hex under 3:1 on the current `--bg` falls back to `--fg`.
- Themes (D12): next-themes, `data-theme` on `<html>`, default system. Light values on
  `:root, [data-theme="light"]`, dark on `[data-theme="dark"]`, and dark again inside
  `@media (prefers-color-scheme: dark) { :root:not([data-theme]) }` so the page is right with scripting
  off. No hard-coded `data-theme` in markup.

## Type

- Faces: Google Sans Flex for everything a person reads; Google Sans Code for mono. Two families, two
  preloaded files (D31). Self-hosted; fallback `system-ui` with metric overrides so the swap stays under
  CLS 0.02.
- Sentence case everywhere. Heads one weight and one colour; no italic or coloured word inside a head.
- Labels, captions, table heads, tags and dock labels are the body face a step smaller, untracked.
- Mono: dates, paths, repo names, trees, fetch times, kbd. Never a head, a button or a label.
  `font-variant-numeric: tabular-nums` on dates and counts.
- `text-wrap: balance` on heads, `pretty` on prose.
- Links: `--fg` with a 1px `--border-strong` underline at 3px offset; hover turns text and underline
  `--accent` (colour, `--dur-1` 120ms). No arrow glued to link text.

| Role | Size / line | Weight | Tracking | Used for |
|---|---|---|---|---|
| display | 36 / 1.05 under 768px, 48 / 1.05 from 768px | 560 | -0.02em | the hero h1 only |
| h2 | 24 / 1.2 | 520 | -0.01em | section heads |
| h3 | 17 / 1.35 | 500 | 0 | entry, card and group titles |
| body | 16 / 1.6 | 400 | 0 | prose, intro, answers |
| small | 14 / 1.5 | 400, 500 on controls | 0 | secondary lines, buttons, dock labels |
| caption | 13 / 1.4 | 400 | 0 | tooltips, palette group names, helper text |
| mono | 13 / 1.4 (Google Sans Code) | 400 | 0 | dates, paths, trees, fetch times |

Refinement of PLAN s4: display splits 36 and 48 instead of 44 everywhere (M12). The name at 44px is an
estimated 366px, over the 328px phone column, so it would wrap; 48px holds it against a 256px
character. V13a measures the real width. All other sizes are PLAN's starting values, kept.

## Layers and scroll

| z | Layer |
|---|---|
| 0 | content |
| 10 | sticky year pills |
| 50 | dock |
| 60 | hover card, tooltip |
| 70 | chat panel |
| 80 | palette and its scrim |
| 90 | skip link while focused |

- `scroll-padding-top` = year pill height (24px) + 16 = 40px; PLAN s4 asks for at least + 8, the extra 8 keeps a
  focus ring clear of the pinned pill. `scroll-padding-bottom` = dock height + its
  12px offset + 16, so a focused element scrolled into view clears the dock (SC 2.4.11).
- `main` `padding-bottom` >= dock height + 32px.
- `overflow-x: clip` on `html`, `body` and the page wrapper, never `hidden`, never `100vw`, so sticky works.
- Hero height: content height, never `100vh`.

## Motion

- Library: motion 12, LazyMotion and `m` only (D01). GSAP for section reveals, Lenis for scroll (PLAN s4).
- Durations: `--dur-1` 120ms (press, colour), `--dur-2` 200ms (tooltip, hover card, dock indicator,
  disclosure content), `--dur-3` 320ms (chat panel, folder open), `--dur-4` 560ms (section reveal),
  `--dur-5` 1100ms (the intro blur-reveal from first word to last). One named exception:
  `--dur-theme` 240ms root crossfade (D12).
- Easing: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` for entries and exits;
  `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)` for on-screen movement (folder flap). Dock indicator:
  spring tuned to settle in `--dur-2` (200ms), bounce 0; reduced motion makes it instant.
- Only transform, opacity and filter animate. Never `transition: all`; never width, height, top, left.
- Exits are one duration step faster than entries. Nothing enters from `scale(0)`; popovers scale from
  0.98 at their trigger (origin-aware); dialogs centred.
- Hover motion only under `(hover: hover) and (pointer: fine)`. Pressables `scale(0.97)` on `:active`.
- Reveals: section head and first block fade up 12px once. Never on the h1, the dock or anything above
  the fold. Content is visible from first paint; a `<noscript>` style forces it visible.
- Refinements of PLAN s4: the palette opened by keyboard has no animation; opened by pointer, 120ms
  opacity only (M17). Tooltips wait 400ms the first time, then open instantly for 600ms after one
  closes. Disclosures open their layout at once and fade the content (M18).

### Reduced motion

| Effect | Normal | Reduced |
|---|---|---|
| Lenis | inertial scroll | off, native jumps |
| GSAP reveals | fade-up 12px once | none; content visible from first paint; `<noscript>` style forces visible |
| blur-reveal (intro) | per-word blur rise, 1100ms total | plain text |
| Dither character, Form A | bob, blink, eyes follow, noise settles to order, hello scale-in | one ordered frame, eyes centred, no blink, hello bubble instant |
| Dither character, Form B | eyes bob and follow inside the mouth, blink, hello rises from the mouth | one frame, eyes centred, no blink, hello bubble instant |
| Dock indicator, highlight | spring | instant |
| Card folder tilt | flap tilt + sheet crossfade | no tilt, opacity swap |
| Timeline disclosure | content fades in with a 4px rise | instant |
| animated-list, fade-through, skeleton | stagger, fade + blur, pulse | static, instant, static |
| Theme switch | 240ms crossfade | instant |
| Hover card, chat | scale 0.98 + fade | instant |
| Palette | none by keyboard, 120ms fade by pointer | instant |

## Character

The dither character (D06). Two forms are specified; V3b prototypes both, the owner picks one at G1,
G2 checks the build against the pick. The default this moves away from is a round blob or robot mascot
with big eyes, or a database cylinder with a face (M08, M09).

### Shared contract

- Buffer 64x64, drawn every frame as a grayscale source, then thresholded with a 4x4 Bayer matrix
  (Form A also with seeded noise). Output is 1-bit: ink or paper, nothing else.
- Ink = `--fg`, paper = `--bg`, read with `getComputedStyle` and resolved to sRGB at runtime (a 1x1
  canvas `fillStyle` round trip handles oklch). Re-read and redrawn synchronously on the `theme-change`
  event (D12), so no frame mixes themes. Under `forced-colors: active` use `CanvasText` and `Canvas`.
- Upscaled with `image-rendering: pixelated` at integer scales only: 128px (2x), 192px (3x), 256px (4x).
  The box has fixed `width` and `height`, so it reserves its space in SSR and adds no layout shift.
- Wrapper is `<button type="button" aria-label="Say hello">` holding a `<canvas aria-hidden="true">`.
  Pointer, touch, Enter and Space trigger hello. The word "hello" is announced once per press through
  a polite live region. The button has the standard focus outline.
- States: idle bob (1 buffer px, 3.2s sine), blink (eyes shut 120ms, random gap 2.5 to 6s), eyes follow
  the pointer (pupil clamped one pixel inside the socket, eased 120ms; on touch, toward the last tap),
  hello (bubble scales in from 0.9 over 200ms, holds 1.6s, the bubble's "hello" is bitmap text drawn
  into the buffer so it dithers too).
- Performance (D31): a frame costs 2ms or less; zero frames while off screen (IntersectionObserver) or
  while the tab is hidden; the rAF loop stops when idle states have nothing to draw.
- With scripting off the box is empty and reserved, never a spinner. Reduced motion: see the table.

### Form A, the tile

- Shape: a rounded square about 40 buffer px wide with the mark tile's corner ratio (radius one quarter
  of the side), standing on a one-pixel ground line. Two eye sockets in the upper half. The body carries
  a soft top-to-bottom luminance ramp so the dither has gray to work with.
- Method: at rest the threshold is a seeded noise field (fixed seed, so every load looks the same and
  nothing flickers): the body reads grainy. As the pointer comes within 320 CSS px the threshold blends
  from noise to the ordered Bayer matrix, so the grain settles into an even cross-hatch; at the button,
  fully ordered. Keyboard focus and hello set it fully ordered.
- Hello: the body squashes to 92% height and back (in buffer space), the bubble opens to its upper right.
- Why (M08): the owner's kb summary is making raw data trustworthy; noise settling into order is that
  sentence carried out by the dither method itself. The tile is the shape of the timeline's mark tiles
  and the dock items, so the character belongs to the page grammar.
- Risk: at 128px the noise-to-order change is subtle; V3b checks it reads at 2x.

### Form B, the pipe mouth

- Shape: the open end of a pipe seen nearly head on, a ring flange shaded with a dithered gradient, the
  pipe body running off the lower left edge of the buffer. Inside the mouth, solid ink. Two paper eyes
  with ink pupils look out of the dark.
- Method: ordered Bayer dither throughout. The pipe never moves; the occupant does. Idle bob and blink
  happen to the eyes inside the mouth; hover brings the eyes forward to the rim (110% in buffer space).
- Hello: the bubble rises out of the mouth.
- Why (M09): every role in `kb/experience/` is batch or streaming pipeline work; the character lives
  inside what he builds. Its value structure is inverted from Form A (paper eyes in ink), so the two
  forms differ in kind.
- Risk: the pipe pun is literal; it must stay a drawing of a place, not a logo for "data pipeline".

## Hero

Two compositions are specified; V3b prototypes each with both forms (2 x 2), the owner picks at G1.

Shared rules (both compositions)
- Contents: the h1 name, one title line (title and location in words, for example the role and city
  from `kb/profile.md`, no middle dot), the intro line from `content/home.md` (blur-reveal, D17), and two
  actions: Ask (primary, ink fill, opens the chat panel) and Email (secondary). The character.
- The h1 renders in SSR as plain, visible text at full opacity; it is the LCP node (D17). Only the intro
  line blur-reveals.
- No eyebrow, no rotating copy, no stat, no scroll cue, no backdrop. About 40 words on the first screen.
- At 1280 x 800 the name, the intro and both actions are visible above the dock without scrolling.
- Hero top padding 96px desktop, 48px phone. Ground only: no surface behind the hero.

### Composition A, the page icon

- One left-aligned column, max 36rem, inside the 60rem container. The right part of the container stays
  empty on purpose.
- Order: character at 128px (2x) in the slot a Notion page gives its icon, 24px gap, h1, 12px, title line
  (small, `--fg-muted`), 16px, intro (body, `--fg`), 32px, actions in a row with 12px gap.
- Hello bubble opens into the empty space to the character's right, never over text.
- Phone: identical, left aligned, character stays 128px.
- Fold at 1280 x 800: about 96 + 128 + 24 + 50 + 12 + 21 + 16 + 52 + 32 + 40 = 471px, clear of the dock.
- Why (M10): the owner's reference is Notion-level clean, and a Notion page is icon, title, body, left
  aligned. Risk: the character is small; it is a mark, not a show piece.

### Composition B, the gaze

- Desktop: a 12-column grid inside the container; text on columns 1 to 7, the character at 256px (4x)
  on columns 9 to 12, vertically centred on the text block.
- Text order as in A without the character: h1, title line, intro, actions.
- With no pointer present, the character's resting gaze aims at the Ask button. Pointer movement takes
  over; when the pointer leaves the hero the gaze eases back to Ask.
- Hello bubble opens above the character, never over the text column.
- Phone: the character at 192px (3x) sits above the text, right aligned, gaze down-left toward the
  actions.
- Why (M11): the assistant is the site's differentiator (PRODUCT.md); gaze points the eye at Ask
  without an arrow or a label. This is the safer of the two compositions because the split is common.

## Anatomy

### Dock (D08)

Grammar: raised layer, `--r-3` 12 around `--r-2` 8 items at 4px padding.
- Fixed, bottom centre, 12px above `env(safe-area-inset-bottom)`. The wrapper is
  `pointer-events: none`, the bar `auto`.
- `<nav aria-label="Sections">`: five section links in page order (PLAN s3), a 1px `--border` divider,
  then Ask and Theme. Links are real `<a href="#id">`; the current one has `aria-current="true"`, set by
  IntersectionObserver.
- Desktop (from 640px): five equal-width text items (96px, small 14/500) so activation changes no width;
  inactive labels `--fg-muted`, the active label `--fg`. A 2px x 24px `--accent` bar under the active
  label moves between items by `translateX` only (spring) (M14). Ask and Theme are 36px icon buttons
  with tooltips. Item height 36, dock height 44.
- Phone (under 640px): seven 44px icon targets, gap 0, dock 52px tall; 7 x 44 + 8 padding + divider fits
  the 328px column at 360px. Active item: a `--surface-hover` fill, moved by `translateX`, and its icon
  in `--accent`; plus `aria-current`.
- Hover: `--surface` fill on non-active items, instant colour. Press `scale(0.97)`.
- Hidden only while the chat input has focus on phones, or while the palette is open.
- Focus is never obscured by the dock: see Layers and scroll.

### Project card: the folder card

Grammar: surface (`--surface`, `--r-4` 16), the paper sheet is the one allowed step back to `--bg`
(`--r-2` 8 at 8px inset). No shadow, no ring, no blur.
- Grid: two columns from 768px (`minmax(0, 1fr)` tracks, 24px gap), one below. Six cards (D53). All
  cards in a row share the tallest height, so opening never shifts layout.
- Shape: a folder. A tab on the top left edge, joined to the body (the tab is part of the same surface,
  not a second container). The tab is a real `<button aria-expanded aria-controls>` labelled with the
  project name and "files".
- Front face (the flap): title (h3), kind line (small, `--fg-muted`: learning or portfolio project, as
  `content/work/` says), one-line summary (body), stack as up to four plain words in small
  `--fg-muted`. Actions row: GitHub link, or a disabled "Private" for a private repo; README; Ask.
- Behind the flap: the paper sheet (`--bg`) holding the repo's top-level tree from
  `content/trees/<slug>.json` in mono 13, at most 12 lines, then "and N more" where N is counted from
  the JSON. Where the repo has its own diagram in `public/work/`, it is the first sheet instead.
- Open: tab press, card hover, or focus anywhere in the card. The flap tilts back 10deg about its bottom
  edge (rotateX, perspective 800px) and fades out over 320ms while the sheet fades in with a 4px rise.
  The actions row never moves and is never covered.
- The tree is real text in the DOM (opacity, not display: none), so screen readers reach it.
- Touch: the tab is the trigger; a second tap closes. Reduced motion: opacity swap only.

### Experience timeline (D42)

Grammar: ground only; the disclosure body is a surface (`--r-2`); spine and ticks are hairlines.
- A 1px `--border` spine. Desktop: centred spine, entries alternate left and right in two columns with
  a 64px gutter, each pulled up 16px so they interleave. Phone: spine 7px from the left, entries 32px
  in from it.
- Tick connectors: 1px `--border`, horizontal, at the vertical centre of the mark tile, running from the
  spine to the tile's near edge: 32px on phone (entries sit 32px from the spine) and 32px on desktop
  (each column sits 32px from the centred spine across the 64px gutter).
  The current role's tick is 2px `--accent`; its dates read "to present", so the marker is never colour
  alone.
- Sticky year pills: `--bg` fill, hairline `--border`, `--r-full`, mono 13 tabular, z 10, pinned 8px
  from the top (M16).
- Entry: mark tile (32px, `--r-2`, hairline, `--mark-tile` fill; the employer's own mark from
  `public/logos/`, else a monogram in h3 weight; grayscale at rest, colour on entry hover or focus-within
  by `filter`, 200ms) (D14). Company as h3. Role and dates in mono 13 `--fg-muted`. One-line summary in
  body. A disclosure button "Highlights" (`aria-expanded`, chevron rotates by transform) opening a
  surface body with the highlights.
- Four roles and two degrees, nothing else (content canon). At most one sourced, rounded number per
  role (D49), and only in the disclosure.

### Stack grid

Grammar: ground; item hover takes `--surface`; tooltip is a raised layer.
- Two groups with h3 heads "At work" and "In projects" (PLAN s3), from `kb/skills.md`.
- Items in `repeat(auto-fill, minmax(9rem, 1fr))`, 8px gap. Item: 40px tall, `--r-2`, 20px logo from
  `simple-icons` in `--fg-subtle` plus the name in small `--fg`. On hover or focus the logo takes its
  brand colour (Colour rules fallback applies).
- A "where used" tooltip names the roles or projects from `kb/skills.md`, nothing else.
- Keyboard: one Tab stop per group, arrow keys move (roving tabindex); the tooltip shows on focus and
  closes on Escape.

### Now and contributions

Grammar: ground; no panels; rows separated by space, not rules.
- Contribution calendar, full width: square cells (no radius, they are pixels), 10px with 2px gaps, 53
  weeks from 768px, the last 26 weeks below. Levels in the ink ladder: empty `--surface`, then
  `--border`, `--border-strong`, `--fg-muted`, `--fg` (M13). The grid is `aria-hidden`; a text summary
  beside it carries the API's own total and the fetch time in mono caption.
- Below, two columns from 768px (7 and 5 of 12), stacked on phone:
  - "Pushed in the last 7 days": public repos from D20, each a row of repo name (mono, link),
    description (small `--fg-muted`), pushed date (mono tabular, right). Empty state says no public
    pushes in the last 7 days. Skeleton rows on this island only.
  - "On rotation" (D19): one track, cover 48px `--r-2`, title `--fg`, artist `--fg-muted`, a link to
    Spotify. No audio, no "listening now". Hidden in production while any row is a placeholder.

### Hover card

Grammar: raised layer, `--r-3` 12, padding 12, no inner element at the edge.
- On the Contact links (email, GitHub, LinkedIn). Opens after 400ms hover and immediately on keyboard
  focus; closes on Escape, pointer leave (100ms grace) and blur (SC 1.4.13).
- Content, descriptive only: the local mark (20px), the handle, one line from `kb/profile.md`. No counts,
  no follow button, no links inside, so the card never takes focus (`aria-describedby` from the link).
- Placement above the trigger (the dock is below), flips when there is no room; scales from 0.98 at the
  trigger, 200ms in, 120ms out. z 60.

### Command palette (D15)

Grammar: raised layer, `--r-4` 16 around `--r-2` rows at 8px padding.
- Cmd/Ctrl+K always opens it; `/` only when no input, textarea or contenteditable has focus. The footer
  holds a "Turn off / shortcut" text button (stored per browser) and kbd hints (SC 2.1.4).
- Modal dialog, width `min(36rem, 100% - 32px)`, 16vh from the top, over a scrim of `--bg` at 60%
  (`color-mix`). Focus trapped, Escape closes, focus returns to where it was.
- Input row 44px with a leading search icon and `aria-label`, separated from the list by a hairline.
- Rows 40px: icon (the one UI icon family for section and project rows; the local GitHub, LinkedIn and
  email marks for those three rows), label (small), kind on the right (caption `--fg-muted`). The
  highlighted row is `--surface-hover`. Group names in caption `--fg-muted`, sentence case.
- Rows: sections, projects, GitHub, LinkedIn, email, and last "Ask the assistant about" the typed text.
- Motion: none when opened by keyboard; 120ms opacity when opened by pointer (M17).

### Chat panel (visual shell only)

Grammar: raised layer, `--r-4` 16; visitor turns are surfaces (`--r-2`); the input is a control edge.
Chat logic, prompt, guards, limits and the 5-line cap are untouched (`lib/chat/**`, `app/api/chat/**`).
- Desktop: a side panel 24rem wide, 16px from the right, its bottom clear of the dock, height
  `min(40rem, 100dvh - 32px - dock clearance)`. Phone: a bottom sheet, full width, top corners 16, 85dvh;
  the dock hides while the input has focus (D08).
- Non-modal: `role="dialog"`, `aria-modal="false"`, labelled; focus moves to the input on open; Escape
  closes; focus returns to the opener. No trap, no inert page.
- Header: title in h3 ("Ask about Dhanush" or the content file's wording) and a 40px close icon button.
- Log: answers are body `--fg` on the panel; visitor turns are `--surface` wells, `--r-2`, right aligned,
  max 85% width.
- Status: a static caption "Writing an answer", no bouncing dots. Errors: `--bad` text saying what failed
  plus a Retry secondary button; a rate limit points to email.
- Composer: a visible caption label above, a 44px input (`--bg`, 1px `--border-strong`, `--r-2`), the send
  button inside it as an ink fill at 4px inset with `--r-1`.
- Opens from its trigger: desktop scales from 0.98 at the bottom right, phone slides up by
  `translateY(100%)`; 320ms in, 200ms out. z 70.

### Contact

Grammar: ground only.
- One line, then email, GitHub and LinkedIn as links with hover cards. No form.

### Controls: buttons, inputs, tooltips, kbd

Grammar: control edges are `--border-strong`; radii `--r-2` unless noted.
- Primary: `--fg` fill, `--bg` text, small 14/500, height 40 (44 under `pointer: coarse`), padding 0 16, no
  shadow. Hover mixes the fill 12% toward paper. One primary style on the page.
- Secondary: transparent, 1px `--border-strong`, `--fg` text, same size; hover `--surface` fill.
- Icon button: 40px square (44 coarse), icon `--fg-muted`, hover `--surface` fill and `--fg` icon,
  tooltip with its label.
- Every control has default, hover, `:focus-visible` (2px `--focus` outline, offset 2, instant), active
  (`scale(0.97)`), disabled, loading (`aria-busy`, the label changes to a word) and error states.
- Inputs: label above, helper or error below, never placeholder as label. Error: `--bad` edge and a
  written message.
- Tooltip: raised, `--r-2`, padding 4 8, caption, max 16rem.
- Kbd: `--surface`, hairline, `--r-1`, mono 13.
- Icons: one family, one stroke weight, 16 or 20px; the family is picked with the stack in V6. No emoji,
  no hand-drawn icon paths; brand marks come from `public/logos/` and `simple-icons`.

## Accessibility

Target WCAG 2.2 AA, checked in both themes and with reduced motion.
- Contrast: text 4.5:1 on `--bg` and `--surface`; control edges, focus and meaningful icons 3:1 (SC 1.4.11).
  Values in Colour; V6b retests the built tokens.
- Focus not obscured (SC 2.4.11): `scroll-padding-bottom` clears the dock and `scroll-padding-top` clears
  the year pills; the dock never covers a focused element; the chat panel closes on Escape and returns
  focus.
- Character key shortcuts (SC 2.1.4): `/` is focus-scoped and can be turned off from the palette footer;
  Cmd/Ctrl+K stays on.
- Content on hover or focus (SC 1.4.13): tooltips and hover cards are dismissible with Escape, hoverable,
  and persistent until dismissed.
- Targets: 44px on touch, at least 24px with spacing on desktop (SC 2.5.8).
- Keyboard: skip link to `main`; every control reachable; palette traps focus and restores it; chat
  panel non-modal.
- Real text stays in the DOM wherever a canvas draws; the character is a labelled button.
- Reflow at 320px with no horizontal scroll; checked at 320, 360, 390, 768, 1280, 1440, 1920.
- Forced colours: focus uses `outline`; the character reads system colours.

## Banned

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

## Floor and checks

- Hallmark's Floor binds without exception for v3. The stamp lines are the first lines of
  `app/(v3)/v3.css`.
- `sloplint --render` runs at the hero stage and on the page before handback.
- Each UI ticket writes `tests/ui/<ticket>.checks.json` and runs it red first (D56).
- Budgets (D31): LCP 2.0s or less, CLS 0.02 or less, INP 200ms or less on a 390px phone profile; two font
  files preloaded; character frame 2ms or less and zero frames off screen.

## Decisions history

Newest first.

- 2026-12-09, V3. v3 system written through antialgorithm (moves M01 to M18). Ink-and-paper ladder at
  k/16, blue accent on four jobs, ink primary button, Google Sans Flex and Google Sans Code, dock,
  folder cards, dqnamo-style timeline, two character forms and two hero compositions for G1. The v2
  system is superseded in full for v3; v2 keeps serving `/` until V24.
