# Design: portfolio_dhanush, v3

The locked system for v3. Every Hallmark run and every builder reads this first. Change it on purpose
and in this file first; the file is the rule.

Rewritten 2026-12-09 in ticket V3 (PLAN s4). It replaces the v2 system entirely. The v2 site and its
tokens were removed in the swap (V24a, V24b); v3 never imported them (D46, D54). Every open
choice went through antialgorithm and is logged with its rejected default in
`docs/v3/design-moves.tsv` (M01 to M18). Contrast values come from `results/V3/contrast.mjs`
(output `results/V3/contrast.out`); the V6b test on the built tokens is the final word.

## System

- Job: hire. Audience: hiring managers, recruiters and engineering leads skimming on a laptop in about
  a minute (PRODUCT.md, PLAN s1). Credibility over spectacle.
- Register: a quiet document page, Notion-level clean (owner). The surface reads at a glance; detail
  sits one hover, focus or disclosure away.
- One page, six sections in PLAN s3 order: Hero, Experience, Projects, Stack, Contact, Now. No top
  nav; one floating dock (D08). The site is at `/` (since the V24a swap, W15).
- Material, real only: name and facts from `kb/`, company marks from `public/logos/` (D14), repo trees
  from `content/trees/` (D23), the owner's own repo diagrams in `public/work/` where they exist, live
  GitHub data (D20). Absent: photographs of the owner, quotes, logo walls, any number beyond D49.
- Signature: the centred name over the hero's faint ASCII field (owner correction 2026-12-10; the dither
  character, D06, is removed, see Hero and Character).
- Files: tokens in `app/(v3)/v3.css`, Tailwind names in `tailwind.config.js` loaded through
  `@config` (D54), components in `components/home/`, primitives in `components/home/ui/` (D46).
  Builders' usage rules live in the `portfolio-design` skill, rewritten from this file in W5.

## Grammar

Stated once. Every anatomy entry below cites it as "Grammar:" and adds nothing that contradicts it.

### Surface ladder

| Level | Fill | Edge | Shadow | Used by |
|---|---|---|---|---|
| Ground | `--bg` | none | none | the page |
| Surface | `--surface` | optional hairline | none | in-flow containers: project card, timeline disclosure body, visitor turns in chat, kbd and inline code |
| Raised | `--bg` | hairline `--border` | `--elev` | floating layers only: dock, tooltip, hover card, palette, chat panel, toast |

- A surface never holds another surface (no card in a card). The only fill allowed inside a surface is a
  step back down to `--bg`: the project card's cover box and an input well.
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
| `--r-2` | 8 | buttons, inputs, dock items, palette rows, mark tiles, stack items, the project card's cover box, tooltips, timeline disclosure body |
| `--r-3` | 12 | dock, hover card, AWS services card |
| `--r-4` | 16 | project card, palette, chat panel |
| `--r-full` | 9999 | sticky year pills only |

- Outer = inner + padding whenever an inner rounded element sits 8px or less from the outer edge:
  dock 12 = item 8 + padding 4; project card 16 = cover 8 + inset 8; palette 16 = row 8 + padding 8;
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
| `--bg` | `#fafbfc` | paper, oklch(0.988 0.002 250) | ground, raised fills |
| `--surface` | `#eaebed` | ink 1/16 | in-flow containers, hover on ground |
| `--surface-hover` | `#dadbde` | ink 2/16 | hover on a surface, phone dock active fill |
| `--border` | `#caccce` | ink 3/16 | hairlines, spine, ticks |
| `--border-strong` | `#7e8286` | ink 8/16 | control edges, link underline |
| `--fg` | `#161b21` | ink, oklch(0.22 0.014 250) | heads, body, primary button fill |
| `--fg-muted` | `#54595e` | ink 11/16 | secondary lines, captions, inactive dock labels |
| `--fg-subtle` | `#7e8286` | ink 8/16 | icons only, never text |
| `--accent` | `#0063bd` | oklch(0.5 0.165 252) | focus, link hover, active dock item, current-role tick |
| `--accent-fg` | `#fafbfc` | paper | text on an accent fill, if one is ever needed |
| `--focus` | `#0063bd` | = accent | 2px focus outline |
| `--ok` | `#21763c` | oklch(0.5 0.12 150) | success text, always with a word |
| `--bad` | `#be2323` | oklch(0.52 0.19 27) | error text and error edges, always with a word |
| `--elev` | see Elevation | | raised layers |
| `--mark-tile` | `#fafbfc` | paper | fill behind company marks |
| `--cal-0` | `var(--surface)` | ink 1/16 | contribution day with no contributions |
| `--cal-1` to `--cal-4` | `#9be9a8`, `#40c463`, `#30a14e`, `#216e39` | GitHub's own light greens | contribution levels 1 to 4 (owner correction 2026-12-10) |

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
| `--cal-0` | `var(--surface)` | ink 1/16 | as light |
| `--cal-1` to `--cal-4` | `#0e4429`, `#006d32`, `#26a641`, `#39d353` | GitHub's own dark greens | as light |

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
- Owner correction 2026-12-10, pairs added by O1 (`results/O1-J/pairs.out`; `results/V3/contrast.mjs`
  rerun, `results/O1-J/contrast.out`, all 21 checks still pass because no existing role changed):
  - Lock mark, `--accent` on `--surface`: light 5.00, dark 8.11 (3:1 non-text floor).
  - Calendar greens on `--bg`, levels 1 to 4: light 1.39, 2.18, 3.20, 6.04; dark 1.71, 2.94, 6.01, 9.65.
    Adjacent levels differ by 1.20 to 2.05. Levels 1 and 2 are under 3:1 in both themes; the grid is
    `aria-hidden` and its text summary carries the total, so the greens are supplementary, as on GitHub.
  - Hero ASCII field: the darkest glyph pixel (`--fg-subtle` at the full 0.22 alpha over `--bg`) keeps `--fg`
    at 13.11 light, 13.17 dark and `--fg-muted` at 5.36 light, 5.85 dark. Behind the name the alpha is about a
    third of that.
  - Stack marks: each brand hex is tested at 2:1 against `--bg` of a theme (the mark sits beside its name, so
    this is a shape-visibility floor, not a text-contrast claim). Light: 3 of the 24 marks fall back to `--fg`
    (Linux, ClickHouse, DuckDB); dark: 1 does (Kafka).

