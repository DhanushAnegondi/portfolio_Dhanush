---
name: session-logging
description: "Record plans, decisions, errors, handoffs and lessons in this project's ledger/. Use after the first meaningful step of any dev session, after each change or error, and before any push or risky operation."
---

# Session logging (portfolio_dhanush ledger)

Read [workflow policy](../apiv-method/references/workflow-policy.md) for proportional records: Low can use one outcome line with tier/reason and check; Standard needs a short plan/result; High keeps decisions, gates and handoffs.

## Locations and ownership

| File | What goes in it |
|---|---|
| `ledger/<YYYY-MM-DD>/logs.md` | Chronological log of what happened (newest at the bottom of the day, timestamp optional). |
| `ledger/<YYYY-MM-DD>/changes.md` | Each code change: what and why, with file paths. |
| `ledger/<YYYY-MM-DD>/errors.md` | Each error or bug: symptom, root cause, fix, even if fixed in minutes. |
| `ledger/<YYYY-MM-DD>/handoff.md` | Rolling handoff: state, in progress, exact next step with `file:line`. Refresh after each meaningful step and before any push. |
| `ledger/lessons.md` | Recurring failure patterns (new entries on top). Feeds `ledger/reviewer-brief.md`. |
| `results/<ticket>/review.md` | Reviewer verdicts and what was done about each finding. |

There is no logger script and no hook writes the ledger: append with the Edit/Write tools. Do not claim automation ran.

## Rules

- Log in parallel with the work, never only at the end. An empty ledger after a multi-step task is a process failure (see `ledger/lessons.md`, 2026-06-06 and 2026-06-07).
- Append; never rewrite history. Distinguish a plan from an executed command, and a worker's claim from an independent verdict.
- Record a failure before retrying it, then its resolution.
- A lesson changes future decisions; ordinary work need not produce one. Same mistake twice goes to `lessons.md`.
- Never log secrets, API keys, tokens or `.env*` contents. Refer to a secret by its variable name only.

For sensitive-data and continuity pitfalls read [journal hygiene](references/journal-hygiene.md). Use the [session journal](assets/templates/session-journal.md) shape for `handoff.md` when a resume record is needed.
