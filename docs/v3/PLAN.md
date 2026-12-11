# v3 plan

Date: 2026-12-09 (rev 2, after G0). Branch: plan on `v3/plan`; build on `v3/build`, cut from `v3/plan` once this plan is committed.
Author: planner (Opus, documents only). Inputs: owner request and owner answers of 2026-12-09, G0 review (`docs/v3/reviews/G0-plan.md`), `docs/v3/research/*.md`, `CLAUDE.md`, `PRODUCT.md`, `DESIGN.md`, `ledger/lessons.md`.
Decision log: `docs/v3/decisions.tsv` is the single source; section 2 lists only the rows that shape tickets.

## 1. Goal and non-goals

Goal
- Ship a portfolio a hiring manager can skim in one minute: Notion-level clean, Google Sans throughout, a real type scale, smooth in dark and light.
- Simplest surface, careful layers beneath: every section reads at a glance; details sit one hover, focus or disclosure away.
- Harden the grounded chat assistant to production grade (D61-D68, `docs/v3/chat-security.md`, H1-H7); give it a minimal UI.
- Every fact traces to `kb/`. Every effect respects reduced motion. Every feature works by keyboard and touch.

Non-goals
- No top navigation, no hero terminal, no full-page backdrop, no wave-grid.
- No Tailwind 4, no TypeScript, no motion 12 to 15 bump.
- No Spotify API, no audio, no "listening now" claim.
- No new routes besides the temporary `/v3` preview; no case-study pages, blog or CMS.
- `lib/chat/**` and `app/api/chat/**` change only through the H tickets in `docs/v3/chat-security.md` (D61). No other chatbot features.
- No full-page skeleton, no rotating hero copy, no stat blocks, eyebrows or gradient text.

## 2. Decisions that shape tickets

`decided_by` in the TSV: `owner` = settled in the owner's answers of 2026-12-09; `lead` = lead default the owner may override; `planner:grill` = planner choice. Where a requirement came from the owner's brief, the `source` column says "owner request".

- D01 stack: next 16.5.1, react 19.3.x, Tailwind 3.4, motion 12 (LazyMotion + `m` only).
- D06 character: two forms and two hero compositions prototyped in V3b; the owner picks at G1; G2 checks the build against that pick.
- D08 dock: bottom floating dock. Desktop: text labels always visible for the 5 sections (no width change on activation), icon + tooltip for Ask and Theme. Phone: 7 icon targets at 44px, fits 360px; active by fill + `aria-current`; indicator moves by transform only.
- D12 theme: next-themes, key `theme`, default system, no hard-coded `data-theme`; toggle runs `flushSync` inside `startViewTransition` and fires `theme-change` so canvases redraw in the same frame.
- D15 palette: Cmd/Ctrl+K always; `/` only when no input is focused, and the palette footer has "Turn off / shortcut" (SC 2.1.4).
- D17 blur-reveal: intro line only; the `h1` name renders visible in SSR (LCP node never starts at opacity 0).
- D20 GitHub: server-only entry over a pure core; `AbortSignal.timeout(4000)`; GraphQL wrapped in `unstable_cache`; `GITHUB_DATA=live|fixture|fail`; on full failure at runtime in production it throws so ISR keeps the last good page; at build or outside production it returns the D21 fallback.
- D23 repo trees: top-level structure of every featured repo, public and private (owner E9), written by a committed script to `content/trees/<slug>.json` after a banned-name and client-name scan.
- D31 budgets: LCP <= 2.0s, CLS <= 0.02, INP <= 200ms; first-load JS budget = Next 16 framework floor measured in V0a + 90 KB gz, enforced on `/v3` until the swap, then on `/`.
- D33 visual tool: agent-browser for v3 checks. Hallmark stays (skill, `.claude/settings.json` lint hook, and `puppeteer-core` for its scripts).
- D34 skills: remove impeccable and vercel-labs/agent-skills only; add antialgorithm, agent-browser, pstack set; add to-spec and to-tickets beside to-prd and to-issues.
- D46 paths: v3 components in `components/home/`, v3 primitives in `components/home/ui/`, pure logic in `lib/<area>/`. v3 never imports `components/ui/*` or the Console tokens.
- D48 pstack agents: drop poteto-agent and comment-sicko (reasons in TSV).
- D49 metrics: at most one rounded, high-level number per role or project, only with a source; conservative variant on conflict; no before/after detail.
- D50 role facts: current role and one earlier start date corrected per owner answers.
- D53 featured projects (6): streaming-platform, ride-lab, pipeline-patterns-cdc, weatherwise, f1-prediction-pipeline, minilake. Fallback for minilake if its README cannot support the copy: System-Design-DE.
- D54 token isolation: `app/(v3)/v3.css` loads `tailwind.v3.config.js` through `@config`; the old config and `components/ui/*` stay with the old site until V24.
- D56 visual RED: every UI ticket writes `tests/ui/<ticket>.checks.json` (DOM, ARIA, computed style, box, axe) and runs it red against the stub before building.

## 3. Information architecture

One page. Dock order equals page order. Everything below the fold also appears in the palette.

| # | Section (id) | Shows | Built by | Data |
|---|---|---|---|---|
| 1 | Hero (`#top`) | name (static h1), title, intro (blur-reveal), location, Ask + Email; dither character | V13a, V13b | `content/home.md`, `kb/profile.md` |
| 2 | Experience (`#experience`) | 4 roles + 2 degrees on a spine; mark tile, role, dates, one line; disclosure; sticky year pills | V14 | `kb/experience/*`, `content/experience.md`, `content/education.md`, `public/logos/` |
| 3 | Projects (`#projects`) | 6 folder cards; tree on hover or focus-within; GitHub/Private, README, Ask | V15a, V15b | `content/work/*.md`, `content/trees/*.json`, `public/work/` |
| 4 | Stack (`#stack`) | gray logo + name grid, colour on hover; At work / In projects; "where used" tooltip | V16 | `kb/skills.md`, `simple-icons` |
| 5 | Contact (`#contact`) | one line, email, GitHub, LinkedIn with hover cards | V20 | `kb/profile.md` |
| 6 | Now (`#now`) | contribution calendar + text summary; On rotation; public repos pushed in 7 days with fetch time | V18, V19, V23w | `lib/github/*`, `content/rotation.json` |
| - | Dock, palette, chat | see D08, D15, D26 | V12, V21, V22 | `lib/nav/*`, `/api/chat` (unchanged) |

## 4. Design system v3 outline

`DESIGN.md` is rewritten in V3 through antialgorithm. No palette is locked here; V3 picks every value and the V6b contrast test is the final word.