### Colour rules

- Owner correction 2026-12-10. The accent hue is the only UI hue outside ok and bad, and it has exactly five
  jobs: focus, link hover, active dock item, current-role tick (M04, M05), and the lock mark of the
  confidential current role in the timeline (owner-approved exception, O1-E). Never a button fill, badge,
  rule or heading. The lock and the tick sit on the same entry, so the accent still marks one thing: the
  current role.
- ok and bad are status only and always carry a word; colour never carries meaning alone.
- Owner correction 2026-12-10: marks are in colour at rest (owner direction: the page read black and white).
  Brand colours appear only inside a mark, as image data from `public/logos/` or `simple-icons`. A
  `simple-icons` mark takes its brand hex in a theme when that hex reaches 2:1 on that theme's `--bg`
  (a shape-visibility floor: the mark sits beside its name), else that theme's `--fg` (`lib/logos.js` `brandColours`,
  `MIN_CONTRAST` 2). Image marks (`public/logos/`, the AWS files) show as drawn; a mark with a light and a dark
  file swaps by theme.
- Data colour (owner correction 2026-12-10): the contribution calendar uses GitHub's own greens, `--cal-1`
  to `--cal-4` per theme, `--cal-0` = `--surface`. They are data levels, not an accent: used by the calendar
  cells only, never on text, controls or rules.
- Themes (D12): next-themes, `data-theme` on `<html>`, default system. Light values on
  `:root, [data-theme="light"]`, dark on `[data-theme="dark"]`, and dark again inside
  `@media (prefers-color-scheme: dark) { :root:not([data-theme]) }` so the page is right with scripting
  off. No hard-coded `data-theme` in markup.

## Type

- Faces: Google Sans Flex for everything a person reads; Google Sans Code for mono. Two families, two
  preloaded files (D31). Self-hosted, `display: optional` (D71, owner; supersedes the swap in D02): a face
  that is late for first paint is not swapped in, that view keeps the fallback, and the next view uses the
  cached face, so the font never shifts layout. Fallbacks are metric-adjusted local faces, one per weight
  band (`Google Sans Flex Fallback` over Arial and Arial Bold, `Google Sans Code Fallback` over Courier
  New; numbers from `scripts/font-metrics.mjs`), then `system-ui`. Android has no Arial and falls to
  `system-ui` unadjusted (looks only, no shift under optional).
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
- Owner correction 2026-12-10: the blur-reveal intro and the folder flap are removed with the character and
  the folder card.
- Durations: `--dur-1` 120ms (press, colour), `--dur-2` 200ms (tooltip, hover card, AWS services card,
  dock indicator, disclosure content), `--dur-3` 320ms (chat panel), `--dur-4` 560ms (section reveal).
  `--dur-5` 1100ms is still declared in `v3.css` but has no user since the blur-reveal went. One named
  exception: `--dur-theme` 240ms root crossfade (D12). Under reduced motion every `--dur-*` is 0ms.
