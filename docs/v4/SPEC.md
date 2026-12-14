# v4: grounded RAG chat, foundation KB, chat UI, Stack tiles, highlights

Owner request 2026-12-14. Branch `feat/chat-v4` (stacked on `fix/contact-email`, PR #3). Lead: Opus. Builders: Sonnet.
Gates: Sonnet ai-reviewer / ui-inspector, then GPT-6.2 Sol (chat, KB honesty) and Gemini 4 Neon (UI) as independent strict reviewers.

## Why
- Asked "what is his experience with AI in production", the live chatbot said none. Wrong: the owner's foundation KB
  records an LLM-assisted incident-triage tool (current role) and a Strands-based RAG Slack assistant (Rocket).
  The site's `kb/` was built from older sources and never got them.
- Chat UI: raw `**` markdown on screen, no padding, user turn not shaded, no sense of work while waiting, 3 questions.
- Stack tooltips name companies (owner: never). GCP work (BigQuery, Cloud Storage, Google Analytics, Search Console)
  has no tile. Experience highlights read flat.

## Source of truth
- `F:/Personal/Projects/Blueprint_2026/Experience_KB_foundation/` (read `RULES.md`, then `MAP.md`). Stays local; never
  copied into the repo, never pushed. Only curated, scrubbed facts land in `kb/` and `content/`.
- Precedence: foundation > old `kb/`. Where they disagree (example: Rocket start date, foundation `profile/timeline.md`
  says Nov 2024, site says Sep 2024), the foundation wins; log each change in the worker's report.
- AI evidence: `resume-rules/AI/context.md` table "Dhanush's AI evidence". Items marked base resume are "base only"
  (`resume-rules/common/known-conflicts.md` part B): use the exact base-resume wording and numbers, never extend them
  with tools, scope or metrics. Source lines: `resume-rules/base/resume-databricks.tex` 143, 155.
- Confidential: the current employer and client (encoded in `lib/chat/banned.js` CONFIDENTIAL_NAMES; foundation folder
  `companies/01-...`) are never written in any tracked file. Write "confidential client" / "current role". Same for any
  other banned name. Facts from that folder are fine once the names are gone.
- Experience canon stays 4 roles (`companies/01..04`). `05-other-roles` and `private/` are never used.
- RULES.md 2, 4: a fact stays with its role; numbers keep their scope words; no rounding, adding or strengthening.
- Never use `If asked` lines (RULES.md 10) as facts.

## KB layout (tracked, public)
- `kb/profile.md`, `kb/experience/*.md`, `kb/projects/*.md`, `kb/skills.md`: the core. Compiled into the cached
  system prompt. Budget: core at most 70,000 chars after build.
- `kb/stories/<role>/<slug>.md`: the retrieval corpus. One file per story or project card. Frontmatter:
  ```
  ---
  slug: <role>-<short-topic>          # unique, kebab-case
  kind: story                         # or: project
  role: current-role | rocket-cdm | indiana-university-hubmap | cognizant-etrade | projects
  title: <public title, no banned names>
  tags: [lowercase, terms, a visitor might type]
  sources:
    - <absolute foundation path>      # stripped by build-kb, kept for provenance
  ---
  # <title>
  ## Summary         2 to 4 sentences: problem, what he did, result
  ## How it worked   design, tools, decisions
  ## Result          numbers exactly as written, with scope words
  ## Details         short "question -> answer" lines from the story's Follow-up table only
  ```
  Each `## ` section is one retrieval chunk (title + tags are prefixed to every chunk). File 1.5 to 5 KB.
  Corpus budget: at most 300,000 chars.
- `kb/PROVENANCE.md` and `kb/NOTES.md` stay local-only (gitignored).

## Retrieval (lib/chat/retrieve.js), deterministic, no external service
- `scripts/build-kb.mjs` emits `KB_TEXT` (core + corpus, used by the claim check and integrity hash), `KB_CORE`
  (prompt), `KB_CHUNKS` (`[{id, slug, role, title, tags, text}]`), `KB_HASH`, `PROJECT_NAMES`. Missing
  `kb/stories/` still builds (empty chunks).
- BM25 (k1 1.2, b 0.75) over chunk text, title and tags weighted x3 and x2; lowercase, punctuation split, a small
  stopword list, a light stemmer (plural, -ing, -ed), and a fixed synonym map (ai -> llm, rag, agent, assistant,
  genai; gcp -> bigquery, google cloud; streaming -> kafka, kinesis; quality -> dbt test, validation, gate; ...).
- The whole conversation's user turns feed the query, the latest weighted x2. Top 6 chunks, at most 2 per file,
  at most 14,000 chars, appended to the latest user turn inside `<retrieved_passages>` with their titles. Never
  into the cached system prompt (cache stays warm).
- The prompt gains: retrieved passages are part of the knowledge base; prefer them for specifics; production AI
  work exists and must be stated with its role (current role vs Rocket vs personal projects), never invented.
  Remove any prompt or KB line that says his AI work is personal only, and any rule that treats AWS or GCP as
  skills he lacks (he has both; the KB says which services).

## Streaming stages (NDJSON), real progress, not theatre
- Client sends `accept: application/x-ndjson`. Without it the route answers exactly as today (JSON) so evals and
  old tests keep working.
- Guard, quota, origin and rate-limit refusals answer before the stream starts, with today's status codes and JSON.
- Once accepted: `200`, `content-type: application/x-ndjson; charset=utf-8`, `cache-control: no-store`, one JSON object
  per line, flushed as each step really happens:
  ```
  {"type":"stage","stage":"read"}                                      after guards, before the profile gate
  {"type":"stage","stage":"search","passages":<total chunk count>}     retrieval starts
  {"type":"sources","items":[{"slug","title","role"}]}                 up to 4 distinct files actually retrieved
  {"type":"stage","stage":"write"}                                     model call starts
  {"type":"stage","stage":"verify"}                                    claim check and length check start
  {"type":"done","reply","suggestions","sig","remaining","sources"}  same fields as the JSON reply, plus sources
  {"type":"error","status":<n>,"error":"<fixed reply>"}               any failure after the stream began
  ```
  An out-of-scope question goes read -> done (fixed reply, no search). Titles in `sources` come from kb frontmatter
  only and pass the same banned-name scrub as replies.

## Limits and replies
- 5 questions per visitor (`MAX_TURNS` 5, quota 5, every "3 questions" string and test updated).
- The 5-line / 90-word cap stays. The model writes plain text: no `**`, no headings; a list is `- ` lines.

## Chat UI (components/home/Chat.js and friends)
- Panel padding 16 to 20 px; turns spaced; user turn right-aligned in a tinted bubble (token-based shade distinct
  from the panel in light and dark); assistant turn plain on the panel with a small mark.
- While waiting: a live step list driven by the stream: "Reading your question" -> "Searching N passages across his
  roles and projects" -> "Found: <source titles as chips>" -> "Writing the answer" -> "Checking every fact against
  the knowledge base". Active step has a subtle shimmer or pulsing dot; finished steps get a check. Reduced motion:
  no shimmer, same text. `aria-live="polite"` announces each step once.
- Reply renders `- ` lines as a real list and `**x**` as bold (no HTML injection; text nodes only). Sources chips stay
  under the answer ("From: ..."), not links.
- Counter "N of 5 questions left"; at 0 the quota message. Suggestion chips stay.

## Stack section
- Tooltips never show a company, employer or client name. Content: tool name and one short line of what he did with
  it, written without names.
- New GCP tile beside the AWS tile, same pattern: BigQuery, Cloud Storage, Google Analytics, Google Search Console,
  each with its icon and a kb/skills.md row (source: foundation `companies/02-cdm-rocket/stack.md`, RK-P-009). The
  standalone BigQuery tile moves into it.

## Experience highlights (content/experience.md)
- Three bullets per role, drawn from each foundation `bullets.md` "Top bullets" and project cards: outcome first,
  concrete system, number with its scope words, first person, past tense except the current role. Human, specific,
  no filler words (run the `unslop` skill). Production AI work appears in its role. No banned names.

## Done means
- `npm test` green, `npm run lint` 0, `npm run check:kb` 0, `GITHUB_DATA=fixture npm run build` 0, `npm run
  check:bundle`, `npm run check:secrets`.
- Offline evals updated and green, with new cases: production AI question names the triage tool and the Slack
  assistant with roles; GCP question; a story-depth question answered from a retrieved passage; 5-question quota.
- A small live smoke on the dev server (about 10 questions, owner request 2026-12-14), answers saved to
  `results/v4/live-smoke.md` (local).
- Reviews PASS: ai-reviewer + Sol on chat/KB, ui-inspector + Neon on UI.
