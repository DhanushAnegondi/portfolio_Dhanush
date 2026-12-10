# v3 research: design references and agent tooling

Date: 2026-12-09. Method: WebFetch of each URL, plus raw HTML/CSS pulled with curl for dqnamo. Items marked UNVERIFIED were not confirmed from a primary source.

## A1. dqnamo.com timeline (Source: https://www.dqnamo.com/ HTML + CSS chunks `/_next/static/chunks/0-maqv75__wx0.css`, `0sguxno8mvg6t.css`)

Stack: Next.js (Turbopack), Tailwind v4, Radix Colors gray scale, next-themes (class strategy, `localStorage` key `theme`, default light, system aware).

Page frame
- `main.mx-auto.max-w-4xl` (896px), inner padding `p-4 pt-12` mobile, `sm:p-8 sm:pt-20`.
- Header: wordmark `dqnamo` in Pirata One (blackletter display font), `text-4xl font-bold tracking-tight`. Left aligned on phone, centered from `sm`.
- Intro paragraph: `text-sm leading-6 text-grayscale-11`, `max-w-xl`, `text-balance`, centered from `sm`. Names and links in `text-grayscale-12`, links underlined with `decoration-grayscale-6 underline-offset-2`, hover `decoration-grayscale-10`, `transition-colors`.
- Filter row, `mt-24` below intro: prompt line "Here is a timeline of my life. What do you want to see?" then pills (Everything, Projects, Jobs, Experiments, Essays, Micro exits, each with a count). Pill = `rounded-full border border-b-2 px-2.5 py-0.5 text-[13px] font-medium`, `aria-pressed`. Active: solid `grayscale-12` fill with `grayscale-1` text (dark: `grayscale-6` fill, `grayscale-7` border). Inactive: white fill, `grayscale-4` border. The thicker bottom border (`border-b-2`) gives a tactile "key" look.

Timeline grid (the part to copy)
- `<ol class="relative">` with a 1px spine `div.absolute.inset-y-0.w-px.bg-grayscale-4`, positioned `left-[7px]` on phone and `sm:left-1/2 -translate-x-1/2` on desktop.
- Desktop: each `<li>` is `sm:grid sm:grid-cols-2 sm:gap-x-16` (two equal columns, 64px gutter around the spine). Entries alternate sides: odd entries `col-start-1 text-right`, even entries `col-start-2`. Consecutive items overlap vertically with `mt-8 sm:-mt-4`, so left and right entries interleave in a zig-zag instead of stacking row by row.
- Phone: single column, `pl-8` (32px) from the spine at left; text gets `max-sm:pr-12` to keep clear of the vertical dock on the right edge.
- Connector tick per entry: `span.absolute.h-px.w-4.bg-grayscale-7`, 16px on phone from `left-2`, 20px (`sm:w-5`) reaching from the entry edge to the spine on desktop. `top-2.5` (10px) for text-only entries, `top-4` (16px) for entries with a logo mark so the tick meets the mark's centre.
- Year markers: sticky `<li>` (`sticky -top-6 z-10 pt-10 pb-6`, centered on desktop) holding an `h2` pill: `rounded-full border border-grayscale-4 border-b-2 bg-white px-2.5 py-0.5 text-xs font-medium tabular-nums`, dark `bg-grayscale-3`. Years stay pinned at the top while their entries scroll under. `pointer-events-none` on the li, `pointer-events-auto` on the pill.

