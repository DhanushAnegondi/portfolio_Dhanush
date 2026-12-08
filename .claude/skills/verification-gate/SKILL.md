---
name: verification-gate
description: "Validate evidence provenance and scope before reporting an outcome, a metric or closing a gate. Use before completion claims, handoffs, commits, PRs and README numbers."
---

# Verification gate

Evidence validity follows [workflow policy](../apiv-method/references/workflow-policy.md): revision, dependencies, environment, command, time, result and scope. It does not depend on the conversation turn.

## Before claiming an outcome

1. State the precise claim and the acceptance criterion it satisfies.
2. Inspect the actual artifact (diff, output file, trace), not a worker summary.
3. Run missing or invalidated checks. Reuse evidence only when relevant inputs, dependencies and environment are unchanged.
4. Read command output, exit status, collected/skipped counts and covered scope. N/A needs a reason; unavailable or failed is not N/A.
5. Tie the claim to the evidence and disclose limits.

## Proof boundaries

| Claim | Evidence needed |
|---|---|
| Tests pass | Intended scope collected; exit status 0; no hidden skips. Offline suite also run with `ANTHROPIC_API_KEY` unset. |
| Bug fixed | Reproduced failure, then passing regression test. |
| Chatbot quality claim (pass rate, no unsupported claims, bridge quality) | Live eval run recorded with its KB hash and eval-set hash (compare two runs only when both hashes match); result file path, model, commit, KB hash recorded. |
| UI done (layout, slop, a11y) | `sloplint --render` output with 0 FAIL; screenshots at the widths it checks; console capture with 0 errors; keyboard pass noted. |
| Motion is smooth | rAF frame counter over a real scroll, both directions, numbers recorded; reduced-motion path observed. |
| Secret stays server-side | Grep of the built client bundle (`.next/static`) for the key prefix returns nothing; route code reviewed. |
| Chat degrades gracefully | Offline test injects the fault (key missing, upstream 5xx, refusal stop reason); response is the 503 or `SAFE_FALLBACK`, never a guessed answer, and nothing crashes. |
| Independent review passed | A separate reviewer returned `VERDICT: PASS` on the actual diff. |

No number goes into a README or RESULTS.md without a recorded run. Planned, executed, inferred and measured stay labelled apart.

Read [claim evidence](references/claim-evidence.md) for pitfalls. Use the [claim ledger](assets/templates/claim-ledger.md) when a tracked evidence map helps.
