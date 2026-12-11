# Redesign 2026: status (checkpoint 2026-11-15)

> Historical snapshot from 2026-11-15. It describes the repository at that checkpoint and is not kept current.

## Working checkpoint: `feature/redesign-2026` @ T2 commit and this file
Verified on the committed state alone (WIP stashed): `npm run build` exit 0 (4/4 pages),
`node --test tests/kb/*.test.mjs` 12/12, `node scripts/check-kb.mjs` OK.
What it is: the new Console design system (tokens, fonts, light/dark), the grounded KB and site
content, and the harness. What it is not yet: the new page. The site still renders the old hero
on the new tokens, and the chat route is the old Gemini one (the new Claude backend is WIP).

| Ticket | State | Commit / branch |
|---|---|---|
| T0 harness (agents, skills, Hallmark) | Done, reviewed PASS | e2d0e57 |
| T1 grounded KB + content | Done, reviewed PASS | b0e33a7 |
| T2 Console design system | Done, reviewed PASS | 4ab784a |
| T1b current-role stories + evidence markers | Built, review interrupted | wip branch |
| T3 hero | Built; ui-inspector FAIL (3 small) + cold review "fix"; fixes interrupted mid-edit | wip branch |
| T4 chat backend | 111/111 offline tests at cycle 2; review gate OPEN after 3 cycles | wip branch |
| T4b claim-check hardening | Started, interrupted mid-edit (tests may not pass) | wip branch |
| T5 to T12 | Not started | - |

## In-progress work
Branch `wip/redesign-checkpoint-2026-11-15` (dd88f6a) is a snapshot of the working tree when
work paused. It is NOT reviewed; agents were stopped mid-edit. Private files (.env.local,
kb/NOTES.md, kb/PROVENANCE.md) are not in it.

## Resume, in order
1. `npm test` on the WIP tree; finish T4b (brief: results/T4/review.md cycle 3 + T5 must-cover).
2. Finish T3 fixes (results/T3/review.md: launcher hidden, nowrap code/hyphens, sans labels at
   375, waiver in stamp; name as head, question field, panel head row, ghost toggle), re-review,
   then owner checkpoint 2 on the hero.
3. Review T1b; commit T1b, T3, T4+T4b as each passes (Dhanush co-author trailer only).
4. T5 evals (live run needs the owner's yes), then T6 to T12 per TICKETS.md.
Open owner items: hero copy and the split-hero deviation (checkpoint 2); remove unused
`@basementstudio/shader-lab` and `three`; add `@radix-ui/react-dialog` for T6/T7.

## Checkpoint 2026-11-16

| Ticket | Commit | Review |
|---|---|---|
| T1b current-role stories, readings, markers | d6c6149 | ai-reviewer PASS (advisories applied) |
| T3 hero | 46fc32b | ui-inspector cycle 3 PASS; owner checkpoint 2 pending |
| T4 + T4b chat backend, claim check | e190e62, 6b13be6 | gate open after 3 cycles -> T4c |
| T4c denial exemption per mention, role/team patterns | 7898db3 | gate open after 3 cycles (low) -> T4d |
| T4d name extension limited to KB program words | 21fd441 | ai-reviewer cycle 2 PASS (closes the T4c gap) |

Suite 178/178 offline, build clean, key absent from `.next/static`. Meaning-level claim-check gaps
(learning tool as production, cross-role blending, partner vs member teams, did-not-own tools) are
listed for T5 in results/T4b, T4c, T4d review records.

Waiting on the owner:
1. Checkpoint 2: review the hero (npm run dev, then /). T6-T12 wait on this.
2. T1b questions (results/T1b/review.md) and the KB product name "Money" vs "Rocket Money".
3. Go-ahead for a live T5 eval run (~$1).

Resume order: owner answers -> T5 offline cases + graders -> live run on yes -> T6 chat UI -> T7-T12.
