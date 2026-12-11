# CLAUDE.md

## What this is
- Personal portfolio for Dhanush Anegondi, AI Data Engineer. Next.js 16 + React 19 (app router, JavaScript, Turbopack), Tailwind 3.4, GSAP and Lenis for motion. v3 redesign plan: `docs/v3/PLAN.md`.
- Its differentiator is a grounded chat assistant (`/api/chat`, Claude) that answers only about his profile.
- Audience and tone: `PRODUCT.md`. Visual system: `DESIGN.md` (the v3 system; tokens in `app/(v3)/v3.css`, v3 code in `components/home/`, `lib/<area>/`, `app/(v3)/`, never importing Console tokens or legacy UI (deleted in V24b), D46/D54). Build history: `docs/NOTES.md`. Spec of the 2026 redesign: `docs/redesign/`.

## Commands
- `npm ci` then `npm run dev` (http://localhost:3000/, the site at `/`; `/probe` is the dev-only probe, 404 in production). Node 22 (see `.nvmrc`).
- `npm test`: all offline suites (`tests/**/*.test.mjs`). No API calls, key not needed. Browser suites (`tests/ui`, `tests/ui/interact`, `tests/logos/*.live.mjs`) run against the dev server.
- `npm run eval:offline`: eval self-check with scripted answers. `npm run eval:live` spends real money; only on the owner's go-ahead.
- `npm run check:kb`: KB structure and banned-name check. `node scripts/build-kb.mjs` rebuilds `lib/kb.generated.js` after any edit in `kb/`.
- `npm run build`: must exit 0 before a PR.
- `npm run lint` (0 errors), `npm run check:bundle` (first-load JS caps in `scripts/budget.json`), `npm run check:secrets` (after a build): CI runs all three.
- `node scripts/make-covers.mjs`: builds the project card covers (sharp) into `public/work/<slug>/cover.webp` and `cover-dark.webp`.

## Layout
- `app/(v3)/`: home page (`/`), layout, `v3.css` (tokens; `@config` names `tailwind.config.js`), dev-only `probe/` (`/probe`). `app/api/chat/`: `/api/chat` route. `app/robots.js`, `app/sitemap.js`: SEO, policy in `lib/seo/policy.js`.
- `components/home/`: v3 sections, dock, chat, palette, `ui/` primitives. `scripts/`: KB build and check, bundle and UI tooling, covers. `tests/`: offline suites.
- `kb/`: ground truth. `content/`: site copy. `lib/chat/`: guards, rate limit, profile gate, prompt, claim check, 5-line cap.
- `evals/`: chatbot eval set and graders. `tests/CATALOG.md`: every test and the defect it catches.
- `results/` is a local, gitignored capture folder (mutation and eval runs write there); older captures are in the owner's local backup bundle, not on GitHub.

## Content honesty
- `kb/` is the ground truth for the site and the chatbot. Every fact on the site traces to it.
- Never invent a metric, employer, tool, date or credential. A number not in `kb/` is absent, not estimated.
- Experience canon is 4 roles. The current role (Senior Data Engineer, since Sept 2025) is with a confidential client: the employer and client are never named on the site, in the chatbot, or in any tracked file (owner, 2026-12-10). Their names are encoded in `lib/chat/banned.js` (`CONFIDENTIAL_NAMES`); the real names live only in the gitignored `kb/NOTES.md`.
- The site shows the M.S. only (owner, 2026-12-10).
- Names on the banned-name list in `lib/chat/banned.js` must never appear in plain text anywhere (site, kb, prompts, tests, docs). The list is stored encoded there; fixtures use `{{BANNED_n}}` placeholders.
- Never copy `kb/NOTES.md` or `kb/PROVENANCE.md` content into public files; both are local-only.
- Chat changes: run the claim check against the real built KB, not only fixtures. Exemptions cover exactly the span their pattern matched.

## Which agent or skill
Agents in `.claude/agents/`; roster and models in `docs/v3/PLAN.md` section 5. Sonnet builds, Opus specs and gates, Haiku records.
- `content-curator` + `grounded-kb`: any fact in `kb/` or `content/`.
- `ai-engineer` + `grounded-chat`: `/api/chat`, prompt, guards, claim check. `ai-reviewer`: adversarial review of that work. `eval-engineer` + `chat-evals`: eval cases, graders, recorded runs.
- `design-director` (Opus, spec only) + `hallmark`, `antialgorithm`: direction and `DESIGN.md`. `frontend-builder` + `portfolio-design`: sections and components. `motion-engineer` + `scroll-journey`: Lenis, GSAP, dither character.
- `toolsmith`: scripts and checkers, each with RED and mutation proof. `ui-inspector`: adversarial UI review with `agent-browser` + `verify-ui`.
- `griller` / `answerer` (read-only): D39 grill rounds, protocol in `docs/v3/grill-protocol.md`. `gate-reviewer` (Opus, read-only): G1-G4. `scribe`: mechanical records.
- Workers edit only their ticket's files, never stage, commit, install or start servers (the lead runs the dev server on port 3100). `verification-gate`, `apiv-method`: run before claiming done.
- Other skills are optional helpers; the set is pinned by `skills-lock.json` and checked by `tests/tooling/skills.test.mjs`. Read `portfolio-design` before touching `app/` or `components/` CSS.

## Branches and CI
- `main` is the only working branch. Work on a short-lived branch and open a PR into `main`. Delete the branch after merge.
- `rollback/site-8e131c8` is a read-only rollback point: the cleaned-up repo with the site exactly as of commit 8e131c8 (before the 2026-12-08 UI fixes). Never commit to it.
- CI must pass before merge. Do not skip hooks or force-push `main`.

## Secrets
- `ANTHROPIC_API_KEY`, `ALLOWED_ORIGINS`, `UPSTASH_REDIS_REST_*` live only in `.env.local` (gitignored) or Vercel env. Server-side only.
- Never prefix them with `NEXT_PUBLIC_`. Never print, log or commit a key. The key must be absent from `.next/static`.

## Commits
- Author is Dhanush. No Claude co-author trailer, no "generated with" line.
- Commit only when asked. Stage explicit paths, never `git add -A` while agents run.

## Testing rules
- Tests first: see the test fail (RED), then pass (GREEN). One mutation check per suite.
- False-positive evidence for a checker comes from strings its builder did not write.
- Windows: verify mutation runs restored the source (`git diff --stat`). Never remove a worktree that holds a junction.