Constraints V3 must meet
- One grammar for every section: one surface ladder (ground, surface, raised), one border rule (hairline plus `--border-strong` for controls), one radius scale with outer = inner + padding, one elevation (floating layers only). Sections must not read as stitched kits; V3 states the grammar once and each component entry cites it.
- Colour roles (components use roles, never raw values): `--bg`, `--surface`, `--surface-hover`, `--border`, `--border-strong`, `--fg`, `--fg-muted`, `--fg-subtle` (icons only), `--accent`, `--accent-fg`, `--focus`, `--ok`, `--bad`, `--elev`, `--mark-tile` (light tile behind multi-colour marks in dark).
- Contrast: text >= 4.5:1 on `--bg` and `--surface` in both themes; `--border-strong`, `--focus` and control edges >= 3:1 (SC 1.4.11). Values may be hex or oklch; the test parses both.
- One accent hue, used only for focus, link hover, active dock item and the current-role marker.
- Character ink and paper are `--fg` and `--bg`, resolved at runtime to sRGB.

Type (starting points; Google Sans Flex unless noted; sentence case)
- display 44px / 1.05 wght 560 (hero name only); h2 24px / 1.2 wght 520; h3 17px / 1.35 wght 500; body 16px / 1.6; small 14px / 1.5; caption 13px / 1.4.
- mono (Google Sans Code) 13px / 1.4: dates, paths, trees, fetch times; never headings or buttons. Tabular numbers for dates and counts. Container 60rem.

Spacing, layers, motion
- 4px base: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128. Section gap 128 desktop, 96 phone.
- z: content 0, sticky pills 10, dock 50, hover card 60, chat 70, palette 80.
- `scroll-padding-top` >= sticky pill height + 8px; `main` padding-bottom >= dock height + 32px; `overflow-x: clip` (not hidden) on the page wrapper so sticky works.
- Durations 120 / 200 / 320 / 560 / 1100ms; easing out `cubic-bezier(0.23,1,0.32,1)`; only transform, opacity, filter animate.

Reduced motion (per effect)
| Effect | Normal | Reduced |
|---|---|---|
| Lenis | inertial scroll | off, native jumps |
| GSAP reveals | fade-up 12px once | none; content visible from first paint; `<noscript>` style forces visible |
| blur-reveal (intro) | per-word blur rise | plain text |
| Dither character | bob, blink, eyes, hello scale-in | static frame, eyes centred, hello instant |
| Dock indicator, highlight | spring | instant |
| Card folder tilt | tilt + crossfade | no tilt, opacity swap |
| animated-list, fade-through, skeleton | stagger, fade + blur, pulse | static, instant, static |
| Theme switch | 240ms crossfade | instant |
| Hover card, palette, chat | scale 0.98 + fade | instant |

## 5. Skills and agents roster

Agents (`.claude/agents/`; rewritten in V4; new agents first used only after the G1 session boundary, else general-purpose with the agent body as the prompt, logged; lesson 2026-11-15)
| Agent | Action | Model | Skills | Tickets |
|---|---|---|---|---|
| toolsmith | add | sonnet | verification-gate, tdd, blast-radius, agent-browser, create-verification-skill | V17a, V17b, V24c |
| design-director | rewrite (keep hallmark, drop impeccable) | opus (spec only) | antialgorithm, hallmark, principle-exhaust-the-design-space, principle-experience-first, emil-design-eng, minimalist-ui | V3 |
| frontend-builder | rewrite (drop vercel-*) | sonnet | portfolio-design, shadcn-usage, emil-design-eng, tdd, agent-browser, verify-ui | V6a-c, V8, V14, V15a-b, V16, V18, V20, V21, V24a-b, V27 |
| motion-engineer | rewrite (Lenis, GSAP, dither) | sonnet | portfolio-design, scroll-journey, emil-design-eng, tdd, verify-ui | V9a-b, V11, V12, V13a-b, V19, V23w, V23 |
| content-curator | keep, add skills | sonnet | grounded-kb, unslop, edit-article | V7a-c, V10 |
| ai-engineer | keep | sonnet | grounded-chat, claude-api, verification-gate, verify-ui | V22 |
| eval-engineer | keep | sonnet | chat-evals, verification-gate | V7d |
| ai-reviewer | keep; frontmatter opus to sonnet | sonnet | grounded-chat, chat-evals, interrogate | reviews V7a-d, V10, V17b, V22 |
| ui-inspector | rewrite (drop web-design-guidelines) | sonnet | agent-browser, verify-ui, portfolio-design, interrogate | reviews every UI ticket; V25 |
| scribe | keep | haiku | session-logging | V26, wave-end catalog merges |
| griller / answerer | add (read-only) | sonnet | grill-me, show-me-your-work / grill-with-docs | D39 rounds |
| gate-reviewer | add (read-only) | opus | interrogate, principle-prove-it-works, verification-gate, portfolio-design | G1-G4 |

Skills
- Remove (V1a): `impeccable`; vercel-labs/agent-skills (deploy-to-vercel, vercel-cli-with-tokens, vercel-composition-patterns, vercel-optimize, vercel-react-best-practices, vercel-react-native-skills, vercel-react-view-transitions, web-design-guidelines, writing-guidelines). Folders, lock entries, notice sections.
- Keep: hallmark (skill, `scripts/install-hallmark.sh`, the PostToolUse lint hook), to-prd, to-issues, every local project skill.
- Add (V1b): antialgorithm (mankidev), agent-browser (vercel-labs; if no skill folder upstream, a thin project skill from agent-browser.dev/commands), pstack skills (interrogate, arena, blast-radius, show-me-your-work, unslop, create-verification-skill, no-prose, principle-exhaust-the-design-space, principle-experience-first, principle-prove-it-works, principle-sequence-verifiable-units, principle-guard-the-context-window, principle-never-block-on-the-human; not poteto-mode, not pstack tdd, no pstack agents), to-spec and to-tickets (mattpocock).
- Generated (V5b): `verify-ui`.

## 6. Process

Flow
- Full lane: ticket > worker (RED, build, GREEN, mutation) > Sonnet reviewer > lead records > next wave.
- Fast lane: a one-file visual tweak after a gate goes worker > ui-inspector; logged in `changes.md`.
- Open choice mid-ticket: worker stops that branch; lead runs the D39 grill (max 6 rounds), appends a TSV row, resumes. Owner only for no-undo actions or product direction.

