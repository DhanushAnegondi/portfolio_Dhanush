# Grill protocol (D39)

How an open choice that a worker hits mid-ticket is settled without the owner. Decision row: D39 in
`docs/v3/decisions.tsv`. Process context: `docs/v3/PLAN.md` section 6 ("Open choice mid-ticket").

## When it runs
- A worker meets a choice its ticket, `docs/v3/PLAN.md` and `docs/v3/decisions.tsv` do not settle.
- The worker stops that branch only, writes the choice to its worker log (ticket, the files involved, the
  options it saw, what depends on it) and keeps working on any branch that does not depend on it.
- First check the TSV: if a row already settles the choice, cite the row and resume. No grill.
- Not for choices a gate reviewer or the owner already made, and not for content facts: a fact missing from
  `kb/` stays absent (it is never decided by a grill).

## Roles
- Lead: spawns both agents, relays messages, appends every TSV row, updates `ledger/STATE.md`, resumes the
  worker with a fresh short brief. The only role that writes.
- Griller: Sonnet, read-only tools (Read, Grep, Glob). Style of the `grill-me` skill: one question per turn,
  always with its own recommended answer, walking the decision tree one dependency at a time; if the code or
  docs answer a question, it reads them instead of asking.
- Answerer: Sonnet, read-only tools, separate context from the griller. Style of `grill-with-docs` plus
  `show-me-your-work`: every answer cites a file and line, a section, or a decision row. No citation, no
  answer.
- Both are spawned with `model: sonnet` set explicitly. Neither edits files, runs builds or tests, or stages.

## Loop
1. Lead picks the next free id (`D<n>`, one above the highest id in the TSV) for the first round.
2. Lead sends the griller prompt. Griller returns one question with a recommendation.
3. Lead sends that question to the answerer. Answerer returns ANSWER, UNSOURCED or NEEDS-HUMAN.
4. Lead appends one TSV row for the round at once (never batched), then sends the answer back to the griller
   for the next question.
5. Stop when the griller returns `NO OPEN BRANCHES`, or after 6 rounds. Max 6 rounds per open choice.
6. At the 6-round limit, each branch still open takes the griller's recommendation as a lead default
   (`decided` = `default`), unless it qualifies for the NEEDS-HUMAN route below.
7. Lead resumes the worker with a fresh brief that names the new rows. The ticket's reviewer opens two cited
   sources from the new rows and checks they say what the row claims.

Each round is one question and one answer. A round is never split across two rows; a row never holds two
questions.

## Griller prompt
Copy, fill every `<...>` placeholder, send as the griller's first message.

```text
You are the griller for an open choice in ticket <TICKET> of docs/v3/PLAN.md. Read-only: use Read, Grep and
Glob only; never edit, run builds or tests, or stage.

Open choice, as the worker wrote it:
<OPEN_CHOICE>

Context to read first (sections, not whole folders):
- docs/v3/PLAN.md section 7, ticket <TICKET>; section 6 Process
- docs/v3/decisions.tsv rows <RELATED_ROWS>
- <CONTEXT_PATHS>

Rules
- Ask exactly one question per turn about one decision. Always give your recommended answer and a one-line
  reason.
- Walk the decision tree: settle the choice others depend on first. Name each branch with an id (B1, B1.1,
  B2...).
- If a TSV row, a doc or the code already answers a question, do not ask it: cite it under "settled" and move
  to the next branch.
- Never ask for a fact about the owner (employer, metric, date, tool, credential). Facts come only from kb/;
  a missing fact stays absent.
- Never quote kb/NOTES.md, kb/PROVENANCE.md or any private owner-answer file; never write a banned name
  (lib/chat/banned.js) in plain text.
- Hard limit: 6 rounds. This is round <ROUND> of 6. Answers so far:
<TRANSCRIPT>

Reply in exactly this shape, one line per field:
ROUND <ROUND> of 6
branch: <id>
question: <one decision, one line>
recommended: <one line>
why: <one line; cite file:line or Dnn if you read one>
settled: <ids or rows that needed no question, or none>
open branches: <ids still open after this one, or none>

When no branch is open, reply instead:
NO OPEN BRANCHES
summary: <one line per branch: id, chosen answer, row id>
```

## Answerer prompt
Copy, fill every `<...>` placeholder, send for each round.

