---
slug: rocket-cdm-meta-capi-conversion-redesign
kind: project
role: rocket-cdm
title: Meta Conversions API redesign: one conversion per inquiry at the furthest-stage value
tags: [meta capi, conversions api, advertising, marketing data, airflow, python, sql, snowflake, sha-256, hashing, idempotency, attribution, value optimization, conversion tracking, privacy, opt-out]
sources:
  - drive:Experience_KB_foundation/companies/02-cdm-rocket/projects.md
---
# Meta Conversions API redesign: one conversion per inquiry at the furthest-stage value

## Summary
The marketing team uploaded mortgage inquiry lifecycle events to Meta's Conversion API at each stage for value optimization. Meta's value optimization uses only the first value for an event ID, and the old event ID was `inquiry_id + timestamp`, so Meta saw separate events. The result was inflated counts, low first-stage values, attribution noise and a cost per lead that looked artificially good. The mismatch took a six-month pixel-data audit to find. He redesigned the upload to one event per inquiry.

## How it worked
- Event ID is now `inquiry_id`, with `lifecycle_stage_at_upload` in `custom_data`. The furthest stage reached picks the value: closed, then pre-approval letter issued, then application started, else the initial inquiry value. Values join the lending contribution factors on vertical, taking one effective row per vertical.
- Eligibility filters: created within the last 6 days, not already in the upload log, and the current opt-out state, evaluated when the pull runs. Six days is an eligibility horizon on `created_ts`, and also stays under Meta's 7-day limit on `event_time`.
- DAG tasks: pull eligible inquiries, select conversion value, build payloads (email and phone hashed with SHA-256 per Meta's spec, other fields not hashed), upload to the branded or non-branded pixel in parallel (chosen by `source_id`), then log uploaded inquiries.
- The log insert is idempotent on `inquiry_id`. The log is the only retry guard. A crash after Meta acknowledged a batch but before the log commit leaves those inquiries unlogged, and the next run resends them. His proposed fix, not built: a pending row written before the send and settled after.
- Validation: the new upload ran 7 days in parallel with the old as a Snowflake shadow comparison, with payloads compared row by row while only the old DAG sent live events. A Test Events check confirmed payload shape and acceptance. An end-to-end parallel upload would need a separate destination isolated from active campaigns, which is the next step and did not run.
- Stack: Meta CAPI, Airflow, Python, SQL, Snowflake.

## Result
- Uploads dropped from N x K stages to N x 1.
- One conversion per inquiry at the furthest-stage value gave Meta a meaningfully higher average conversion value per inquiry than the old first-stage uploads, with cleaner attribution. The record gives no figure for the increase.

## Details
- How did you handle marketing's objection to fewer uploads? -> Their objection was that fewer conversion events would starve Meta's algorithm of volume. He won it with a side-by-side of Meta's documentation against current behavior, a report of average value per inquiry under each model, and the 7-day shadow comparison.
- What does the 6-day horizon cost? -> An inquiry not sent within six days is never picked up, so a loan closing after that is not reflected at closed value. He accepted it to keep the pull bounded.
- Can a rerun resend an opted-out lead? -> A new pull sees the current state and does not resend an opted-out lead. A task retry inside one run resends payloads already built, so after a consent change he clears and reruns from the pull task.
- What happens if a DAG is paused? -> Pausing for even a day starts to lose inquiries created 5 to 6 days earlier to the 6-day filter, so a pause is hours, not days.
- Does a revert undo uploads? -> No. Events already sent under the `inquiry_id` event ID stay in Meta.