Entry anatomy (type scale is tiny and uniform, three sizes only)
- Optional company mark: `span.flex.size-8.rounded-lg.border.border-grayscale-4.bg-white` (dark: `bg-grayscale-3`), 32x32, `mb-2`, SVG/webp with `object-cover` and `dark:invert` for black marks. Right-aligned on the left column (`sm:ml-auto`).
- Title `h3`: `text-sm font-medium text-grayscale-12`, linked with the same underline treatment.
- Role and date line: `mt-0.5 text-xs text-grayscale-11`, one string in the form "Founder · Jun 2026" (middle dot separator). Month-year only, no ranges shown on that example.
- Description: `mt-1 text-sm leading-5 text-pretty text-grayscale-11`.
- Media entries: outer container `rounded-[16px] border border-grayscale-3 bg-grayscale-2 p-1.5 sm:max-w-56` wrapping inner cards `rounded-[13px] border border-grayscale-4 border-b-2 bg-white p-1` with a `h-32` thumbnail (`rounded-lg`), then `h4` `text-xs font-medium` truncated. Nested radii follow the rule outer = inner + padding. Card hover: `hover:border-grayscale-5 hover:bg-grayscale-2` (dark `dark:bg-grayscale-3 hover:bg-grayscale-4`), focus ring `ring-2 ring-grayscale-7`.
- Link CTA ("Visit"): arrow icon `ml-auto text-grayscale-9`, nudges `group-hover:translate-x-0.5` over 200ms.
- Grouped entries ("N new experiments") collapse several items into one row with a link to a `/lab` page.

Spacing rhythm: base unit 4px. Entry gap 32px, desktop pull-up 16px, text stack 2px (title to date) then 4px (date to body), card padding 6px/4px, section gap 96px before filters.

Colors (Radix gray, neutral, no accent hue on the timeline itself)
- Light: gray-1 `#fcfcfc` page, gray-2 `#f9f9f9`, gray-3 `#f0f0f0`, gray-4 `#e8e8e8` borders/spine, gray-7 `#cecece` ticks, gray-11 `#646464` secondary text, gray-12 `#202020` primary text. Cards are pure white.
- Dark: gray-1 `#111`, gray-2 `#191919` (full ramp present in CSS; remaining steps not extracted). Cards use `grayscale-3`. Black marks are inverted.
- Fonts: Inter (body), Pirata One (wordmark), JetBrains Mono and Barlow (numbers) loaded; Hammersmith One referenced.
- Fonts above are in the CSS; which ones are used where beyond the wordmark was not confirmed for every element. UNVERIFIED for mono/number usage.

Motion
- Entries mount with inline `opacity:1; transform:none` styles in SSR output, which indicates framer-motion style `initial/animate` (fade/translate on reveal) that resolves to the end state. The exact reveal variant (distance, duration, stagger) is not recoverable from SSR. UNVERIFIED.
- Hover and focus transitions: colors only, 150-200ms. Dock items use `cubic-bezier(0.23,1,0.32,1)` at 150ms, `active:scale-[0.97]`, `motion-reduce:transition-none`.
- No scroll-jacking. Sticky year pills are the only scroll-linked behaviour found.

Navigation
- No top nav. A fixed bottom "dock": `div[data-bottom-dock].fixed.inset-x-0.bottom-0.z-100.flex.justify-center.pointer-events-none`, always rendered in its own dark theme (`dark` class, custom properties `--dock-outer #111`, `--dock-inner #222`, `--dock-selected #313131`, `--dock-text #b4b4b4`, `--dock-text-strong #eee`, `--dock-ring #606060`). Drop shadow `0 -2px 12px rgba(0,0,0,.14)`.
- The dock silhouette is custom SVG: a tab with 18px curved shoulders on both sides (path "M 0 48 ... A 18 18 0 0 1 31.53 0") so the bar looks like a raised pedestal attached to the viewport bottom edge. Inside, `<nav aria-label="Primary navigation">` with 5px padding, 4px gap, 32px square icon buttons (`h-8 w-8 rounded-md text-xs font-medium`), `aria-current="page"` on the active item, Base UI tooltips for labels, and the selected/hover highlight is a clip-path-shaped `::before` that matches the dock's curved edge (`--edge-shape`, `--edge-reach: 7px`).
- On phones (`max-sm`) the whole dock is rotated -90 degrees and docked to the right edge, vertically centered (`bottom-1/2 right-0 [transform:rotate(-90deg) scaleX(-1) translateX(50%)]`), icons counter-rotated. That is why the timeline text reserves `pr-12`/`pr-9`.
- Page-level navigation is full route changes (`/`, `/lab`), not section scroll.