Waves
- At most 3 file-disjoint workers per wave; a worker edits only its owned files, anything else is stop-and-report.
- Each ticket fits about 30 min and 60 tool calls; bigger is split before it starts.
- Before W0 the lead installs dependencies once; workers never run `npm install` except V0a, V0b, V24c.
- One dev server per wave, started by the lead: `npm run dev -- -p 3100`; workers use `http://localhost:3100` and never start servers. `npm run build` runs one at a time: only V0a, V0b, V5a, V6a, V6b, V23w, V24a-c run it inside a ticket, never two in a wave; otherwise the lead builds once at wave end.
- Full `npm test` runs once per wave end (lead) and at gates; builders run only their own suites.
- Workers never stage or commit. The lead commits per wave on `v3/build` with explicit paths and checks `git diff --cached --name-status` first (owner's standing yes required, see section 10).
- Shared files (`tests/CATALOG.md`, ledger): workers write `results/<ticket>/catalog-rows.md` and `ledger/<date>/workers/<ticket>.md`; scribe merges at wave end.
- Health: workers write a progress line every 15 min and background long commands to a log file; lead health check at 45 min (stuck = no output or file change for 20 min, same failing command 3+ times, or edits outside owned files); status line to the owner at 90 min; 2-hour session guard.

TDD
- Logic: `node --test` on pure ESM under `lib/` (no JSX). RED before code to `results/<ticket>/red.out`, GREEN to `green.out`, one mutation per suite to `mutation.out`, then `git diff --stat` proves the source restored.
- Rendered behaviour: `tests/ui/<ticket>.checks.json` run by `node scripts/verify-ui.mjs` (V5b) against port 3100. RED = the checks fail on the stub for the stated reason; never a screenshot of a stub. Tickets with checks but no unit suite add one mutation: delete the line that earns a check, see it fail, restore.
- Shots (`node scripts/shots.mjs`): 1440x900 and 390x844 (dock also 360x780), light and dark, reduced motion, plus the hover and focus states the ticket names. At most about 30 per review, every shot viewed.
- Checker fixtures come from live captures or the reviewer, never only from the builder. Banned-name tests use `{{BANNED_n}}` placeholders and include underscore, camelCase and hyphen variants.

Content safety
- Any image from the Drive KB is viewed for names and numbers before it enters `public/`. The D53 set needs none.
- Tree JSON, repo descriptions and copy are scanned against `lib/chat/banned.js` and the employer and client names in `kb/experience/` before commit.

Review gates (Opus gate-reviewer + Gemini 4 Neon, independent, same brief)
- Neon: `delegate_task`, model `gemini-4-neon`, provider `antigravity`, fallback `cursor`; both down: a second Sonnet reviewer, gap logged.
- G1 foundation (after W4): audit 0 high, build, all tests, chat untouched, lint, CI green on the pushed branch, skills and agents consistent, DESIGN.md coherent, V7 content honest (ai-reviewer PASS), V3b prototypes shown; owner picks character form and hero composition.
- G2 design (after W9): hero, character, dock, timeline at the standard states against the G1 pick; contrast; reduced motion; LCP and CLS on `next start` at 390x844 via PerformanceObserver (CPU throttle if agent-browser supports it, else noted).
- G3 data, chat, wiring (after W14): `GITHUB_DATA=fail` fallbacks, banned-name filter, no secret in `.next/static`, rotation honesty, chat paths changed only by H1-H7 (`git diff main -- lib/chat app/api/chat` reviewed against chat-security.md), chat and palette keyboard flows, scroll fps, budget on `/v3`.
- G4 final (after W20): full flow both themes and viewports, D31 measured, axe 0 serious, CI green, docs current, no legacy left.
- Verdict format per global CLAUDE.md. FAIL from either reviewer: fresh Sonnet fix ticket, rerun only the failing reviewer; max 3 cycles, then `errors.md` and surface.

CI additions (V0b, V5a)
- `npm run lint` (eslint 9 flat, eslint-config-next incl. jsx-a11y), `npm audit --omit=dev --audit-level=high`, `npm run check:bundle` (routes and caps in `scripts/budget.json`), `npm run check:secrets` (`sk-ant-`, `ghp_`, `github_pat_` and env values in `.next/static`). Build step sets `GITHUB_DATA=fixture`. No browser in CI.

## 7. Tickets

Format: `id title (depends)`; then model, agent, skills / files owned / RED + mutation / done. `sections/` = `components/home/sections/`; `ui/` = `components/home/ui/`.

### W0: stack, skill removal, brief

V0a Next 16 + React 19 + deps (none)
- Sonnet, general-purpose (toolsmith not registered yet); verification-gate, diagnose.
- Files: `package.json`, `package-lock.json`, `components/ui/*.jsx` (only if React 19 forces it), `results/V0a/**`.
- Adds pinned: lenis 1.3.30, gsap 3.15.1, @gsap/react 2.1.2, next-themes, simple-icons, server-only, axe-core (dev). Keeps puppeteer-core (Hallmark) and three (old site until V24c).
- RED: `npm audit --omit=dev` (28 advisories) and `npm ls next react` saved. Mutation: n/a (no suite).
- Done: audit 0 high; build exit 0 (Turbopack; `--webpack` fallback logged as a TSV row); `npm test` all pass with count; `/` dark and light shots match pre-upgrade; console 0 errors; chat sends or shows the no-key message; chat paths byte-identical to main; first-load JS of `/` and `/_not-found` (framework floor) recorded in `results/V0a/baseline.md`.

V1a Skill removal and lock test (none)
- Sonnet, general-purpose; write-a-skill, verification-gate, adapt-copy.
- Files: `.claude/skills/impeccable/`, the nine vercel-labs folders, `skills-lock.json`, `.claude/skills/THIRD_PARTY_NOTICES.md`, `tests/tooling/skills.test.mjs`, `tests/tooling/skills.allowlist.json`, `tests/tooling/skills.expected.json` (removed and required names).
- RED: test asserts every lock entry has a folder and every folder has a lock entry or an allowlist line (local skills), no impeccable or vercel-labs/agent-skills source, a notices section per vendored source, SKILL.md `name` equals folder, no symlink under `.claude/skills` (`find -type l`), no absolute local path and no banned name in any skill file; fails on today's tree. Mutation: re-add one removed lock entry, test fails.
- Done: GREEN; hallmark folder and `.claude/settings.json` hook untouched and the hook still runs (`echo '{}' | node .claude/skills/hallmark/scripts/lint-hook.mjs` exits 0).

V2 Reviewer brief and grill protocol (none)
- Opus, general-purpose (model opus); show-me-your-work, grill-me.
- Files: `ledger/reviewer-brief.md`, `docs/v3/grill-protocol.md`.
- RED: Haiku structural check (required headings) run against the current files first; fails.
- Done: brief covers Next 16, kb canon, D49 metric rule, token isolation, verify-ui RED rule, per-gate checks, lessons folded in; protocol gives griller and answerer prompts, TSV columns, NEEDS-HUMAN route; check passes.

### W1: lint, vendoring, experience content

V0b ESLint 9 and lint fixes (V0a)
- Sonnet, general-purpose; verification-gate.
- Files: `eslint.config.mjs`, `package.json` (lint script, eslint devDeps), `package-lock.json`, lint fixes in `app/page.js`, `app/layout.js`, `components/**`, `scripts/**`. Never `lib/chat/**` or `app/api/chat/**`: findings there get a scoped override in the config with a comment.
- RED: `npm run lint` fails (missing script) saved. Mutation: n/a.
- Done: lint exit 0; build exit 0; chat paths byte-identical to main.

V1b Vendor new skills (V1a)
- Sonnet, general-purpose; write-a-skill, adapt-copy.
- Files: new folders per section 5 Add, `skills-lock.json`, `.claude/skills/THIRD_PARTY_NOTICES.md`, `tests/tooling/skills.allowlist.json`, `tests/tooling/skills.expected.json`.
- RED: add the new names to `skills.expected.json`; the V1a test fails. Mutation: drop one notice section, test fails.
- Done: GREEN; adapt-copy read of each vendored skill (Cursor-only frontmatter stripped, no source-project vocabulary, no Cursor subagent calls) logged in `results/V1b/adapt.md`; to-prd and to-issues still present.

V7a Experience and education content (owner answers)
- Sonnet, content-curator; grounded-kb, unslop, edit-article.
- Files: `kb/experience/**`, `kb/profile.md`, `content/experience.md`, `content/education.md`.
- Input: `ledger/2026-12-09/kb-delta.md` and the owner answers (private; nothing copied into public notes).
- RED: `npm run check:kb` baseline saved; a grep list of the facts to change (current title and start, one start date, metric count per role) run first and shows the old values. Mutation: n/a (checked by V7d).
- Done: D49 and D50 applied; kb's narrower scope kept for the two earlier roles (lead default); every changed fact has a source line; check:kb green; no banned or retired name.

### W2: design spec, CI, trees

V3 DESIGN.md v3 (V1b)
- Opus, design-director; antialgorithm, hallmark, principle-exhaust-the-design-space, principle-experience-first, emil-design-eng, minimalist-ui.
- Files: `DESIGN.md`, `docs/v3/design-moves.tsv`.
- RED: Haiku structural check (roles both themes, grammar section, character spec with two forms, dock/card/timeline anatomy, Banned list) fails on today's DESIGN.md.
- Done: section 4 constraints met; palette chosen through antialgorithm with each move logged; two character forms and two hero compositions specified for V3b; check passes.

V5a CI, bundle and secret checks (V0b, V1a)
- Sonnet, general-purpose; tdd, verification-gate.
- Files: `.github/workflows/ci.yml`, `scripts/check-bundle.mjs`, `scripts/check-static-secrets.mjs`, `scripts/budget.json`, `tests/tooling/budgets.test.mjs`, `package.json` (scripts block only).
- RED: bundle parser (known chunk set gives known gzip sum; missing route fails loudly) and secret scanner (planted `sk-ant-` flagged, clean tree passes) fail with modules missing. Mutation: remove one scanner pattern, test fails.
- Done: GREEN; `budget.json` caps `/` at the V0a measured value (no-regression); both checks pass on a fresh build; CI yaml sets `GITHUB_DATA=fixture`; CI green once the owner pushes.

V7c Repo trees and home copy (owner answers)
- Sonnet, content-curator; grounded-kb, tdd.
- Files: `scripts/extract-repo-trees.mjs`, `lib/trees/**`, `tests/trees/**`, `content/trees/*.json`, `content/home.md`.
- RED: tests for the pure core: depth cap 2, max 12 rows then "more", sort dirs first, drop dotfiles except `.github`, drop any entry matching a banned or client name in plain, underscore, camelCase or hyphen form. Mutation: remove the camelCase variant, test fails.
- Done: GREEN; script reads top-level structure via `gh api` for the 6 D53 repos and writes JSON; scan clean; `content/home.md` holds the hero sentence and contact line with sources.

### W3: prototypes, roster, projects content

V3b Character and hero prototypes (V3)
- Sonnet, general-purpose (V4 rewrites frontend-builder in this wave); arena, emil-design-eng.
- Files: `scratch/v3b/**` only (throwaway, not shipped), `results/V3b/**`.
- RED: n/a (throwaway); each prototype must render at 1440 and 390 in both themes.
- Done: 2 character forms x 2 hero compositions as static pages plus shots; arena comparison table; one-paragraph recommendation for the owner.

V4 Roster, CLAUDE.md, PRODUCT.md (V1b)
- Sonnet, general-purpose; write-a-skill.
- Files: `.claude/agents/*.md`, `CLAUDE.md`, `PRODUCT.md`.
- RED: grep checks run first and fail: no agent names impeccable or vercel-*; every skill an agent lists exists; toolsmith, griller, answerer, gate-reviewer exist; CLAUDE.md says Next 16. Mutation: n/a.
- Done: section 5 roster applied; checks pass; PRODUCT.md uses the kb canon name and WCAG 2.2 AA.

V7b Featured projects content (V7a)
- Sonnet, content-curator; grounded-kb, unslop.
- Files: `kb/projects/**`, `content/work/*.md` (6 D53 files; a new `minilake.md` in both).
- RED: check:kb baseline; a list of each new point with its README line, read via `gh` before writing. Mutation: n/a.
- Done: each bullet-bank point confirmed against the repo README or dropped (lead default); D49 applied; check:kb green; no Drive image used.

### W4: verify-ui, KB rebuild and evals

V5b agent-browser shots and verify-ui (V1b, V0a)
- Sonnet, general-purpose; create-verification-skill, agent-browser, tdd.
- Files: `scripts/shots.mjs`, `scripts/verify-ui.mjs`, `scripts/shots.config.json` (route), `lib/tooling/**`, `tests/tooling/verify-ui.test.mjs`, `.claude/skills/verify-ui/**`.
- RED: tests for the shot plan (8 standard states) and the check evaluator (exists, count, attr, style, box, text, axe serious count) on recorded agent-browser JSON; fail with modules missing. Mutation: evaluator ignores `axe`, test fails.
- Done: GREEN; first agent-browser run verified on this Windows machine (fallback ego-browser logged); a sample checks file passes against `/`.

V7d KB rebuild, evals, claim check (V7a, V7b, V7c)
- Sonnet, eval-engineer; chat-evals, grounded-kb, verification-gate.
- Files: `lib/kb.generated.js`, `evals/cases.jsonl` (fact updates only), `results/V7d/**`, plus fact-only fixture updates found in the V7a review: the old Rocket start month and the figures D49 and D58 removed in `evals/fake-answers.json`, `evals/cases.jsonl`, `evals/probes.json`, `tests/chat/t4b-honest.test.mjs`, `tests/chat/t4c.test.mjs`, `tests/evals/{reviewer-probes,t5c,t5d,t5e}.test.mjs` (list in results/V7a review, S1 logs).
- RED: `npm run eval:offline` and claim-check tests against the rebuilt real KB run before case edits; failures listed. Mutation: n/a (existing suites).
- Done: build-kb, check:kb, `npm test`, `eval:offline` green; claim check run against the real built KB; ai-reviewer PASS on honesty.

Gate G1 (Opus + Neon; owner picks the V3b character and hero; owner pushes `v3/build`). Fresh session after.

### W5: route group, skill, getters

V6a Route group, v3 layout, placeholder (G1, V5b)
- Sonnet, frontend-builder; portfolio-design (old, for isolation), verify-ui.
- Files: `app/layout.js` and `app/page.js` moved to `app/(site)/`, `app/globals.css` moved to `app/(site)/`, `app/(v3)/layout.js`, `app/(v3)/v3/page.js`, `app/(v3)/v3.css` (minimal), `tests/ui/V6a.checks.json`.
- RED: checks fail: `/v3` 200, robots noindex, viewport `viewport-fit=cover`, computed font Google Sans Flex, `/` hero still present. Mutation: drop the noindex export, check fails.
- Done: GREEN; build exit 0; `/` shots unchanged; `app/api/**` untouched.

V8 portfolio-design skill v3 (V3, G1)
- Sonnet, frontend-builder; write-a-skill, no-prose.
- Files: `.claude/skills/portfolio-design/**`.
- RED: structural check (role names, grammar, banned list, isolation rule) fails on the old skill. Done: matches DESIGN.md v3 exactly; Console content removed.

V10 Home content getters (V7d)
- Sonnet, content-curator; tdd, grounded-kb.
- Files: `lib/home/content.js`, `tests/home/content.test.mjs`.
- RED: `getTimeline()` (4 roles + 2 typed degrees, newest first, current flagged), `getProjects()` (6, image or null, tree from JSON), `getStack()` (work/project labels), `getProfileLinks()`, `getHero()`. Mutation: drop a role, test fails.
- Done: GREEN; `lib/content.js` untouched so `/` still builds.

### W6: tokens, providers, dither engine

V6b v3 tokens and contrast (V6a)
- Sonnet, frontend-builder; tdd.
- Files: `app/(v3)/v3.css`, `tailwind.v3.config.js`, `lib/design/contrast.js`, `tests/design/contrast.test.mjs`.
- RED: test parses `v3.css` (hex and oklch), checks every DESIGN.md pair (text 4.5, controls and focus 3.0) in both themes; fails. Mutation: lighten `--fg-muted`, test fails.
- Done: GREEN; `@config` isolation proven (a Console class used under `/v3` produces no CSS: grep built CSS); build exit 0 with Turbopack (fallback logged).

V9a Providers, scroll, theme, events (G1)
- Sonnet, motion-engineer; tdd, emil-design-eng, scroll-journey.
- Files: `components/home/Providers.js`, `lib/motion/**`, `lib/theme/**`, `lib/nav/sections.js`, `lib/nav/events.js`, `tests/motion/**`, `tests/theme/**`, `tests/nav/sections.test.mjs`.
- RED: section order equals D09; reduced-motion map; Lenis lifecycle is StrictMode-safe (double mount gives one instance, cleanup destroys it, `gsap.ticker` callback removed); theme strategy runs `flushSync` inside the view-transition callback and fires `theme-change`; events contract (`assistant:open`, `palette:open`, `chat:focus`, `modal:open/close` stop and start Lenis). Mutation: remove `lenis.destroy()` from cleanup, test fails.
- Done: GREEN; Lenis and GSAP loaded by dynamic import after first paint; ResizeObserver on `main` calls `lenis.resize()` and `ScrollTrigger.refresh()`; LazyMotion provider (`domAnimation`).

V11 Dither engine (V3, G1)
- Sonnet, motion-engineer; tdd.
- Files: `lib/dither/**`, `tests/dither/**`.
- RED: Bayer 4x4 values; 50% gray dithers to half ink; eye offset clamps to socket; state machine idle > hover > hello (1.6s) > idle on a fake clock; the G1-picked form at t is deterministic; `toSVGPath(frame)` for the SSR poster; colour resolver maps any CSS colour to sRGB through an injected probe. Mutation: threshold off by one, test fails.
- Done: GREEN; 1000 frames under 2 ms each in node timing.

### W7: primitives, page shell, contributions

V6c v3 primitives (V6b)
- Sonnet, frontend-builder; shadcn-usage, tdd.
- Files: `ui/button.js`, `ui/input.js`, `ui/badge.js`, `ui/separator.js`, `ui/tooltip.js`, `lib/ui/**`, `tests/ui-lib/**`, `app/(v3)/v3/probe/page.js` (development only, `notFound()` in production), `tests/ui/V6c.checks.json`.
- RED: tooltip state machine: opens on hover and focus, stays while the pointer is over the tooltip, Escape closes without moving focus, no open on touch (SC 1.4.13); DOM checks on the probe block. Mutation: Escape handler removed, test fails.
- Done: GREEN; primitives use v3 roles only; no import from `components/ui/`.

V9b Page shell and stubs (V9a, V6b)
- Sonnet, motion-engineer; verify-ui.
- Files: `app/(v3)/layout.js` (Providers, noscript reveal style, `overflow-x: clip`), `app/(v3)/v3/page.js` (`revalidate = 900`), `sections/*.js` stubs, `components/home/Reveal.js`, `ui/content-skeleton.js`, `tests/ui/V9b.checks.json`.
- RED: checks fail: six sections in D09 order with ids and h2; SSR HTML has no hard-coded `data-theme` and no opacity 0 on `h1`; `scroll-padding-top` set; `main` padding-bottom >= dock height + 32; `<noscript>` style present; reduced motion leaves Lenis off. Mutation: drop `scroll-padding-top`, check fails.
- Done: GREEN; axe 0 serious on the shell.

V17a GitHub source and contributions (V0a)
- Sonnet, toolsmith; tdd, principle-prove-it-works.
- Files: `lib/github/source.js`, `lib/github/contributions.js`, `tests/github/contributions.test.mjs`, `tests/fixtures/github/contrib-*`, `scripts/capture-github-fixtures.mjs`.
- RED: captured HTML parsed by `tool-tip[for]` id to day counts; GraphQL and proxy payloads to one shape; chain falls through on 500, timeout (`AbortSignal.timeout`) and rate-limit headers; `GITHUB_DATA=fixture|fail` honoured. Mutation: ignore the `for` id and read order, test fails.
- Done: GREEN; GraphQL call wrapped in `unstable_cache` (revalidate 3600); fixtures captured live by the script.

### W8: dock, character, repos

V12 Dock (V9b, V6c)
- Sonnet, motion-engineer; portfolio-design, emil-design-eng, verify-ui.
- Files: `components/home/Dock.js`, `ui/fluid-hover-highlight.js`, `lib/nav/active.js`, `tests/nav/active.test.mjs`, `tests/ui/V12.checks.json`.
- RED: active pick from intersection entries (ties, top and bottom edges); DOM checks: real `<a href="#id">`, `aria-current`, 7 targets >= 44px at 390, fits 360 with no overflow, no dock width change when the active item changes (box equal), focus never hidden (Tab walk: every focused box clears the dock), dock hidden while `chat:focus` is set on phones. Mutation: flip tie-break, test fails.
- Done: GREEN; Lenis `scrollTo` with offset; shots rest, hover, active, focus, both themes.

V13a Dither character component (V11, V9a)
- Sonnet, motion-engineer; emil-design-eng, verify-ui.
- Files: `components/home/DitherCharacter.js`, `tests/ui/V13a.checks.json`.
- RED: checks fail: wrapper is a button "Say hello"; empty `aria-live="polite"` node present at rest; SSR poster SVG with exact width and height; canvas CSS size an integer multiple of 64 and backing store = CSS size x DPR; Enter shows "hello!"; `data-frames` stops increasing offscreen for 2s; theme toggle redraws in the same frame (ink equals resolved `--fg` after `theme-change`). Mutation: remove the offscreen stop, check fails.
- Done: GREEN; fps >= 55 at 1440 (rAF counter); reduced motion static.

V17b Repos, entry, failure modes (V17a)
- Sonnet, toolsmith; tdd, principle-prove-it-works.
- Files: `lib/github/repos.js`, `lib/github/index.js` (imports `server-only`, re-exports the pure core), `tests/github/repos.test.mjs`, `tests/fixtures/github/repos-*`.
- RED: 7-day filter on a fake clock; forks and archived out; banned placeholder in name or description in plain, underscore, camelCase and hyphen forms dropped; max 8; full failure throws in production runtime and returns fallback at build (injected env). Tests import the core, never the `server-only` entry. Mutation: window 8 days, test fails.
- Done: GREEN; token read only from `process.env.GITHUB_TOKEN`; ai-reviewer PASS on the filter.

### W9: hero, timeline, rotation

V13b Hero (V13a, V10, V9b)
- Sonnet, motion-engineer; portfolio-design, verify-ui.
- Files: `sections/Hero.js`, `ui/blur-reveal.js`, `tests/ui/V13b.checks.json`.
- RED: checks fail: h1 name text from kb, visible in SSR; intro has blur-reveal; Ask fires `assistant:open`; Email is `mailto:`; character right at 1440, above name at 390, per the G1 pick. Mutation: give h1 `opacity-0`, check fails.
- Done: GREEN; CLS 0 on load at 390.

V14 Experience timeline (V9b, V10, V6c)
- Sonnet, frontend-builder; portfolio-design, verify-ui.
- Files: `sections/Experience.js`, `components/home/Timeline.js`, `lib/home/timeline.js`, `tests/home/timeline.test.mjs`, `tests/ui/V14.checks.json`.
- RED: side assignment and year grouping (unit); DOM: entries alternate sides at 1440, one column at 390, year pills `position: sticky`, disclosure `aria-expanded` toggles by keyboard, marks gray at rest, `--mark-tile` behind multi-colour marks in dark, monogram tiles where no own mark exists (lead default). Mutation: side parity flipped, test fails.
- Done: GREEN; axe 0 serious.

V19 On rotation (V9a, V9b)
- Sonnet, motion-engineer; tdd, verify-ui.
- Files: `components/home/OnRotation.js` (server wrapper decides the placeholder gate), `components/home/OnRotationCard.js`, `ui/fade-through.js`, `content/rotation.json`, `lib/rotation.js`, `tests/rotation/**`, `scripts/resolve-rotation-covers.mjs`, `tests/ui/V19.checks.json`.
- RED: bucket index at fixed times, delay to the next boundary; server gate returns null when any row is a placeholder and `VERCEL_ENV=production`; DOM: label "On rotation", no hydration warning. Mutation: `ceil` for `floor`, test fails.
- Done: GREEN; shots of the swap and reduced state viewed.

Gate G2 (Opus + Neon; checked against the G1 pick; LCP and CLS measured). Fresh session after.

### W10: cards, stack, Now

V15a Project card and file tree (V6c, V10)
- Sonnet, frontend-builder; portfolio-design, emil-design-eng, verify-ui.
- Files: `components/home/ProjectCard.js`, `components/home/FileTree.js`, `lib/home/tree.js`, `tests/home/tree.test.mjs`, `tests/ui/V15a.checks.json`.
- RED: tree rows flatten with depth and "more" row (unit); DOM: tree `aria-hidden` with no focusables, revealed on hover and focus-within without moving focus off the action, private shows disabled with tooltip, no image gives a typographic cover, reduced motion no tilt. Mutation: tree row cap removed, test fails.
- Done: GREEN; no `three` import.

V16 Stack logos (V10, V6c)
- Sonnet, frontend-builder; tdd, verify-ui.
- Files: `sections/Stack.js`, `lib/logos.js`, `tests/logos/**`, `tests/ui/V16.checks.json`.
- RED: every `kb/skills.md` skill maps to an icon or a text tile; brand hex only when >= 3:1 on each theme ground; DOM: "where used" tooltip hoverable, persistent, Escape-dismissible. Mutation: threshold 3 to 2, test fails.
- Done: GREEN; only the tooltip and roving-group islands ship client JS (D70).

V18 Now section (V17b, V9b)
- Sonnet, frontend-builder; portfolio-design, verify-ui.
- Files: `sections/Now.js`, `components/home/ContributionCalendar.js`, `components/home/ActiveRepos.js`, `ui/animated-list.js`, `lib/calendar.js`, `tests/calendar/**`, `tests/ui/V18.checks.json`.
- RED: 53x7 grid aligned on Sunday, levels 0-4, month labels, total and a text summary (unit); DOM with `GITHUB_DATA=fail`: profile link instead of calendar, "Recent work" list labelled, no error text. Mutation: Sunday offset off by one, test fails.
- Done: GREEN; Suspense with skeleton; fetch time and "Public repositories pushed in the last 7 days" shown; `aria-live="off"`.

### W11: sheet, contact, palette

V15b Projects section and README sheet (V15a, V9a)
- Sonnet, frontend-builder; portfolio-design, verify-ui.
- Files: `sections/Projects.js`, `components/home/ReadmeSheet.js`, `tests/ui/V15b.checks.json`.
- RED: DOM: 6 cards; README opens a dialog with focus trap and return; `modal:open` stops Lenis; sheet body has `data-lenis-prevent`; Ask fires `assistant:open` with the project. Mutation: drop `data-lenis-prevent`, check fails.
- Done: GREEN; no PaperCrumple import.

V20 Contact and hover cards (V6c, V10, V12)
- Sonnet, frontend-builder; portfolio-design, verify-ui.
- Files: `sections/Contact.js`, `components/home/SocialHoverCard.js`, `tests/ui/V20.checks.json`.
- RED: DOM: card opens on hover and focus, stays while hovered, Escape closes, touch tap goes to the link, only kb facts, no counts. Mutation: remove hover persistence, check fails.
- Done: GREEN; highlight follows links.

V21 Command palette (V9b, V10, V12)
- Sonnet, frontend-builder; tdd, verify-ui.
- Files: `components/home/CommandPalette.js`, `lib/palette/**`, `tests/palette/**`, `tests/ui/V21.checks.json`.
- RED: ranking and filtering; last row "Ask the assistant about '<text>'" when text is non-empty; `/` ignored while an input is focused or the shortcut is off (unit); DOM: combobox roles, Lenis stopped while open, no external favicon request. Mutation: drop the Ask row, test fails.
- Done: GREEN; Enter on a section scrolls with dock offset.

### W12: chat

V22 Chat UI (V9a, V6c, V12)
- Sonnet, ai-engineer; grounded-chat, tdd, verify-ui.
- Files: `components/home/Chat.js`, `ui/ai-conversation.js`, `lib/chat-ui/**`, `tests/chat-ui/**`, `tests/ui/V22.checks.json`.
- RED: payload built through `toApiMessages` (same shape as `tests/chat/widget-payload.test.mjs`); suggested questions from kb copy; error and rate-limit states map to text (unit); DOM: non-modal dialog, Escape closes, focus returns, input focus sets `chat:focus` and the dock hides at 390, thread has `data-lenis-prevent`. Mutation: send raw messages, test fails.
- Also the H5 client contract (chat-security.md s3, s4 H5): sig forwarding, 500-char counter, questions-left state.
- Done: GREEN; no change to `lib/chat/**` or `app/api/chat/**` beyond H1-H7; ai-reviewer PASS.

### W13: wiring

V23w Wiring (V13b, V14, V15b, V16, V18, V19, V20, V21, V22)
- Sonnet, motion-engineer; emil-design-eng, verify-ui.
- Files: `app/(v3)/v3/page.js`, `components/home/Providers.js`, `sections/Now.js` (mounts OnRotation), `scripts/budget.json` (adds `/v3` at the D31 budget), `tests/ui/V23w.checks.json`.
- RED: DOM: Chat, CommandPalette and character load by `next/dynamic` after first paint; every entry point opens chat (dock, hero, card, palette); OnRotation mounted or absent per the server gate. Mutation: import Chat statically, `check:bundle` fails.
- Done: GREEN; `check:bundle` passes for `/v3`.

### W14: motion polish

V23 Motion polish (V23w)
- Sonnet, motion-engineer; scroll-journey, emil-design-eng, verify-ui.
- Files: `components/home/Reveal.js`, `lib/motion/**`, `tests/motion/**`.
- RED: reveal config per section and reduced-motion mapping tests updated first. Mutation: reduced map returns motion, test fails.
- Done: GREEN; scroll fps >= 55 at 1440; no element driven by both GSAP and motion and no `motion.` import (grep, `m.` only); no infinite tween inside a scrubbed timeline; dock jumps settle in 1100ms.

Gate G3 (Opus + Neon). Fresh session after.

### W15-W17: swap (one worker each, never touching `app/api/**`)

V24a Swap (G3)
- Sonnet, frontend-builder; blast-radius, verification-gate.
- Files: `app/(site)/**` (delete), `app/(v3)/v3/page.js` to `app/(v3)/page.js`, `app/(v3)/v3/**` (delete, incl. probe).
- RED: verify-ui check that `/` shows the dock and `/v3` 404s fails. Done: GREEN; build exit 0.

V24b Delete legacy (V24a)
- Sonnet, frontend-builder; blast-radius.
- Files: `components/site/**`, `components/*.jsx`, `components/*.css`, `components/ui/**`, `lib/content.js`, `tailwind.config.js` (replaced by `tailwind.v3.config.js` renamed).
- RED: blast-radius importer list saved; build must fail while any importer remains. Done: build, test, lint green.

V24c Deps, budgets, tooling routes (V24b)
- Sonnet, toolsmith; verification-gate.
- Files: `package.json`, `package-lock.json` (remove three, both Fontsource packages, unused plugins), `scripts/budget.json` (`/` at D31), `scripts/shots.config.json` (route `/`).
- RED: `check:bundle` on `/` at the D31 cap run first. Done: build, test, lint, audit, budget, secrets green.

### W18-W20: audit, fixes, records

V25 Accessibility and performance audit (V24c)
- Sonnet, ui-inspector; verify-ui, agent-browser, interrogate. Files: `results/V25/**`.
- RED: n/a (audit only; every finding becomes a failing check in V27).
- Done: axe per state, keyboard path log, LCP, CLS, INP and JS vs D31, findings as file:line fixes.

V27 Audit fixes (V25)
- Sonnet, frontend-builder; verify-ui, tdd, agent-browser. Files named by V25 only.
- RED: each finding gets a failing check line in `tests/ui/V27.checks.json` (or a unit test) before the fix. Done: all GREEN or logged with reason; affected shots retaken.

V26 Docs and records (V27)
- Haiku, scribe; session-logging.
- Files: `docs/NOTES.md`, `README.md`, `CLAUDE.md` (Layout, Commands), `tests/CATALOG.md`.
- RED: structural check run before the edit fails (no v3 entry in NOTES.md; CATALOG.md missing rows for tests added since V0a).
- Done: v3 entry, new commands, every new test row merged; no private kb notes copied.

Gate G4 (Opus + Neon).

V28 Pull request (G4)
- Lead action outside the ticket format (no model spawn; files: none; RED: PR check `check` must be green). PR `v3/build` into `main`; CI green; body per the `pr` skill; author Dhanush, no co-author trailer. Merge and deploy only on the owner's yes.

### Wave list
- W0: V0a, V1a, V2. W1: V0b, V1b, V7a. W2: V3, V5a, V7c. W3: V3b, V4, V7b. W4: V5b, V7d. G1.
- W5: V6a, V8, V10. W6: V6b, V9a, V11. W7: V6c, V9b, V17a. W8: V12, V13a, V17b. W9: V13b, V14, V19. G2.
- W10: V15a, V16, V18. W11: V15b, V20, V21. W12: V22. W13: V23w. W14: V23. G3.
- W15: V24a. W16: V24b. W17: V24c. W18: V25. W19: V27. W20: V26. G4, V28.

## 8. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Turbopack breaks Tailwind 3 or `@config` | V0a and V6b build first; `--webpack` fallback as a TSV row |
| React 19 peer gaps (Radix slot, lucide) | `npm ls` in V0a; pin before component work |
| Lenis and ScrollTrigger fight; StrictMode double init | V9a lifecycle test, one ticker, no pinning, refresh on resize; V23 fps |
| Dither character janks | 64x64 buffer, offscreen and hidden-tab stop, V11 frame time, V13a fps |
| GitHub markup or limits change | chain, fixtures by script, ISR keeps last good page, optional token (D45) |
| Banned name in a repo, tree or description | variant-aware filter with tests in V7c and V17b |
| Rotation shows invented taste | server gate hides placeholders in production |
| Hover-only features exclude touch and keyboard | focus-within twins, tap paths, Tab walk in checks |
| Dock hides focus (SC 2.4.11) | padding rules in section 4; V12 Tab-walk check |
| JS budget blown | dynamic imports in V23w, LazyMotion, `check:bundle` in CI |
| KB rewrite breaks claim check | V7d runs it on the real built KB; ai-reviewer; one live eval on the owner's yes |
| New agents not callable mid-session | used after the G1 boundary; generic fallback logged |
| Neon or agent-browser unavailable | cursor fallback then Sonnet; ego-browser fallback; logged |
| Mutation leaves a mutated file; parallel staging | `git diff --stat` after each run; lead stages explicit paths |
| Owner rejects the character late | picked at G1 from V3b before any dependent ticket |

## 9. Session plan

Every session starts with: `Resume from ledger/STATE.md.` The lead reads only STATE.md, this plan's sections 6-7 for its waves, and `ledger/reviewer-brief.md`. Each session ends by rewriting STATE.md with the next line below. 2-hour guard; at 300K context finish the current ticket, rewrite STATE.md, hand over.

| Session | Runs | Resume prompt | STATE.md `next:` handed to it |
|---|---|---|---|
| S1 | W0, W1 | Resume from ledger/STATE.md. Run docs/v3/PLAN.md waves W0-W1, then stop. | `next: W0 (V0a, V1a, V2), PLAN.md s7; cut v3/build from v3/plan first` |
| S2 | W2, W3, W4, G1 | Resume from ledger/STATE.md. Run waves W2-W4 and gate G1; stop for the owner's V3b pick. | `next: W2 (V3, V5a, V7c); owner push of v3/build pending` |
| S3 | W5, W6, W7 | Resume from ledger/STATE.md. Run waves W5-W7, then stop. | `next: W5 (V6a, V8, V10); G1 pick = <form>, <composition>` |
| S4 | W8, W9, G2 | Resume from ledger/STATE.md. Run waves W8-W9 and gate G2, then stop. | `next: W8 (V12, V13a, V17b)` |
| S5 | W10, W11, W12 | Resume from ledger/STATE.md. Run waves W10-W12, then stop. | `next: W10 (V15a, V16, V18); G2 findings closed` |
| S6 | W13, W14, G3 | Resume from ledger/STATE.md. Run waves W13-W14 and gate G3, then stop. | `next: W13 (V23w)` |
| S7 | W15-W18 | Resume from ledger/STATE.md. Run the swap waves W15-W17 and the V25 audit, then stop. | `next: W15 (V24a); G3 PASS recorded` |
| S8 | W19, W20, G4, V28 | Resume from ledger/STATE.md. Run W19-W20, gate G4, open the PR, then stop for the owner. | `next: W19 (V27) from results/V25 findings` |

## 10. Owner actions

- Standing yes for per-wave commits on `v3/build` (CLAUDE.md: commit only when asked). Needed before S1 ends.
- Push `v3/build` so CI runs (before G1, again before G3 and G4).
- G1: approve the foundation and pick one character form and one hero composition from V3b.
- `eval:live` once after V7d (costs money; D44). Asked at G1.
- Optional `GITHUB_TOKEN` (fine-grained, no extra permissions) in Vercel env (D45). Asked before V28.
- Fill `content/rotation.json` with real tracks (D19); until then the card stays hidden in production.
- Optional: a current-employer logo with its source (D14); until then a monogram tile.
- V28: approve the merge into `main` and the production deploy.

## 11. Review responses

G0 items adopted except where a line below says otherwise.
- Item 2, public-only trees by default: not adopted. The owner chose to show private repo trees (E9); the scan in V7c guards names instead.
- Item 3, V7c "tree frontmatter": trees move to `content/trees/<slug>.json` written by a tested script, so they are regenerated rather than hand-copied and stay out of the copy files V7b owns.
- Item 7, `'use cache'`: `unstable_cache` chosen; `'use cache'` needs `cacheComponents`, which changes caching for the whole app for one fetch.
- Item 9, active label via transform: desktop labels are always visible instead, so activation changes no width at all; the indicator still moves by transform.
- Item 1, "V1 split if too big": split into V1a (removal + lock test) and V1b (vendoring).
- Opus as planner and gate reviewer: owner override of 2026-12-09 ("opus + neon"); Opus never builds, fixes or tests. Every gate pairs it with an independent Gemini 4 Neon review.
