# Build notes

What has been made so far on this site, why, and what to remember. For the owner and for future agents.
Companion files: `README.md` (run it), `DESIGN.md` (visual system), `PRODUCT.md` (audience), `docs/redesign/` (spec and tickets of the 2026 redesign), `CLAUDE.md` (working rules).

## Current site

Live site (v3, since the W15 swap, 2026-12-10): one page at `/`, one API route at `/api/chat`. Next.js 16 app router, React 19, JavaScript, Tailwind 3.4 (v3 config `tailwind.config.js`, loaded by `app/(v3)/v3.css` through `@config`), GSAP and Lenis for motion. Code: `app/(v3)/` (page, layout), `components/home/` (sections, dock, chat, palette, `ui/` primitives), `lib/<area>/`.
- `/probe`: dev-only state probe, `notFound` in production (D72). `/v3` no longer exists.
- Robots and sitemap: `app/robots.js` and `app/sitemap.js`, policy in `lib/seo/policy.js` (D73).
- Project card covers: `node scripts/make-covers.mjs` (sharp) writes `public/work/<slug>/cover.webp` and `cover-dark.webp`; cards load these, not the full diagrams.
- First-load JS for `/` is capped at 229,064 B (D31); measured 205,095 B at the W19 wave end.
- Legacy site removed: `app/(site)` in W15 (64ee0b4); `components/site`, `components/ui`, the top-level React Bits files, `lib/content.js`, `components.json` in W16 (1bbc2d0); `lib/utils.js` in W17 (ace0eb8). The text below describes the pre-v3 site, kept for history.

Pre-v3 sections, in order (`components/site/`, deleted):
- Nav: pill navigation with a dark/light toggle (`data-theme` on the root element, tokens in `app/globals.css`). Collapses on narrow screens.
- Hero: the name set in a split-flap style, a gradient ASCII backdrop, and an interactive terminal. Commands include `help`, `whoami`, `ls`, `about`, `experience`, `projects`, `skills`, `contact`, `open <project>`, `ask <question>`, `clear`.
- Experience: four roles as a scroll stack with company logo watermarks. Current role is the current employer on a confidential client engagement (claims domain; PySpark, Delta, Airflow, dbt), from Sept 2025.
- Projects: cards with a README sheet that opens over the page. Project copy lives in `content/work/`.
- Skills, Education, Contact.
- Chat launcher at the page edge. It opens a non-modal dialog (Escape closes, focus handled) so the page stays usable behind it.

Chat assistant (`lib/chat/`, `app/api/chat/route.js`):
- Ground truth is `kb/`, compiled by `scripts/build-kb.mjs` into `lib/kb.generated.js` and sent as a cached system prompt block.
- Pipeline per request: payload and size guards, origin check, rate limit, profile gate (a small Haiku call decides whether the question is about his profile), answer from Sonnet, deterministic claim check, at most one rewrite that names the violations, then a safe fallback.
- The claim check rejects employers, tools, programs and figures the KB does not hold. It accepts honest denials ("he has not used X") only inside the span a pattern matched.
- Answers are capped at 5 short lines (90 words), enforced in code.
- For a skill he lacks, a bridge answer says so plainly, names his closest real evidence and what transfers.
- Abuse limit: 5 requests per IP per 60 seconds, then a 5-minute block. In-memory per instance by default; `lib/chat/rateLimit.upstash.js` is the shared limiter for serverless, enabled by the Upstash variables.
- Key handling: `ANTHROPIC_API_KEY` is read only in server code and is absent from the client bundle.

Quality gates:
- `npm test`: offline suites for chat, evals and KB, with a fake Anthropic client. `tests/CATALOG.md` lists each test and the defect it catches.
- Mutation checks per suite: a seeded defect must make a test fail.
- Eval set of 78 cases (`evals/`): deterministic graders plus a Haiku judge for bridge answers. Offline run uses scripted answers; the live run is paid and manual.
- CI runs install, tests, offline eval, KB check and build on every PR.

## Timeline