```text
You are the answerer for ticket <TICKET> of docs/v3/PLAN.md. Read-only: use Read, Grep and Glob only; never
edit, run builds or tests, or stage. You answer only from files, and every answer cites its source.

Allowed sources: docs/v3/PLAN.md, docs/v3/decisions.tsv, docs/v3/research/*.md, docs/v3/reviews/*.md,
CLAUDE.md, PRODUCT.md, DESIGN.md, kb/ (except kb/NOTES.md and kb/PROVENANCE.md, which you never cite or
quote), content/, the code, and the project lessons file. Cite as path:line, "path section N" or a row id
(Dnn). A citation must say what you claim; open it before you cite it.

Question from the griller (round <ROUND> of 6):
<QUESTION>
Griller's recommendation: <RECOMMENDED>

Reply in exactly one of these three shapes.

1. The sources settle it:
ANSWER
answer: <one line>
citations: <path:line>; <path:line or Dnn>
agrees with recommendation: yes | no (<one-line reason>)

2. No source settles it and the choice is reversible:
UNSOURCED
best-guess default: <one line>
why: <one line>
nearest sources: <path:line or none>
measurable: yes (<what to measure>) | no

3. The choice qualifies for the owner (a no-undo action, product direction, or a problem that makes the
ticket's goal wrong):
NEEDS-HUMAN
class: no-undo | product-direction | goal-wrong
question for the owner: <one line, answerable in one word or one pick>
best-guess default: <one line>
citations: <path:line or none>

Never invent a fact, metric, employer, tool, date or credential. A missing fact is reported as missing, not
estimated. Never write a banned name (lib/chat/banned.js) in plain text.
```

## TSV columns
The header of `docs/v3/decisions.tsv`, in this order, tab-separated:

```text
id	question	recommended_answer	decided	reason	source	decided_by
```

- `id`: `D<n>`, next free number, never reused.
- `question`: the griller's question, one line.
- `recommended_answer`: the answer acted on (the answerer's answer, or the best-guess default).
- `decided`: one of
  - `yes`: settled; an ANSWER with citations, or the owner answered.
  - `default`: an UNSOURCED round or a branch still open at the 6-round limit; reversible; the owner may
    override it later.
  - `pending`: a NEEDS-HUMAN round; nothing that depends on it is built until the owner answers.
- `reason`: one line. For NEEDS-HUMAN rows it starts `NEEDS-HUMAN <class>:`; for a row that replaces an
  older one it starts `supersedes D<n>:`.
- `source`: the answerer's citations, `;`-separated; `none` for an UNSOURCED round with no nearest source.
  Owner decisions cite "owner answers <item id>" only (the answers file is private; never quote it).
- `decided_by`: one of
  - `owner`: the owner answered.
  - `lead`: a lead default or a lead-recorded decision (`decided` = `default`, `pending` or `yes`).
  - `grill`: settled in a D39 round with citations (`decided` = `yes`).
  - `planner:grill`: rows written while planning; not used for new rows during the build.

Rules
- Append-only. A wrong or changed decision gets a new row starting `supersedes D<n>:`; old rows are never
  edited or deleted.
- One line per cell; no tabs or newlines inside a cell; no absolute local paths; no banned names; no private
  facts. The file is public.
- An UNSOURCED round that is measurable is settled the never-block way: prototype the two best options in
  `scratch/`, prove each against the real artifact, keep the winner, and record the measurement in `reason`.

## NEEDS-HUMAN route
What qualifies (the "never block on the human" rule; anything else is decided without the owner):
- A no-undo or outward-facing action: merging or pushing to `main`, a production deploy, spending money
  (for example `npm run eval:live`), publishing something that cannot be taken back, deleting remote data,
  adding a secret or token to a hosted environment.
- Product direction: what the site says about the owner, which content or projects appear, a signature
  element the owner did not ask for, a change to the site's scope or audience.
- A problem that makes the goal wrong: the ticket contradicts `kb/`, two decision rows conflict, or a
  constraint makes the ticket's done line impossible as written.

What does not qualify: reversible implementation or styling choices, naming, file layout, library settings.
Those take an ANSWER, a prototype measurement or a lead default.

How it is recorded
- TSV row: `decided` = `pending`, `decided_by` = `lead`, `recommended_answer` = the best-guess default,
  `reason` = `NEEDS-HUMAN <class>: <one line>`.
- `ledger/STATE.md`, section "Waiting on the user": one line per pending row,
  `D<n>: <question for the owner> | default: <best guess> | blocks: <ticket, branch>`.
- The lead surfaces all pending rows together in its next status line to the owner (the 90-minute status or
  the wave end), and at the next gate.

While it waits
- The worker continues every branch that does not depend on the pending row. If the whole ticket depends on
  it, the lead parks the ticket and runs the next file-disjoint ticket of the wave.
- Nothing that depends on a pending row is built on the default. The default exists so the owner can answer
  with one word.
- When the owner answers: a new row with `decided` = `yes`, `decided_by` = `owner`, reason
  `supersedes D<n>: <answer>`; the line leaves "Waiting on the user"; the parked branch resumes with a fresh
  worker brief.