Gaps: no screenshot, so exact rendered widths of the dock and reveal animation parameters are inferred from classes. Footer markup (icon row) was seen in the first fetch but not measured.

Fit for our Experience section: take the spine plus alternating two-column grid, the sticky year pill (we would use role-period pills), the 32px rounded mark with border and `dark:invert`, and the three-size type scale. Replace "Everything/Projects" filters with none (4 roles only). Keep the tick connectors.

## A2. mankidev/antialgorithm (https://github.com/mankidev/antialgorithm, README and https://raw.githubusercontent.com/mankidev/antialgorithm/main/SKILL.md)

What it is: an agent skill (MIT) for creative work (names, stories, posters, UI). Core line: "The first answer that comes to mind is the average of all that was already made." It forces the model to state the first, most average pick, then move away from it for a reason taken from the project. It is a process skill, not a ruleset of CSS bans.

Rules in SKILL.md
1. Start from the project's context (place, person, purpose, constraint). Build from it.
2. Before any creative answer, state the obvious default in one line, then avoid it unless context demands it.
3. Every oddness needs a one-sentence justification grounded in this project. Do not swap a cliche for its famous opposite.
4. Thin request: short work, make it and ask one factual question; long or costly work, ask one question first; user wants it now, run `scripts/seed.py visual|text|idea` (seeds give a making verb and a scale; one axis may be rerolled with `--only`/`--keep`).
5. Before showing an off-default answer run `scripts/moves.py` to compare against recent moves; record the move after (`moves.py add`), naming the move not the project.
6. Visual work: read `visuals.md` first (not fetched; contents UNVERIFIED).
7. Final check: could it fit another project, is it what most people make first, can I justify it in one sentence with a fact from this project.
8. Precedence: user standing rules (CLAUDE.md, AGENTS.md, memory) override the skill.

Explicit bans
- Text: offers to redo/tailor, unrequested bold titles or labels, bulleted/emoji feature lists, closing CTAs and exclamation cheers, hype questions, mirrored-halves slogans, habitual triads, generic set phrases, naming feelings instead of showing, summary/uplift last lines, evenly paced long sentences.
- Escape traps: old/printed looks chosen only to seem not-AI, a recurring palette/paper/texture, cream or beige grounds, fake precise numbers and times, borrowed frames (tables, maps, forms, schedules), numbered corner labels with dry fine-print jokes, small-town named-craftsman/quiet-magic endings.
- Ideas: no first idea in a field, no most famous mechanic, no obvious two-word name; options must differ in kind; label the safe option; give one recommendation.

Tooling in repo: `seed.py` (roll a start point), `moves.py` (log moves), `rough.py` (hand-made look for SVG), `check.py` (render SVG, flag text off-edge, under shapes, low contrast, too small; needs numpy, Pillow, rsvg-convert or cairosvg). Python 3 needed.

Install
- `npx skills add mankidev/antialgorithm` (or `bunx --bun skills add mankidev/antialgorithm`), or clone into `.claude/skills/antialgorithm/`.
- Claude Code plugin: `/plugin install antialgorithm --marketplace mankidev/antialgorithm` (versions before 2.1.275 first need `/plugin marketplace add mankidev/antialgorithm`).
- Repo layout: `.claude-plugin/`, `docs/`, `images/`, `scripts/`, `SKILL.md`, `visuals.md`, `LICENSE`.

Fit: useful at the design-direction step (one default-statement per section, moves log in `ledger/`). Conflict risk: it bans cream/beige grounds and "borrowed frames like tables"; our `portfolio-design` skill already bans the evidence table. Treat as advisory under our DESIGN.md tokens, per its own precedence clause.