Early history (June 2026), archived, see the last section:
- 2026-06-06: first commit, a Next.js portfolio with an AI assistant, a WebGPU shader hero and a "sketching" section. The shader measured about 8 fps on an integrated GPU; motion was slowed so the low frame rate read as drift. The sketching section was removed.
- 2026-06-07: design-system variants and a desktop-style UI kit were explored; a scroll-driven pixel Education journey went through three rounds.
- 2026-07-06: real experience, projects and education replaced placeholders in the classic kit. The 4-role canon was fixed.

Redesign 2026 (branch `feature/redesign-2026`, merged into `main` in the December cleanup):
- 2026-11-15, T0: harness. Spec, tickets, 9 role agents and 9 tracked project skills, Hallmark installed as the design gate. Owner decisions: Next.js app, Sonnet for chat answers, current-role naming (below).
- 2026-11-15, T1: grounded KB, site content, provenance rules, `check-kb` and `build-kb`.
- 2026-11-15, T2: three themes dealt by Hallmark; owner picked "Console" (blue family, amber for the person, blue for the instrument). Tokens, fonts, `DESIGN.md`.
- 2026-11-16, T1b: the confidential client stories and evidence markers.
- 2026-11-16, T3 to T3g: hero, then the full page. Terminal and chat launcher (T3c), gradient ASCII and pill nav (T3d), Experience as a scroll stack (T3e), review fixes for contrast and mobile (T3f), rail end and phone launcher placement (T3g). T6a made the chat panel an accessible dialog.
- 2026-11-16, T4 to T4k: chat backend and claim check hardened over many review cycles (denial handling, name extension, role and team patterns, honest tool denials, 5-line cap, profile-only gate), then the shared Upstash limiter.
- 2026-11-16, T5 to T5e: eval set, graders and four live runs: 63, 66, 71, then 77 of 78 (from local run records, not in the repo; acceptance met). The one failure was a grader false negative.
- 2026-11-16: unused folders and result bulk removed, README rewritten.
- 2026-12-08: lean cleanup. Repository slimmed, CI added, project `CLAUDE.md` and these notes written, history consolidated on `main` (two commits on top of the initial one: cleanup, then UI fixes), old branches deleted, rollback point kept at `rollback/site-8e131c8` (the cleanup commit, before the UI fixes).
- 2026-12-10, W15 (64ee0b4, V24a): v3 page replaces the legacy home at `/`; `app/(site)` deleted; the probe kept at `/probe` (D72); every suite retargeted from `/v3`; 46 files in the blast radius.
- 2026-12-10, W16 (1bbc2d0, V24b): 34 tracked legacy files deleted (`components/site`, `components/ui`, six top-level React Bits components with their CSS, `lib/content.js`, `components.json`); `tailwind.v3.config.js` renamed `tailwind.config.js`.
- 2026-12-10, W17 (ace0eb8, V24c): seven unused direct dependencies removed (`three`, both Fontsource faces, Radix separator and slot plus two transitive Radix packages, `tailwindcss-animate`, `@gsap/react`); `lib/utils.js` deleted; `/` cap 229,064 B (D31).
- 2026-12-10, W18 (V25, no commit): audit of the live build, `results/V25/findings.md`: 0 blocker, 5 major, 12 minor.
- 2026-12-10, W19 (745aad6, 4156f68; V27-A to V27-G): tooltip edge fit, palette tile contrast, theme-toggle INP, card covers (`scripts/make-covers.mjs`), SEO with robots and sitemap (D73), chat focus and failed-send draft restore. Wave end: `/` 205,095 B, `npm test` 1691/1691.

## Key decisions and why

- KB as the single source of truth: the site and the chatbot read the same facts, so they cannot drift and a visitor cannot be told something the site does not say.
- Deterministic claim check on top of a prompt: a prompt rule is a request, a code check is a guarantee. The model gets one rewrite, then a fixed fallback.
- Profile-only gate: off-topic questions get a fixed reply, which keeps cost and abuse surface small.
- Length cap in code: "short answers" asked in a prompt drifted; the cap is enforced after generation.
- Console theme with two accents: one calm system, blue for the instrument and amber for the person, no gradient text, no eyebrow labels, no invented stat blocks. These bans come from `PRODUCT.md` anti-references.
- Build beside the old page, replace when ready: the hero shipped first and briefly left the live page thin; later work added sections before removing old ones.
- Current-role naming: the owner chose "the current employer, confidential client engagement" and retired the earlier company name everywhere.
- Offline tests by default, live evals by explicit go-ahead: CI never needs a key and never spends money.
- Rate limiter seam: in-memory is enough locally; a network-backed limiter has the same async shape so serverless can swap it in.
- Probe kept at `/probe` at the swap, not deleted: it is dev-only (`notFound` in production), and the state suites that need it keep running after retargeting from `/v3` (D72).
- SEO policy: `metadataBase` from `VERCEL_PROJECT_PRODUCTION_URL` (fallback localhost); robots allows indexing and lists the sitemap only on Vercel production, and disallows all elsewhere (D73).

