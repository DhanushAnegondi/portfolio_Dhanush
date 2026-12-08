# Redesign 2026: harness and tickets

Every ticket follows APIV: a builder agent does the work, the independent
**`ui-inspector`** or **`ai-reviewer`** returns `VERDICT: PASS | FAIL + fixes`, and there
are at most 3 fix cycles. The lead logs to `ledger/<date>/` as it goes. Generic
`general-purpose` subagents are not used.

## Agents (`.claude/agents/`, format follows pipeline_patterns)

| Agent | Model | Skills | Owns | Never |
|---|---|---|---|---|
| `design-director` | opus | hallmark, impeccable, design-taste-frontend, minimalist-ui (+ portfolio-design, which it writes in T2) | direction, tokens, `DESIGN.md`, hero comp | writes app code beyond tokens |
| `frontend-builder` | sonnet | shadcn-usage, vercel-react-best-practices, vercel-composition-patterns, emil-design-eng, hallmark (+ portfolio-design after T2) | routes, components, layout | changes tokens without the director |
| `motion-engineer` | sonnet | scroll-journey, emil-design-eng, vercel-react-view-transitions | Education journey, boot sequence, DAG motion | animates layout properties; ships motion without a reduced-motion path |
| `content-curator` | sonnet | grounded-kb | `kb/`, `content/`, `kb/PROVENANCE.md`, `scripts/check-kb.mjs`, `scripts/build-kb.mjs` | invents or rounds a number; uses a name from `lib/chat/banned.js` |
| `ai-engineer` | sonnet | grounded-chat, claude-api, verification-gate | `/api/chat`, guards, claim check, chat UI wiring | logs or prints the key |
| `eval-engineer` | sonnet | chat-evals, claude-api, verification-gate | `evals/`, graders, eval runs | runs a live eval without the lead's go-ahead |
| `ui-inspector` | sonnet | hallmark (gates), web-design-guidelines, verification-gate | adversarial UI review: sloplint, 8 widths, a11y, FPS, console | edits files (read and run only) |
| `ai-reviewer` | opus | grounded-chat, chat-evals, verification-gate | adversarial review of prompt, guards, KB provenance and eval evidence | edits files |
| `scribe` | haiku | session-logging | ledger entries, `tests/CATALOG.md` rows, results index | decides anything |

## Project skills (`.claude/skills/`)

| Skill | Source |
|---|---|
| `apiv-method`, `verification-gate` | copied from weatherwise; frontend proof rows added via `adapt-copy` |
| `hallmark` | installed from nutlope/hallmark (MIT) into the project, plus its edit-time Floor hook |
| `portfolio-design` | **new**: written after checkpoint 1. Tokens, type scale, spacing, the floor for this site, our component rules |
| `shadcn-usage` | **new**: which primitives to use, how to restyle them, what never ships default |
| `scroll-journey` | **new**: from `ledger/lessons.md` (frame-indexed `render(progress)`, no infinite tweens in scrub, null-target guard, verify by real scroll) |
| `grounded-kb` | **new**: KB file format, provenance rule, `EXPERIENCE-SCOPE` rules, banned names |
| `grounded-chat` | **new**: system-prompt contract, bridge-answer policy, claim check, refusal and fallback rules (from the weatherwise number check and experience-copilot) |
| `chat-evals` | **new**: case format, graders, judge rubric, how to record a run |

`.gitignore` currently ignores `.claude/`. It changes to track `.claude/agents/` and the
project-made skills above; the vendored skills stay ignored.

## Tickets (dependency order)

| # | Ticket | Builder | Reviewer | Depends | Done when |
|---|---|---|---|---|---|
| T0 | Commit 2026-07-06 work, branch `feature/redesign-2026`, install hallmark, create agents and skills, `.gitignore` update, copy key to `.env.local` | lead | ai-reviewer (key handling only) | - | branch exists; `/agents` lists 9; key length check passes, value never shown |
| T1 | Content: `kb/`, `content/`, `kb/PROVENANCE.md`, `scripts/check-kb.mjs`, `scripts/build-kb.mjs` | content-curator | ai-reviewer | T0 | every fact has a source path; `check-kb` seen RED on a planted banned name, then GREEN; `build-kb` prints the KB hash |
| T2 | Direction: Hallmark pre-flight, 3 dealt themes -> **checkpoint 1 (you pick)** -> `DESIGN.md` + tokens + `portfolio-design` skill | design-director | ui-inspector | T0 | you picked; tokens in `:root`; skill written |
| T3 | Hero, built alone -> **checkpoint 2 (you review)** | frontend-builder | ui-inspector | T2 | A3 + hero review cold PASS; old `Hero.js` removed and its rules dropped from `app/legacy-hero.css`; inherits the T2 review's old-markup findings (`results/T2/review.md`) |
| T4 | Chat backend: route, guards, claim check, offline tests RED -> GREEN | ai-engineer | ai-reviewer | T0, T1 | A6, A8 |
| T4c | Claim check: denial exemption per mention only (results/T4b/review.md cycle T4b-3 fixes 1-5) | ai-engineer | ai-reviewer | T4b | the 16 reviewer strings fail, honest denials pass, a mutation restoring the name-level exemption goes red, reviewer PASS |
| T4d | Claim check: employer + KB words extend a name only with KB experience/program words (results/T4c/review.md cycle 3) | ai-engineer | ai-reviewer | T4c | "Cognizant Amazon team" and "Indiana University Meta team" fail; HuBMAP / Core Digital Media phrasings pass; a mutation restoring the broad rule goes red |
| T4e | Claim check: honest tool denials exempt in their span only (lists, qualifiers, his own titles) | ai-engineer | ai-reviewer | T4d | honest denials pass; denial-then-claim smuggles fail; 3 cycles used, final FAIL narrow -> T4f |
| T4f | Claim check: exception clauses ("only at Rocket", "other than") void a denial span | ai-engineer | ai-reviewer | T4e | the 10 reviewer strings fail; all honest sets pass; mutations red |
| T5 | Evals: cases, graders, offline run; live run **after your go-ahead** | eval-engineer | ai-reviewer | T4 | A7 with a recorded result file |
| T6 | Chat UI in the hero + panel (shadcn Sheet/Command), streaming-feel typing state, suggested questions | frontend-builder | ui-inspector | T3, T4 | keyboard-only use works (role=dialog, Escape closes, focus moved in and returned); amber only for the person, never the send control or the AI; errors shown, not swallowed; old `ChatWidget.js` removed; `app/legacy-hero.css` and its import in `app/layout.js` deleted; shader-lab and three dropped from package.json |
| T7 | Selected work + `/work/[slug]` case studies with repo diagrams and evidence tables | frontend-builder | ui-inspector | T1, T3 | A9 for every page |
| T8 | Experience section (4 roles) | frontend-builder | ui-inspector | T1, T3 | renders at 375-1920 |
| T9 | Education journey ported to Next + smoothed | motion-engineer | ui-inspector | T3 | A5 both directions; reduced-motion static scene |
| T10 | `/lineage`: boot sequence + DAG (nodes from the KB), node -> case study | motion-engineer + frontend-builder | ui-inspector | T7, T8 | keyboard-navigable graph; reduced motion skips boot |
| T11 | Whole-site sweep: sloplint at 8 widths, a11y, perf, light/dark, `npm run build` | ui-inspector | design-director (finish review) | all | A1-A4, A10 |
| T12 | Results page + handoff | scribe | lead | T11 | `results/index.html` rendered and looked at |

T1, T2 and T4 can run in parallel after T0. T7, T8 and T9 can run in parallel after T3.