## A3. Interactive dither character

References (real, with licenses)
1. React Bits Dither, https://github.com/DavidHDev/react-bits (`src/content/Backgrounds/Dither/Dither.jsx`). Raw WebGL2 (`#version 300 es`) fragment shader, no three.js in the current version I fetched: modes `bayer, bayer4, bayer2, halftone, lines, crosshatch, noise`, effects `erase/reveal/ripple`, pointer trail (MAX_TRAIL 16), ripples, palette up to 8 colors. License: MIT + Commons Clause (LICENSE.md fetched). Commons Clause forbids selling the software itself; using it inside a free portfolio is fine. We already have a React Bits license note in `.claude/skills/THIRD_PARTY_NOTICES.md` territory; add this one. The current API shape was read from the first 30 lines only; full prop list UNVERIFIED.
2. niccolofanton/dithering-shader, https://github.com/niccolofanton/dithering-shader. React Three Fiber + `postprocessing`, 4x4 Bayer matrix as a post effect. MIT (stated on its page). Heavy for us (three, drei, fiber).
3. Codrops, "Building a Real-Time Dithering Shader", https://tympanus.net/codrops/?p=95318. Same technique: 4x4 Bayer threshold computed in the shader (procedural, no texture), optional pixelation, three.js `postprocessing` Effect. Article states no license (UNVERIFIED; check linked repo). It suggests pointer proximity driving pixel size.
Also seen, not verified: Chajac/OrderedDither (R3F effect, no license shown), Paper Shaders dithering (Apache-2.0 per a 21st.dev listing) at https://21st.dev/community/shaders/dithering-a937d59b-347d-4204-ba1f-6e121d967cea.

Technique (all three agree): `value = luminance`; `threshold = bayer[(x mod N, y mod N)]`; output `value > threshold ? ink : paper`. Use screen-space cell size (2-4 CSS px) with `image-rendering: pixelated`.

Recommended approach for Next.js (simplest robust): a client component with a small 2D canvas, not WebGL.
- Author the character as a low-res grayscale source (a 48-64 px tall SDF or pre-drawn gray ramp from code: body, face, two eye sockets) drawn into an offscreen canvas each frame.
- Per frame: draw eyes (pupil offset toward pointer, clamped to the socket), body bob for idle (sine, 2px), hover raises a brightness/scale factor, click starts a 1.2 s "hello!" state (mouth/arm shape plus a dithered speech bubble using a bitmap font drawn at low-res so text dithers too).
- Dither on CPU with a 4x4 Bayer table over a ~64x64 buffer (4k pixels, trivial), upscale with CSS `image-rendering: pixelated`. Ink and paper read from CSS custom properties (`getComputedStyle`) re-read on a `matchMedia('(prefers-color-scheme: dark)')`/theme class change, so light and dark theme correctly.
- Reduced motion: `matchMedia('(prefers-reduced-motion: reduce)')` freezes idle bob, eyes snap rather than ease, "hello!" shows as a static frame with `aria-live` text; render once and stop the rAF loop when off screen (IntersectionObserver) and when tab hidden.
- `next/dynamic` with `ssr:false` or a `useEffect` mount; add `role="img"` plus `aria-label`, and expose "hello!" text to assistive tech separately. Pointer events on the canvas wrapper; use Pointer Events so touch works (no hover on touch, tap triggers hello).
Why not WebGL: 64x64 dithering on CPU is cheaper than shipping three.js, avoids context-loss and SSR edge cases, and a fallback is unneeded. Choose React Bits Dither's shader only if we want a full-bleed dithered backdrop; it is a background effect, not a character. Prototype the canvas version first, per the "prove two options in scratch/" rule, if WebGL is still desired.

## A4. Bottom floating navigation