## Lessons that still apply

- "Present in the knowledge base" is not evidence of a relationship. A name appearing in the KB (an ad platform, a client) does not mean he worked there. Checks need context, not presence.
- When one rule gets a context fix, grep for sibling rules that share the same presence check.
- Test every guard against the real built data, not only fixtures.
- An exemption must cover exactly the span its pattern matched. Wider exemptions let "denial, then claim" sentences through.
- Evidence of false positives must come from strings the builder did not write. A builder's own honest-answer suite that passes first time proves little.
- Never replace a working page with a partial one. Any new signature format is shown as a mock and approved before it enters the page.
- Mutation runners can leave a mutated source behind (file locks on Windows). Verify restoration by diff or hash after every run.
- Do not commit with a broad `git add` while parallel agents are staging. Commit explicit paths.
- Never remove a git worktree that holds a junction or symlink to `node_modules`; the target can be deleted.
- Scroll-scrubbed animation: drive layers from scroll progress with a pure render function, keep infinite tweens out of scrubbed timelines, and null-check every animation target. Autoplaying sprites read as glitches.
- Measure animation and shader performance in the real preview; do not judge by eye.
- Keep heavy raw asset packs out of git; commit only the subset the site serves.
- Agent definitions written mid-session may need a few minutes to register. Create the roster before relying on it.

## Known limits and open items

- Without the Upstash env vars, rate limiting and the question quota are in-memory per instance locally; in production `/api/chat` fails closed with 503 (D66).
- The Education scroll journey and the career lineage map (T9, T10 in `docs/redesign/TICKETS.md`) were designed but are not in the current site. Education renders inside the Experience timeline (D10).
- Per-project case-study routes (T7) were not built; projects open as README sheets.
- The claim check is pattern based. Meaning-level gaps (a learning tool described as production use, blending two roles) are caught mainly by the eval set, not by code.
- Live eval results are a point-in-time record (77 of 78 on 2026-11-16, from local run records, not in the repo) and are not rerun in CI.
- Bachelor's and Master's dates and the KB figures depend on the owner keeping `kb/` current; the check scripts verify structure and banned names, not truth.
- Owner, open: replace `ANTHROPIC_API_KEY` (the value is never recorded in the repo or here).
- Owner, open: set `UPSTASH_REDIS_REST_*` on Vercel. Until then production chat fails closed (503, quota store, D66).
- Owner, optional: `GITHUB_TOKEN` for GitHub data (D45).
- Owner, open: real tracks in `content/rotation.json`. Local runs show placeholder rows; Vercel production hides them (D19).
- Owner, open: confirm `VERCEL_PROJECT_PRODUCTION_URL` is exposed on Vercel. The D73 SEO policy depends on it.

## Earlier explorations (archived)

These branches were deleted from GitHub in the cleanup. Their full history is kept in the owner's local backup bundle, not on GitHub.
- `hybrid` (3 commits, June 2026): the first portfolio plus a "Dhanush" design-system variant and a desktop-style UI kit with a small Snake game. A visual experiment, not shipped.
- `design-experiments` (2 commits): the design system, the desktop UI kit and pixel-journey assets in one commit.
- `feature/character-journey` (6 commits): a scroll-driven pixel Education journey. A character walks past the Bachelor's card, flies to the Master's, and graduates, driven by a frame sequence indexed by scroll progress. Three rounds of rework (compact stage, swoosh transition, one-character click reaction, vertical progress bar). Dropped in the redesign for scope; the lessons above come from it.
