---
slug: current-role-premium-conformance-denominator
kind: story
role: current-role
title: Premium conformance and the loss-ratio denominator
tags: [data modeling, pyspark, dbt, delta lake, finance, earned premium, loss ratio, insurance, reconciliation, stakeholder alignment, ambiguous requirements, data quality, quarantine, policy, billing]
sources:
  - drive:Experience_KB_foundation/companies/01/stories/LM-S-005.md
---
# Premium conformance and the loss-ratio denominator

## Summary
Actuarial questioned the loss ratio because its denominator, earned premium, was contested: policy admin and billing disagreed around endorsements and cancellations. He built a `premium_conformance` job in PySpark that joins billing movement to the policy lifecycle and gives every premium event one conformed class. He ran the old and conformed denominators in parallel through the March and April 2026 closes. On 22 May 2026 actuarial signed off `gold.loss_ratio_monthly` as authoritative.

## How it worked
- Source cycle: policy admin and billing extracts land daily at 01:30 ET. He wrote the DAG code. The policy and premium squad owns the source extract and fixes the source cycle.
- Matching: billing movement joins the policy lifecycle on policy number, term number and effective date. An exact date goes first. Only an unmatched event is retried inside a 3-day window, taking the nearest date, with ties broken by the lowest `term_version`. The winning rule is stored in `match_rule`. An event with no candidate is written unmatched with a reason, never guessed.
- A versioned map gives each premium event a conformed class: new business, mid-term coverage change, cancellation, reinstatement or renewal. It is keyed on raw type and source system, because one source's `ENDT` is another's `MID_TERM_CHANGE`. An unmapped code quarantines and fails the check. It never defaults to other.
- Silver holds one row per premium event id. A grain of policy number plus event class would collapse two endorsements. Earning is daily pro-rata over the coverage days, and a negative endorsement or reversal earns negative.
- Gold dbt models cover earned premium monthly, written premium daily and the monthly loss ratio. Ratios are never averaged: gold sums the dollar components at the requested grain and divides last.
- A billing code `RNWL_ADJ` arrived unmapped on 14 April 2026. It quarantined and stayed out of the earned figure until Pricing approved the mapping, which was one row in the map file.
- His wrong turn: the claim-side point-in-time match first lacked the `recorded_to` bound. A fixture caught it before prod, where a corrected term returned two matches for one claim.
- A closed month is locked. A retroactive endorsement for a closed month books to the earliest open month as a prior-period amount. Reopening a closed month needs an approved restatement request from the controller and his manager.

## Result
- Actuarial signed off `gold.loss_ratio_monthly` as authoritative on 22 May 2026, after the parallel run and its own spot-check of three months of earned premium.
- The sign-off condition was that every difference between the old and conformed denominators sat in a named exception class.
- Billing volume is about 1.1 million rows a day. The term history holds 141.6 million rows.
- May 2026 was the first close on the conformed denominator, current systems only. The legacy book joined from the June close.
- In the June 2026 claims incident, premium was never on hold, so earned and written premium were unaffected.

## Details
- Why conform in silver rather than in gold? -> Every gold model would reimplement lifecycle logic and drift. Silver gives one conformed class per premium event.
- Does the loss ratio reuse reserve movement? -> No. A payment lowers the reserve too, so the numerator needs the change across all event types.
- What happens to a retroactive endorsement? -> It is a new event id dated in the past. If its month is open, the next release carries it. If the month is closed, it books to the earliest open month as a prior-period amount and the closed month does not move. Only an approved restatement request reopens a month.
- When two lifecycle events fall in the 3-day window, which wins? -> The exact date first, then the nearest date, then the lowest `term_version`. `match_rule` records the rule. A remaining tie is written unmatched.
- What happens to billing with no policy match? -> It is written unmatched with a reason, counted by the conformance check and kept out of earned premium until a policy event or an approved mapping places it. An unmapped code is different: it quarantines the batch.
- How are ratios rolled up? -> Components first, ratio last: earned and incurred are summed at the grain and divided, never averaged.
- Which wins when a legacy row and a current row exist for one policy term? -> The current-system row. The order key puts a source rank ahead of the extract timestamp.