Strong references
1. dqnamo.com dock (A1 above): fixed `bottom-0`, centered, custom pedestal silhouette, 32px icon buttons, tooltips, `aria-current`. Source: https://www.dqnamo.com/. It becomes a vertical right-edge dock on phones.
2. Safe-area guidance for bottom-anchored fixed UI: Chrome edge-to-edge docs https://developer.chrome.com/docs/css-ui/edge-to-edge and Flackr demo https://flackr.github.io/web-demos/css-env/safe-area-inset/. A named UI pattern reference (Apple Human Interface Guidelines tab bar) was not fetched; UNVERIFIED. A second visual reference for an in-page section-scrolling pill dock (not a route dock) was not found in this pass; UNVERIFIED, pick one from live review.

UX laws (definitions from https://lawsofux.com/)
- Fitts: time to hit a target depends on distance and size. A bottom dock sits in the thumb zone; make targets >= 44x44 CSS px on touch (dqnamo's 32px buttons are desktop-sized), with 8px between.
- Hick: decision time grows with options. Cap the dock at 4-5 items (About, Experience, Projects, Skills, Contact) plus the chat launcher.
- Jakob: users expect conventions. A bottom bar reads as app navigation; label the items (icon + text on active) rather than icon-only.
- Proximity: group the dock items tightly and separate the theme toggle/chat launcher with a divider so the two jobs do not read as one list.

Accessibility
- `<nav aria-label="Primary">` landmark, one per page; `aria-current="true"` (sections) or `"page"` (routes) on the active item; real `<a href="#id">` links so no-JS and keyboard work; visible focus ring (>= 3:1 contrast, WCAG 2.2 focus appearance) on both themes.
- Respect `prefers-reduced-motion`: swap smooth scroll (`scroll-behavior: smooth`) and indicator slides for instant jumps.
- Active-section state via IntersectionObserver, not scroll-position math; add `scroll-margin-bottom`/`scroll-padding-bottom` equal to dock height so section headings are not hidden behind it, and body `padding-bottom` for the last section.
- iOS: `padding-bottom: max(12px, env(safe-area-inset-bottom))` and `viewport-fit=cover` in the viewport meta; test with the software keyboard open (WebKit keeps the inset, see https://bugs.webkit.org/show_bug.cgi?id=281071) and with Firefox Android regression (https://bugzilla.mozilla.org/show_bug.cgi?id=2057232). Hide the dock when the chat input is focused.
- Do not hover-magnify (touch has no hover); use `pointer-events` carefully so the dock wrapper does not block page taps outside the bar (dqnamo uses `pointer-events-none` on the wrapper and `auto` on the bar).

## B5. pstack (https://github.com/cursor/plugins/tree/main/pstack)

- Format: Cursor plugin (`.cursor-plugin/` dir and `plugin.json`, `"skills": "./skills/"`, `"agents": "./agents/"`), version 0.15.51, author Lauren Tan, license MIT. Skills are `skills/<name>/SKILL.md` with YAML frontmatter (`name`, `description`, `disable-model-invocation`, `icon`, `color` seen on poteto-mode). Core `name`/`description` frontmatter is compatible with Claude Code SKILL.md; `icon`/`color` are ignored extras. Agents are markdown in `agents/`; frontmatter fields not fetched (tools/model keys may differ from Claude Code; UNVERIFIED, inspect before copying). poteto-mode's playbooks use Cursor subagent calls (`subagent_type`) and a "Grok Bot"/Cursor-specific bits in some skills (make-bot-ui, automations/benny): skip those.

Skills (one line each)
- poteto-mode: default entry, routes to 22 playbooks (investigation, bug fix, perf, hillclimb, runtime/trace forensics, feature, refactoring, prototype, visual parity, authoring a skill, eval, babysit, shipping, autonomous run, autopilot-full, autopilot-stack, session pickup, pause safely, multi-phase plan, worktree cleanup, opening a PR).
- poteto-help: finds the right skill/playbook. in-your-own-words: plays back goal before work. sharpen: deepens a prompt. reframe: names the likely real problem.
- how / why / recall / ketchup / ketchup-video: explain a subsystem, explain history from commits, rebuild context, summarize changes, slide video of changes.
- blast-radius: finds what a change could break, by running code. architect: settles callers, types, module shape before cross-function change.
- arena: N parallel attempts, combine best. swarm: N parallel workers on slices, one report. interrogate: different models try to break a diff, keep proven findings.
- automate-me, make-bot-ui, setup-pstack (per-role model config), reflect (turn a long task into a skill edit), correct (mine repeated mistakes), no-prose (replace markdown claims with checks), teach, tdd, benchmark-checklist, no-comments, typescript-best-practices, figure-it-out (design a playbook), show-me-your-work (decision log to TSV), create/maintain-verification-skill, create/maintain-formal-verification-skill, statechart, unslop (remove AI writing patterns), bro, technical-writing.
- Principle skills (`skills/principle-*/`): laziness-protocol, foundational-thinking, redesign-from-first-principles, attack-the-premise, subtract-before-you-add, minimize-reader-load, outcome-oriented-execution, experience-first, exhaust-the-design-space, build-the-lever, model-the-domain, boundary-discipline, type-system-discipline, make-operations-idempotent, migrate-callers-then-delete-legacy-apis, separate-before-serializing-shared-state, prove-it-works, fix-root-causes, sequence-verifiable-units, test-behavior-not-implementation, explain-the-number, guard-the-context-window, never-block-on-the-human, encode-lessons-in-structure.
Agents: `poteto-agent` (wrapper for delegates, reads poteto-mode first), `comment-sicko` (read-only comment reviewer). Automation pack `automations/benny/` is dormant.

Fit for this project (design + build + review loop), vendor these: `interrogate` (adversarial diff review, complements ui-inspector/ai-reviewer), `exhaust-the-design-space` and `arena` (compare 2-3 design prototypes, matches our "prototype two in scratch/" rule), `experience-first`, `prove-it-works`, `sequence-verifiable-units`, `show-me-your-work` (agent-to-agent decision log), `guard-the-context-window`, `never-block-on-the-human` (already in global CLAUDE.md), `blast-radius`, `unslop` (copy), `create-verification-skill` (generates a project-local Playwright/browser verification skill), `no-prose`. Skip: Cursor/Grok-specific (make-bot-ui, benny, ketchup-video), formal-verification skills, bro. `tdd` and `poteto-mode` collide with our existing `tdd` and the ledger loop, so do not install poteto-mode.

Vendoring into `.claude/` (no install runs here)
1. `git clone --depth 1 https://github.com/cursor/plugins` into a scratch dir (not the repo).
2. Copy each chosen `pstack/skills/<name>/` folder (SKILL.md plus any `playbooks/` or scripts) to `.claude/skills/<name>/`. Keep the MIT LICENSE text: append an entry to `.claude/skills/THIRD_PARTY_NOTICES.md`.
3. Copy chosen `pstack/agents/*.md` to `.claude/agents/`, then edit frontmatter to Claude Code keys (`name`, `description`, `tools`, `model: sonnet`), per the global rule that subagents use Sonnet/Haiku.
4. Remove Cursor-only frontmatter if it errors (`icon`, `color`, `disable-model-invocation` is valid in Claude Code and can stay).
5. Record each in `skills-lock.json` with `source: cursor/plugins`, `sourceType: github`, `skillPath: pstack/skills/<name>/SKILL.md`, and a computed hash (existing entries use `computedHash`; the hashing algorithm was not inspected, so use `npx skills add cursor/plugins` to let the tool compute it if preferred. UNVERIFIED).
6. Alternative: Claude Code can read plugin marketplaces if the repo exposes `.claude-plugin/marketplace.json`; only `.cursor-plugin` was confirmed, so vendoring by copy is the safe route.
Existing in this repo already: grill-me, grill-with-docs, tdd, to-prd, to-issues, design-an-interface, improve-codebase-architecture, handoff, prototype, zoom-out, ubiquitous-language (`ls .claude/skills`).

## B6. vercel-labs/agent-browser (https://github.com/vercel-labs/agent-browser, https://agent-browser.dev/commands)

- What: native Rust CLI that lets an agent drive a browser one shell command at a time. `snapshot` returns the accessibility tree as text with refs (`@e1`) used for clicks. A background daemon keeps Chrome open between commands; idle daemon exits after 1 hour; each `--session` has its own daemon and browser. License: Apache-2.0.
- Install: `npm install -g agent-browser` then `agent-browser install` (downloads Chrome for Testing); or `brew install agent-browser`; or no install `npx agent-browser open example.com`. Linux: `agent-browser install --with-deps`.
- Windows: README states native Windows x64 binaries ship. Not run here, so first-use behaviour on this machine is UNVERIFIED. Test with one `open` + `screenshot`.
- Footprint: the README gives no numbers. UNVERIFIED. Expected: small Rust binary plus one Chrome for Testing download (a few hundred MB), roughly the same browser payload as Playwright's Chromium; the saving is no Node test runner/library in the project and compact text snapshots (fewer tokens than screenshots).
- Commands (syntax from https://agent-browser.dev/commands)
  - Open: `agent-browser open http://localhost:3000` (aliases `goto`, `navigate`)
  - Viewport: `agent-browser set viewport 1440 900` desktop; `agent-browser set viewport 390 844 3` phone (third arg = device pixel ratio)
  - Wait: `agent-browser wait --load networkidle`, `wait --load domcontentloaded`, `wait "<selector>"`, `wait --text "Experience"`, `wait 800` (ms), `wait --fn "<js condition>"`, `wait "#spinner" --state hidden`
  - Screenshot: `agent-browser screenshot out\viewport.png` (viewport) and `agent-browser screenshot --full out\full.png` (full page; the docs describe `--full [path]` without a combined example, so flag order UNVERIFIED)
  - Dark mode / reduced motion: `agent-browser set media dark` (also `light`, `reduced-motion`), or global flag `agent-browser --color-scheme dark open <url>`
  - Hover: `agent-browser hover "<selector>"` (or an `@eN` ref from `snapshot`)
  - Console and errors: `agent-browser console` (`--json`, `--clear`), `agent-browser errors` (`--clear`)
  - Close daemon: `agent-browser close` (name not confirmed; UNVERIFIED).
- Note: our environment already has `ego-browser` and T3 `preview_*` tools. agent-browser adds scriptable, token-cheap checks for the review loop; adopt only if those cannot take full-page dual-viewport dark/light shots.

## B7. Matt Pocock skills (https://github.com/mattpocock/skills, MIT)

Upstream has been reorganized: the page lists `to-spec` (not `to-prd`), `to-tickets` (not `to-issues`), and `design-an-interface` is deprecated (our `skills-lock.json` points at `skills/deprecated/design-an-interface`). Install upstream via `claude plugin install mattpocock-skills@claude-plugins-official` or `npx skills@latest add mattpocock/skills -a claude-code`; then `/setup-matt-pocock-skills` once per repo. Ours are vendored copies.

How an agent should use each here
- grill-me: Interview about a plan until every decision-tree branch is resolved; here, run before the v3 plan is locked, one question at a time.
- grill-with-docs: Same, but updates `GLOSSARY.md`/ADRs as decisions land; here, answers must be sourced from `PRODUCT.md`, `DESIGN.md`, `kb/`, `docs/redesign/`.
- to-prd (now `to-spec`): Convert the settled conversation into a spec file without further interviewing; here, writes `docs/v3/spec.md`.
- to-issues (now `to-tickets`): Break the spec into tickets with blocking dependencies; here, one worker step per ticket (matches the 30 min / 60 tool call rule).
- tdd: Red-green-refactor one vertical slice at a time; here, per ticket, with RED output saved under `tests/`.
- improve-codebase-architecture: Finds deepening opportunities and reports them; here, run once on `lib/chat` and `components/site` before v3 refactors, report only.
- design-an-interface: Spawns parallel sub-agents for radically different module shapes; here, use for the dither character component API and the dock API (design it twice).
- Also relevant: `implement-spec` (parallel subagents on ready tickets), `diagnosing-bugs`, `domain-modeling`, `research`, `code-review`, `handoff`, `wayfinder` (large work as decision tickets).

Agent-to-agent `grill-me` (proposal; the skill itself targets a human, so this is our adaptation, not upstream behaviour)
1. Griller agent (Sonnet, read-only tools): loads `grill-me`, the draft plan and an `answerer-brief`. Asks one question per turn, always with its own recommended answer, tagged by branch id (D1, D2...).
2. Answerer agent (Sonnet, separate context): may answer only from files (`PRODUCT.md`, `DESIGN.md`, `kb/`, `docs/`, ledger lessons) and must cite file:line. If no source supports an answer, it returns `NEEDS-HUMAN` with the best-guess default, never invents.
3. Lead runs the loop via SendMessage between the two, max 12 rounds or until the grill reports no open branches.
4. Every round appends to `docs/v3/decisions.tsv` (id, question, answer, source, confidence, reversible Y/N) using the `show-me-your-work` pattern, and one-line ADRs for irreversible items under `docs/adr/`.
5. Only `NEEDS-HUMAN` and irreversible/outward-facing items surface to the owner as one batched questionnaire (`to-questionnaire` skill upstream), following the never-block-on-the-human rule. Reversible ones: prototype the top two in `scratch/` and pick by measurement.
6. A third context (reviewer) samples 3 answers for source accuracy before the plan is frozen.

## B8. BMAD-METHOD (https://github.com/bmad-code-org/BMAD-METHOD, MIT; "BMad" trademarked)

Current README (fetched): one entry agent `bmad` (setup, help, next step). Specialists on the Full Depth path: Mary (clarify the problem), John, Sally and Winston (plan and design: product, UX, architecture), Sofia (slices work into tickets), Amelia (builds and verifies). Optional modules: Murat (test architecture), Smithy (skill building), others. Two lanes: Fast Lane (small change straight to Amelia) and Full Depth (clarify, plan/design, slice, build and verify). Each work level has a ticket that serves as spec. Install: `npx bmad-method` (Node 22+, uv, Git), Claude Code plugin marketplace available. The older BMAD v4/v6 naming (Analyst, PM, Architect, Scrum Master, Dev, QA, with phases Analysis, Planning, Solutioning, Implementation) is from memory and was not re-confirmed on this page: UNVERIFIED for the current version.

Lean mapping for this repo (Claude Code subagents, models per global rules)
- Analyst/PM (Mary, John): `content-curator` + `design-director` run `grill-me` agent-to-agent against `PRODUCT.md`, producing `docs/v3/spec.md`. Opus only as spec writer if the owner allows; memory says subagents run Sonnet/Haiku only, so use Sonnet.
- Architect/UX (Winston, Sally): `design-director` writes DESIGN.md deltas (dqnamo timeline, dock, dither character) and a `design-an-interface` pass for component APIs; `Plan` agent for file-level plan.
- Scrum master (Sofia): lead runs `to-tickets`, one ticket = one narrow worker step with a done check, tagged with model, max 3 file-disjoint workers per wave.
- Dev (Amelia): `frontend-builder` / `motion-engineer` per ticket, tdd first, no suite runs by builders.
- QA: `ui-inspector` (agent-browser or ego-browser shots at 1440x900 and 390x844, light and dark, reduced-motion) plus `interrogate`-style adversarial review; `verification-gate` before claiming done; failures to `ledger/lessons.md`.
Fast Lane equivalent: a one-file visual tweak skips spec and tickets and goes frontend-builder then ui-inspector.