- Easing: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` for entries and exits;
  `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)` for on-screen movement (now only the skeleton pulse). Dock
  indicator: spring tuned to settle in `--dur-2` (200ms), bounce 0; reduced motion makes it instant.
- Hero ASCII field (owner correction 2026-12-10): a canvas loop, not a token duration. At most 24 frames a
  second; types the field in once, then re-types one whole word every 420ms. It runs no frames off screen or
  in a hidden tab. Values in Hero.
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

Owner correction 2026-12-10: the blur-reveal, dither character and card folder rows are gone with their
effects; the hero ASCII field row is new; the AWS services card joins the hover card row. The `Key` column
is the key in `lib/motion/reduced.js` (`REDUCED`), which `tests/motion/reduced.test.mjs` holds to this table.

| Effect | Key | Normal | Reduced |
|---|---|---|---|
| Lenis | `lenis` | inertial scroll | off, native jumps |
| GSAP reveals | `reveals` | fade-up 12px once | none; content visible from first paint; `<noscript>` style forces visible |
| Hero ASCII field | `asciiField` | types in row by row at up to 24fps, then re-types one whole word every 420ms | static-frame: the full field painted once, no loop |
| Dock indicator, highlight | `dockIndicator` | spring | instant |
| Timeline disclosure | `timelineDisclosure` | content fades in with a 4px rise | instant |
| animated-list, fade-through, skeleton | `listFade` | stagger, fade + blur, pulse | static, instant, static |
| Theme switch | `themeSwitch` | 240ms crossfade | instant |
| Hover card, AWS services card, chat | `hoverCardChat` | scale 0.98 + fade | instant |
| Palette | `palette` | none by keyboard, 120ms fade by pointer | instant |

The project card has no hover state and the calendar tooltip has no motion (an instant show), so they
need no row.

## Character

Owner correction 2026-12-10: removed. The character, its gaze and its hello are no longer on the page; the
code (`components/home/DitherCharacter.js`, `lib/dither/*`) is deleted. Everything below is a record of
what was built at G1 and G2 and binds nothing. The hero's decoration is now the ASCII field (Hero).

The dither character (D06). Was built: Form B, the pipe mouth (D59, the owner's pick at G1 from the V3b
prototypes, `results/V3b/arena.md`). G2 checks the build against this section. Form A stays below as
a record only. The default this moves away from is a round blob or robot mascot with big eyes, or a
database cylinder with a face (M08, M09).

### Shared contract

- Buffer 64x64. Coordinates are integer buffer pixels, origin top left, x right, y down; ranges are
  inclusive. A pixel (x, y) is tested at its centre: "inside ellipse c (cx, cy), r (rx, ry)" means
  ((x + 0.5 - cx) / rx)^2 + ((y + 0.5 - cy) / ry)^2 <= 1.
- Dither: a pipe pixel holds a lightness k/16. It draws paper when k/16 > T(x, y), else ink, with
  T(x, y) = (B[y mod 4][x mod 4] + 0.5) / 16 and B = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9],
  [15, 7, 13, 5]]. So k/16 draws exactly k paper pixels in every 4x4 cell, the palette's 17 levels
  (M01). Output is 1-bit: ink or paper, nothing else.
- Ink = `--fg`, paper = `--bg`, read with `getComputedStyle` and resolved to sRGB at runtime (a 1x1
  canvas `fillStyle` round trip handles oklch). Re-read and redrawn synchronously on the `theme-change`
  event (D12), so no frame mixes themes. Under `forced-colors: active` use `CanvasText` and `Canvas`.
  Which parts take which colour: Form B, Colour.
- Upscaled with `image-rendering: pixelated` at integer scales only: 192px (3x) under 768px, 256px (4x)
  from 768px. The box has fixed `width` and `height`, so it reserves its space in SSR and adds no
  layout shift. The 64x64 buffer is painted offscreen and drawn nearest-neighbour (smoothing off) onto the visible canvas, whose backing store is its CSS size x `devicePixelRatio` (same pixels as a 64x64 canvas at integer DPR; PLAN V13a check; lead default S3 W8).
- Wrapper is `<button type="button" aria-label="Say hello">` holding a `<canvas aria-hidden="true">`.
  Pointer, touch, Enter and Space trigger hello. The word "hello" is announced once per press through
  a polite live region. The button has the standard focus outline.
- Rounding: R(v) = sign(v) * round(|v|), half away from zero, everywhere a continuous value becomes a
  buffer pixel. Easing toward a target each frame: value += (target - value) * (1 - exp(-dt / 55ms)),
  about 90% in 120ms.
- Performance (D31): a frame costs 2ms or less. The pipe is thresholded once at mount into a 64x64 bit
  mask (it does not depend on the theme; a theme only changes the two colours). Each frame copies the
  mask, writes the bore, eyes and bubble, then one `putImageData`. Zero frames while off screen
  (IntersectionObserver) or while the tab is hidden; under reduced motion no loop runs.
- With scripting off the box is empty and reserved, never a spinner. Reduced motion: see the table and
  Hero, Composition B.

### Form B, the pipe mouth (built)

- Picture: the open end of a flanged pipe seen nearly head on, the body running off the lower left of
  the buffer. Inside the bore it is dark; two eyes look out. The pipe never moves; only the occupant
  does.
- Why (M09): every role in `kb/experience/` is batch or streaming pipeline work; the character lives
  inside what he builds. Its value structure is paper eyes in a dark opening.
- The drawing pass V3b asked for: its pipe read as a hooded creature because the body was as wide as
  the ring. Here the flange face is 6px wider than the body on each side, shows a 2px solid edge at its
  lower left (the flange's thickness) and carries eight bolts, so it reads as a pipe end: a place, not a
  creature and not a logo for "data pipeline". The obvious fix, a thicker outline, was rejected: it
  makes the hood darker without making it a pipe.

Layout in the buffer

| Part | Rule | Box (x, y) |
|---|---|---|
| Hello bubble | see Hello bubble; drawn only during hello | x 28-62, y 2-18 |
| Flange face | inside ellipse c (40, 38), r (20, 18) | x 20-59, y 20-55 |
| Flange edge | inside ellipse c (38, 40), r (20, 18), not face | drawn part x 18-50, y 30-57 (ellipse box x 18-57, y 22-57); visible as a 2px crescent lower left |
| Body | inside any ellipse c (40 - 0.74t, 38 + 0.67t), r (14, 13) for integer t from 2 to 64, not flange; t = the smallest match | runs off the left edge and the bottom edge |
| Bore | inside ellipse c (40, 39), r (14, 12) | x 26-53, y 27-50 |
| Eyes at rest | two 7x9 bitmaps, top-left pixels (30, 34) and (43, 34) | x 30-36 and 43-49, y 34-42 |

The pipe fills x 0-59, y 20-63. Rows 0-19 belong to the bubble and are paper at rest, so the drawing's
mass sits in the lower two thirds of the box; place the box, never re-centre the drawing.

Pipe shading, in this order (later wins), lightness k/16

1. Body: k = clamp(R(5 - 2u - 3t / 64), 2, 6), u = ((x + 0.5 - 40) * 0.67 + (y + 0.5 - 38) * 0.74) / 14.
2. Flange edge: k = 0.
3. Flange face: k = R(11 + 3 cos(a + pi / 4)), a = atan2(y + 0.5 - 38, x + 0.5 - 40): 14 at the upper
   right, 8 at the lower left.
4. Outlines, k = 0: the silhouette (a pipe pixel with a 4-neighbour outside body, edge, face and bore;
   pixels beyond the buffer edge count as pipe, so the body runs off open), and the face outline (a face
   or bore pixel with a 4-neighbour outside both).
5. Bolts, k = 0: eight 2x2 blocks with top-left pixels (56, 37), (51, 48), (39, 52), (27, 48), (22, 37),
   (27, 26), (39, 22), (51, 26); that is floor(40 + 17 cos b - 0.5), floor(38 + 15 sin b - 0.5) for
   b = 0, 45 ... 315 degrees.
6. Bore: never dithered. The bore rim (a bore pixel with a 4-neighbour outside the bore) is ink; the
   rest of the bore is the dark colour (Colour).

Eyes and pupils

- Eye bitmap, 7x9, X = eye white, `.` = bore:

```
..XXX..
.XXXXX.
XXXXXXX
XXXXXXX
XXXXXXX
XXXXXXX
XXXXXXX
.XXXXX.
..XXX..
```

- Pupil: a 3x3 block on eye columns 2 + ox to 4 + ox, rows 3 + oy to 5 + oy (rows and columns from 0).
- Allowed offsets: |ox| <= 1, |oy| <= 2 and |ox| + |oy| <= 2, eleven positions; each leaves an eye-white
  pixel between the pupil and the bore on every side. From the gaze vector g (Hero): ox = R(gx),
  oy = R(2 gy); clamp ox to -1..1 and oy to -2..2; if |ox| + |oy| = 3, move oy one step toward 0. Both
  eyes always share one offset.
- Eye pair top-left pixels: (30 + lx, 34 + ly + bob) and (43 + lx, 34 + ly + bob). Every combination
  of lx -2..2, ly -1..1 and bob 0 or -1 keeps every eye pixel inside the bore and off its rim.
- Idle bob: bob = -R((1 + sin(2 pi t / 3200ms)) / 2), so the eyes sit 0 or 1px higher on a 3.2s cycle.
- Blink: eyes shut 120ms, random gap 2.5 to 6s. A shut eye draws only its row 4 (a 7px slit) in the
  eye-white colour; the rest of its box is bore.
- Lean (replaces the earlier "forward to 110%", which gave non-integer eyes): while a mouse or pen
  pointer is over the character button, or the button has `:focus-visible`, f eases 0 to 1, else back to
  0; lx = R(2 f gx) in -2..2, ly = R(f gy) in -1..1. Touch never leans.

Hello bubble

- Drawn into the buffer over everything, never outside the canvas, so it cannot cover the text column
  or leave the box at any width. One direction for every layout: upper right of the pipe, tail at the
  bubble's lower left pointing down at the bore.
- Body: x 28-62, y 2-14, minus the four corner pixels (28, 2), (62, 2), (28, 14), (62, 14). 1px ink
  outline, solid paper fill (never dithered: a dithered fill broke the letters in V3b).
- Tail (o = ink outline, f = paper fill): y 14: x 34-36 f (opens the bottom edge); y 15: 33 o, 34-36 f,
  37 o; y 16: 33 o, 34-35 f, 36 o; y 17: 33 o, 34 f, 35 o; y 18: 33-34 o. Tip (34, 18), one row clear of
  the flange (y 20).
- Text: "hello" in ink, 5x7 bitmap glyphs, glyph i (0 to 4) on x 31 + 6i to 35 + 6i, y 5-11 (1px
  between letters, 2px inside the outline). Glyphs, X = ink:

```
h       e       l       o
X....   .....   .XX..   .....
X....   .....   ..X..   .....
X.XX.   .XXX.   ..X..   .XXX.
XX..X   X...X   ..X..   X...X
X...X   XXXXX   ..X..   X...X
X...X   X....   ..X..   X...X
X...X   .XXX.   .XXX.   .XXX.
```

- Motion: on press the bubble scales 0.9 to 1 about the tail tip and rises from 18 rows lower (tip at
  y 36, in the bore) to its place over 200ms `--ease-out`, sampled nearest-neighbour in buffer space
  each frame; it holds 1600ms, then clears in one frame. A press during a hello restarts the hold.
  Reduced motion: in place at once, same hold.

Colour

- Polarity: compare the relative luminance of the resolved ink and paper; dark = the lower, light = the
  higher. Light theme: dark = `--fg`. Dark theme: dark = `--bg`. Forced colours use the same rule on
  `CanvasText` and `Canvas`, so the bore stays dark in every scheme. Recomputed on `theme-change`.
- No new role. Every pair below is `--fg` against `--bg`: 16.71:1 light, 16.52:1 dark
  (`results/V3/contrast.out`), over the 3:1 non-text floor; no colour changed, so contrast.mjs was not
  rerun.

| Part | Light theme | Dark theme |
|---|---|---|
| Ground around the pipe | `--bg` | `--bg` |
| Pipe body and flange face dither | `--fg` dots on `--bg` | `--fg` dots on `--bg` |
| Outlines, flange edge, bolts, bore rim | `--fg` | `--fg` |
| Bore interior | `--fg` | `--bg` |
| Eye whites, blink slit | `--bg` | `--fg` |
| Pupils | `--fg` | `--bg` |
| Bubble fill | `--bg` | `--bg` |
| Bubble outline and text | `--fg` | `--fg` |

- Why: the plain swap (everything ink becomes `--fg`) turned the bore light and the pupils dark in V3b's
  dark theme, a pale hooded figure. Holding the bore dark keeps "looking out of the dark" in both
  themes with the same two colours. In dark theme the pipe itself reads as a lit object on a dark
  ground, which is correct for a pipe.

### Form A, the tile (not built, G1, D59)

A 40px rounded tile whose seeded-noise dither settled into ordered Bayer as the pointer neared (M08).
At G1 it read as static at rest and its eyes were lost in the grain (`results/V3b/arena.md`). Record
only; no ticket builds it and nothing above depends on it.

## Hero

Owner correction 2026-12-10 (built in O1-B). The dither character, its gaze and the blur-reveal intro are
removed. The name is centred over a faint ASCII field. Code: `components/home/sections/Hero.js` (server
component, all copy), `components/home/HeroShell.js` (the section, the Ask click, the field mount),
`components/home/AsciiField.js` (the canvas), `lib/hero/ascii.js` (pure logic: grid, tokens, typing order,
weight, re-type).

Rules
- Contents, in this order: the h1 name; the title line, the `kb/profile.md` title and location joined by a
  comma ("AI Data Engineer, United States"; no middle dot); the hero sentence from `content/home.md`
  ("Currently working on vision transformers."); two actions, Ask (primary, ink fill, opens the chat panel
  through `assistant:open` with source `hero`) and Email (secondary, the `kb/profile.md` mailto link). About
  14 words.
- The h1 is plain, visible, full-opacity text in the SSR HTML and is never inside a Reveal (D17). Nothing in
  the hero starts hidden.
- No eyebrow, no rotating copy, no stat, no scroll cue. The ASCII field is the hero's one backdrop (owner
  override 2026-12-10 of "no backdrop"; see Banned).
- At 1280 x 800 the name, both lines and both actions are visible above the dock without scrolling.
- Ground only: no surface behind the hero.

Layout
- `<section id="top" aria-labelledby="top-title">`, `position: relative` and `isolation: isolate`, a flex
  column centred on both axes, text centred.
- Height: at least 48svh under 768px and 60svh from 768px, the content centred inside. The section is pulled
  up 48px (phone) and 32px (from 768px) against `main`'s top padding, so the hero still starts 48px and 96px
  from the top.
- Text order: h1 (display, `text-wrap: balance`, `--fg`), 12px, title line (body 16, `--fg-muted`), 8px, hero
  sentence (body 16, `--fg`, max width the 36rem measure, `text-wrap: pretty`), 32px, actions in a centred
  row with a 12px gap that wraps when it has to.

ASCII field
- What: a monospace grid of code-like tokens (SQL keywords, operators, brackets and a few short words; the
  `TOKENS` list in `lib/hero/ascii.js`) drawn on one canvas behind the text. Decorative only: the tokens are
  never a name, a claim or a number given as a fact. The wrapper is `aria-hidden`, `pointer-events: none`,
  `position: absolute; inset: 0`, `z-index: -10` inside the isolated section, clipped to it.
- Grid: cells 10 x 16 CSS px in the mono face at mono 13; `ceil(width / 10)` columns by `ceil(height / 16)`
  rows of the section. Each row is its own seeded run of tokens separated by spaces; the seed is fixed (20),
  so every load shows the same field. The canvas backing store is its CSS size times `devicePixelRatio`,
  capped at 2.
- Colour: `--fg-subtle`, read with `getComputedStyle`, at alpha 0.22 times a weight. No new role. The weight
  multiplies two terms:
  - Radial dim behind the name: an ellipse centred at 50% across and 42% down the field, radii 30% and 22%
    of its width and height. The weight is 0.35 at the centre and rises by smoothstep to 1 at the rim and
    beyond.
  - Edge fade on all four sides: smoothstep over the outer 18% of each axis, so the field has no visible box.
  The glyph alpha therefore runs from 0 at the edges to about 0.077 behind the name and 0.22 at most.
  Contrast over it: Colour, Contrast computed.
- Typing: the field types in left to right, row by row, `max(8, ceil(0.6 x columns))` cells per frame. Once
  full, every 420ms one random cell is picked and the whole run of non-space characters under it (same row)
  is replaced by another token word of the same length. A re-type never writes a partial word; a cell on a
  space, or a word with no same-length partner, is skipped.
- Frame budget: at most 24 frames a second. Zero frames while the section is off screen
  (IntersectionObserver) or the tab is hidden; it resumes when either changes back.
- Loading: `next/dynamic` with `ssr: false`, so the field is not in the SSR HTML and mounts after hydration;
  it adds nothing to first paint or LCP. With scripting off the hero is the text alone.
- Resize: re-laid out 120ms after the last ResizeObserver change, keeping how far it had typed. Theme: a
  MutationObserver on `data-theme` and `class` of `<html>` re-reads `--fg-subtle` and repaints what is typed.
- Reduced motion: read once at mount; the full field is painted once (`data-mode="static"`) and no loop runs.

Records (superseded 2026-12-10, nothing builds them)
- Composition B, the gaze (D59, built at G1 and G2): the character at 256px beside a left-aligned text
  column, its eyes aimed at Ask (M11). Removed by the owner correction.
- Composition A, the page icon (D59, never built): the character at 128px in a page-icon slot above one
  left-aligned column (M10).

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

### Project card

Owner correction 2026-12-10 (built in O1-D): a plain surface card. The folder shape, the Files tab, the file
tree sheet, the flap and every hover transform are removed. The repo tree lives only in the README sheet
(D22). Code: `components/home/ProjectCard.js`, covers from `scripts/make-covers.mjs`.

Grammar: surface (`--surface`, `--r-4` 16, padding 8). The cover box is the one allowed step back to `--bg`
(`--r-2` 8 at 8px inset, so 16 = 8 + 8). No shadow, no ring, no blur, no transform.
- Grid: two columns from 768px (`minmax(0, 1fr)` tracks, 24px gap), one below. Seven cards (D53 plus the v4 AI card, owner 2026-12-14). With an odd count the first card spans
  both columns from 768px (cover left, info right) so no card sits alone on the last row. All cards in a row share
  the tallest height.
- Order: the cover; then an info block (padding 16, 12px gap) with title (h3, `--fg`), kind line (small,
  `--fg-muted`: learning or portfolio project, as `content/work/` says), one-line summary (body, `--fg`) and
  the stack as up to four plain words (small, `--fg-muted`, 12px apart, wrapping); then the actions row.
- Cover: the full width of the card's inner box at 16:10. The image is the card-size derivative of the
  project's first own diagram in `public/work/<slug>/`, made at 1280 x 800 webp: the full diagram width and
  its top 16:10; a diagram wider than 16:10 is kept whole and padded in its own ground colour. Shown with
  `object-fit: cover`, `object-position: top`, `width` and `height` set, `loading="lazy"`,
  `decoding="async"`, `alt=""` (the h3 names the project). The light and dark files are stacked in the same
  box and switched by opacity, never `display: none`, so the other theme's lazy file is still fetched and a
  theme switch never shows an empty box. A project with no diagram shows its monogram (h2, `--fg-muted`)
  centred on `--bg` in the same box, `aria-hidden`.
- Actions row (unchanged): padding 8 16 16, 8px gap, secondary buttons. GitHub (a link, new tab, labelled
  "<title> on GitHub, opens in a new tab"), or for a private repo a "Private" button (`aria-disabled`, 60%
  opacity, a tooltip saying the repository is private and the README quotes the proof); README (opens the
  README sheet); Ask (opens the chat panel with the project).
- No card-level hover (owner 2026-12-10, review): the card is not a link or button, so its fill never changes
  on hover. Nothing moves. The buttons keep their own hover; they are the only interactive parts.

### Experience timeline (D42)

Owner correction 2026-12-10 (built in O1-E): four roles and the M.S. only, five entries; the current role is
shown as "Confidential client" with a lock mark; marks are in colour at rest. Code:
`components/home/Timeline.js`, `lib/home/timeline.js`.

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
- Entries: the four roles from `content/experience.md` and the M.S. from `content/education.md`, sorted
  newest start first. Nothing else (content canon).
- Entry: a 32px mark tile (`--r-2`, hairline `--border`), 12px gap, then the company (or the degree) as h3;
  the role (or the school) in mono 13 `--fg-muted`; the dates in mono 13 tabular `--fg-muted`; a
  disclosure button "Highlights" (`aria-expanded`, chevron rotates by transform) opening a surface body
  with the highlights (small, `--fg`, bulleted).
- Mark tile, three kinds, all in colour at rest; no grayscale, no hover or focus filter (D14 as amended):
  - Own mark: the employer's or school's own file from `public/logos/` at 24px on `--mark-tile`. Today only
    the Indiana University entries have one, its crimson mark.
  - Lock: the confidential current role (title "Confidential client"). A 16px lock glyph, 1.5px stroke, in
    `--accent` on `--surface`, `aria-hidden`; the h3 carries the meaning. This is the accent's fifth job
    (Colour rules).
  - Monogram: every other entry. The first letter of the name in h3 weight, `--fg` on `--surface`,
    `aria-hidden`.
- At most one sourced, rounded number per role (D49), and only in the disclosure. The current role's
  employer and client are never named on the page.

### Stack grid

Owner correction 2026-12-10 (built in O1-C): tools only, marks in brand colour at rest, AWS as one tile
whose card shows its services. Code: `components/home/sections/Stack.js`, `components/home/AwsTile.js`,
`lib/logos.js`, `content/stack.json`.

Grammar: ground; item hover takes `--surface`; the tooltip and the AWS services card are raised layers.
- Source: `content/stack.json`, tools only, in its order: "At work" 20 tiles (AWS among them), "In projects"
  11. Every item names the exact skill of a `kb/skills.md` row and may give a shorter tile label; a name that
  is not a row stops the build (`getStack` throws). `kb/skills.md` keeps its concept rows for the chat
  assistant; they are not on the page. Two groups with h3 heads "At work" and "In projects" (PLAN s3), 16px
  under each head, 32px between groups.
- Items in `repeat(auto-fill, minmax(9rem, 1fr))`, 8px gap. Item: a button at least 40px tall (44px under
  `pointer: coarse`), `--r-2`, padding 4 8, 8px gap: a 20px `simple-icons` mark and the name in small `--fg`.
  A name wraps to at most two lines and is clamped after that; a clamped name is repeated in full as the
  first line of the tooltip and of the touch bar.
- Mark colour at rest (owner): the brand hex per theme where it holds 2:1 on that theme's `--bg`
  (shape visibility, not a text claim), else that theme's `--fg` (Colour rules; `lib/logos.js` `brandColours`, set on the item as
  `--brand-light` and `--brand-dark`). Hover adds only the `--surface` fill (colour, `--dur-1`); the mark never
  changes on hover.
- Text tile: a tool whose brand is not in `simple-icons`, or whose nearest mark is another company's, shows
  its name only (SQL, Delta Lake, Oracle, dbt, Power BI, Debezium).
- A "where used" tooltip names the roles or projects from the item's `kb/skills.md` row, nothing else, after
  the full name when the name is clamped; the current role reads "Current role", never an employer or client.
  Touch: a tap opens a bar under the item with the same text (D70).
- Keyboard: one Tab stop per group, arrow keys move (roving tabindex); the tooltip shows on focus and
  closes on Escape. The AWS tile is a roving item of its group.

AWS tile
- The tile: same box as an item; the official AWS logo (`public/logos/aws/`, 20px, `alt=""`, a light and a
  dark file swapped by theme) and the text "AWS". It has no "where used" tooltip; its card is its detail.
- Card content: the AWS services from `content/stack.json`, each with its official service icon (28px,
  `--r-1`) above its name (caption, `--fg`), in a `repeat(auto-fill, minmax(4.5rem, 1fr))` grid with 8px
  gaps. Grouped "At work" and "In projects" by the service's own `kb/skills.md` row (production or
  learning); the group heads (caption, `--fg-muted`) show only when both groups have services.
- Card shell: raised layer, `--r-3` 12, hairline `--border`, `--bg`, `--elev`, padding 12, 12px between
  groups; 22rem wide, capped at 352px and at the width of `main` cut to the viewport, 16px clear of both.
  Above the tile with an 8px gap, below when there is no room above; shifted sideways to stay inside. z 60.
  Measured on open and on resize while open.
- Open: fine pointer, after 120ms of hover; it stays open while the pointer is on the tile or the card and
  closes 250ms after it leaves both. Keyboard: at once on `:focus-visible`. Touch and pen: a tap toggles it,
  a tap elsewhere closes it. Escape closes it (focus stays). Its timing has its own tooltip group, so it never
  waits on or skips with a neighbour tooltip.
- Semantics: the card is always in the DOM, `role="tooltip"`, linked by `aria-describedby`, hidden with
  `visibility` while closed, so the service names are real text.
- Motion: opens from the tile's side (origin bottom when above, top when below), scale 0.98 to 1 with
  opacity at `--dur-2`; closes at `--dur-1`. Reduced motion: instant, no scale.

### Now and contributions

Owner correction 2026-12-10 (built in O1-E): GitHub's greens and a per-day tooltip. Code:
`components/home/ContributionCalendar.js`, `components/home/CalendarHover.js`, `lib/calendar.js`.

Grammar: ground; no panels; rows separated by space, not rules.
- Contribution calendar, full width: square cells (no radius, they are pixels), 10px with 2px gaps, 53
  weeks from 768px, the last 26 weeks below. Month labels (caption, `--fg-muted`) on a 20px row above the
  columns. Levels: `--cal-0` (= `--surface`) for a day with none, then `--cal-1` to `--cal-4`, GitHub's own
  greens per theme (Colour). The grid is `aria-hidden` and has no focus stop; a text summary beside it
  carries the source's own total and the fetch time in mono. When the source failed (D21) a plain sentence
  with the GitHub profile link stands in, with no error text.
- Day tooltip: pointer over a cell shows "<count> contributions on <Mon D, YYYY>" ("1 contribution on ...",
  "No contributions on ..." for zero), built from the cell's fetched date and count; a malformed cell shows
  nothing. The hovered cell gets a 1px `--fg` outline. Raised layer: `--r-2`, hairline `--border`, `--bg`,
  `--elev`, padding 4 12, small `--fg`, one line, z 60. Placed 6px above the cell, centred, clamped to `main`
  cut to the viewport, below the cell when there is no room. It shows at once, with no transition. Hides on
  pointer leave and Escape. Touch: a tap on a cell shows it, a tap elsewhere hides it.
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
- Real text stays in the DOM wherever a canvas draws. Owner correction 2026-12-10: the only canvas is the
  hero ASCII field, decorative, `aria-hidden` and `pointer-events: none`; the h1 and lines are DOM text.
- Reflow at 320px with no horizontal scroll; checked at 320, 360, 390, 768, 1280, 1440, 1920.
- Forced colours: focus uses `outline`.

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
- Owner override 2026-12-10, hero ASCII field: allowed as specified in Hero, and only there: inside the
  hero section, `--fg-subtle` at 0.22 alpha at most, edges faded, no gradient fill, no scroll scrim, never
  behind other sections. The v2 ASCII gradient backdrop and full-page backdrops stay banned.
- A second accent hue; accent on anything beyond its five jobs (Colour rules); brand colour outside a
  mark; literal colours or `font-family` outside the token block.
- Owner override 2026-12-10, colour at rest: marks in their brand colour at rest are allowed (they replace
  the earlier grayscale-at-rest timeline marks and the hover-only stack colour), under the 2:1 fallback in
  Colour rules. The contribution greens (`--cal-1` to `--cal-4`) are data colour, not a second accent; they
  are banned anywhere but the calendar cells.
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
  files preloaded. Owner correction 2026-12-10: the character budget is replaced by the hero ASCII field's:
  at most 24 frames a second, zero frames off screen or in a hidden tab, mounted after first paint.

## Decisions history

Newest first.

- 2026-12-10, O1-J (spec of the owner corrections built in O1-B to O1-E). Hero: name centred, title and
  location line, the hero sentence, Ask and Email centred, over a faint ASCII field; the dither character,
  gaze and blur-reveal intro removed (Character and both compositions kept as records). Stack: tools only
  from `content/stack.json`, marks in brand colour at rest with a per-theme 2:1 fallback, one AWS tile with a
  services card. Project card: plain surface with a 16:10 cover; the folder, Files tab, tree sheet and flap
  removed. Timeline: four roles and the M.S.; the current role as "Confidential client" with an accent lock
  (the accent's fifth job); marks in colour at rest. Calendar: GitHub greens as `--cal-0` to `--cal-4` and a
  per-day tooltip. Reduced-motion table: rows for the blur-reveal, character and card folder removed, the
  ASCII field added, keys named. Owner overrides recorded in Banned. No design choice was opened here: the
  owner made each one, so no theme deal and no antialgorithm move.

- 2026-12-09, V3c. G1 pick recorded: Form B, the pipe mouth, in Composition B, the gaze (D59). Closed
  the five gaps in `results/V3b/arena.md`: the bubble lives inside the buffer (x 28-62, y 2-18), upper
  right with its tail at the bore; the bore stays dark in both themes by a luminance polarity rule, no
  new role; 7x9 eyes, 3x3 pupils on eleven integer offsets, an integer lean in place of 110%; the gaze
  target is the hero Ask button at every width and under reduced motion; the pipe redrawn as a flanged
  end (face 6px wider than the body, 2px edge, eight bolts). Rejected defaults: the plain ink swap in
  dark theme, centred eyes under reduced motion, a thicker outline for the hood. Coordinates checked by
  rendering this spec literally in light, dark, hello, blink and lean extremes. Form A and Composition A
  kept as records only.
- 2026-12-09, V3. v3 system written through antialgorithm (moves M01 to M18). Ink-and-paper ladder at
  k/16, blue accent on four jobs, ink primary button, Google Sans Flex and Google Sans Code, dock,
  folder cards, dqnamo-style timeline, two character forms and two hero compositions for G1. The v2
  system is superseded in full for v3; v2 keeps serving `/` until V24.
