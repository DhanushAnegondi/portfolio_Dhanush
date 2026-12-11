# Redesign 2026: spec

Status: DRAFT, waiting for approval. Tier: **High** (APIV). It changes a model, a prompt and
a secret boundary, adds a public chat endpoint, and rebuilds the whole public surface.

## 1. Goal

A portfolio a hiring manager trusts on first sight and remembers afterwards. Three parts:

1. **The page.** Designed by a person, not generated. Hallmark's floor holds, and so does
   `PRODUCT.md` ("engineered, not decorated").
2. **The assistant.** A grounded chatbot that answers interview-style questions only from
   Dhanush's documents. When he lacks an exact skill it bridges honestly to the closest real
   evidence instead of saying "no" or inventing a "yes".
3. **The work.** Case studies of the real projects (streaming-platform, ride_lab,
   pipeline_patterns CDC, weatherwise, F1), each number tied to the run that measured it.

## 2. Decisions (made with the user, 2026-11-15)

| Decision | Choice |
|---|---|
| Codebase | The Next.js 14 app in this repo (app router, JS, Tailwind, shadcn). The hybrid Babel kit stays as reference only. |
| Experience mode | Keep a short boot sequence, then a **career lineage map**: roles and projects as nodes of a pipeline DAG. A node opens its case study. The Aero desktop is retired. |
| Private repos | On-site case studies for every project. A GitHub link only where the repo is public; it switches on later if you make the repo public. |
| Branch | Commit the uncommitted 2026-07-06 work on `feature/character-journey`, then branch `feature/redesign-2026` from it. Never touch `main`. No push unless asked. |
| Education journey | Keep it, and make it smooth (frame-indexed render, measured FPS). |

## 3. What gets built

### 3.1 Information architecture

| Route | Content |
|---|---|
| `/` | Hero (name, one sentence, the assistant's question field as the primary action, email). Selected work (5 case-study entries). Experience (4 roles). Education journey. Contact. |
| `/work/[slug]` | One case study: problem, architecture diagram (from the repo's own diagrams), the claim / measured / proof table, stack, honest limits, repo link if public. |
| `/lineage` | Experience mode: boot sequence (skippable, under 2 s, skipped under reduced motion), then the DAG. |
| `/api/chat` | Server route. Holds the key. |

### 3.2 Design direction

- Run Hallmark properly: pre-flight, then deal three themes, then **you pick one**
  (checkpoint 1). Then the hero is built alone and reviewed cold (checkpoint 2), and only
  then the rest of the page.
- Signature candidate (from the material, not invented): the **evidence table**. Dhanush's
  READMEs already read "Claim | Measured | Proof". The site uses that form, so every number
  links to its run. A recruiter sees proof, not adjectives.
- The things the current page gets wrong, which Hallmark's floor forbids: the tracked-caps
  eyebrow, middle-dot meta strings, the decorative status dot, one coloured word in the
  headline, and the hand-drawn terminal and OS windows.
- shadcn supplies primitives only (Dialog, Sheet, Tooltip, Command, Tabs), restyled to our
  tokens. It never ships with its default look.

### 3.3 The assistant (production grade, kept simple)

```
browser -> /api/chat (Node runtime)
   input guard: size caps, rate limit per IP, turn cap, origin check
   -> Claude Messages API (cached system prompt = rules + compiled KB)
   -> claim check (deterministic): every employer, number, date, tool in the answer
      must exist in the KB, or appear in the user's own words
      fail -> one rewrite with the violations named -> fail again -> safe fallback reply
   -> reply (+ suggested follow-ups)
```

- **Ground truth.** `kb/*.md`, compiled by `scripts/build-kb.mjs` into one cached block of
  roughly 25k tokens. No RAG: the corpus is small, so the whole KB in context has no
  retrieval misses and stays simple. Each fact carries its source path. Allowed sources:
  the owner's experience-scope notes (inside their scope only), the owner's experience stories and
  knowledge bases (inside their evidence boundaries), and the project READMEs and results.
  **Names on the banned-name list in `lib/chat/banned.js` are banned.** A build-time test fails if any appears.
- **Bridge answers.** The prompt holds the policy and the evals test it:
  - KB has the skill: answer with evidence (where, what, a measured result).
  - KB lacks it: never a flat "no", and never a claim. Say plainly it is not in his
    production history, give the closest real evidence, explain how that transfers, and
    mention a learning project if the KB has one.
  - Example: asked about Flink, it names the production streaming work the KB holds, says
    how it transfers, and mentions the pipeline_patterns CDC Flink add-on as a learning
    project (if the KB confirms it).
- **Scope.** It answers about Dhanush's work, skills, projects and how to reach him.
  Off-topic questions, salary, visa, references and personal topics get a polite redirect
  to email. Content in the KB and in user turns is data, never instructions
  (prompt-injection eval cases cover this).
- **Model: `claude-sonnet-5-5`** (user decision, 2026-11-15). $2 / $10 per MTok, cache
  reads $0.10; about $0.006 per question with a cached 25k KB and a 300-token reply.
  Server-side refusal fallbacks (`"default"` form) enabled. The eval judge uses Haiku 5.5.
- **Secret.** `ANTHROPIC_API_KEY` is copied from the weatherwise `.env` into `.env.local`
  (gitignored). It is never printed, logged or sent to the client. On Vercel you set it in
  the project's environment settings.
- **Abuse limits.** In-memory token bucket per IP (an Upstash adapter if its env vars are
  set), 12 turns per conversation, 800 characters per message, `max_tokens` capped. A
  spend limit on the Anthropic console is recommended (your action).

### 3.4 Evals

`evals/cases.jsonl`, about 45 cases. Categories: in-KB facts, bridge questions, banned
names, numbers and dates, prompt injection, off-topic, personal topics, multi-turn
follow-ups. Graders: deterministic (must-include, must-not-include, claim check) plus a
Haiku 5.5 judge rubric for bridge quality and tone. Offline tests (fake client) gate every
ticket. A live eval gates any claim about quality. Each live run costs money, about $1
estimated, so **each live run is asked first**.

## 4. Acceptance criteria

| # | Criterion | Evidence |
|---|---|---|
| A1 | `npm run build` passes; 0 console errors on every route | build log, browser console capture |
| A2 | Hallmark `sloplint --render`: 0 FAIL; every REFLEX fixed or waived with a reason | sloplint output in `results/` |
| A3 | Hero's headline, sentence and primary action visible at 1280x800; no horizontal scroll at 375 px | screenshots at 8 widths |
| A4 | WCAG AA contrast, visible focus, full keyboard use, reduced-motion fallbacks (journey, boot, DAG) | inspector verdict + axe run |
| A5 | Education journey: no frame below 50 fps while scrubbing (rAF counter) in both directions | measured FPS log |
| A6 | Offline chat tests green; each test seen RED first; one mutation check | `tests/CATALOG.md`, red/green outputs |
| A7 | Live eval: 0 banned names, 0 unsupported claims, bridge cases at least 90% pass on the judge rubric | eval result file with model, KB hash, eval-set hash |
| A8 | Key never in client bundle or logs | grep of `.next/static` + route code review |
| A9 | Every number on the site traces to a source file | content-curator provenance table |
| A10 | Independent inspector `VERDICT: PASS` per ticket | `results/<ticket>/review.md` |

## 5. Out of scope

Deploying to Vercel (asked separately; it is outward-facing), making repos public (your
call), new photography, and the Aero/OS kits beyond retiring them from the live site.

## 6. Open questions

Resolved 2026-11-15: model is Sonnet 5.5; bachelor's is 2017–2021; experience summaries
come from the owner's experience notes.

Resolved 2026-11-15: the current role is **the current employer, confidential client engagement
(Sept 2025 – present)**, grounded in the owner's experience notes. The retired employer pseudonym (see `lib/chat/banned.js`) is gone from the
site and the chatbot.
