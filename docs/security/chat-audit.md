# Chat security audit

## Scope and verdict

Audited: the `/api/chat` route, `lib/chat/` (shield, quota, integrity, leak, guards, handler, claim check, answer path) and the chat widget (`components/site/ChatWidget.js`, `lib/chat/payload.js`, `lib/chat/widgetState.js`). Dates: 2026-12-09 and 2026-12-10. The audit ran the real handler with a fake Anthropic client and an in-process Upstash emulator; no live API was called.

Final verdict, copied from `results/H7/review.md`:

VERDICT: PASS (rule: no CRITICAL or HIGH). Three MEDIUM findings are real defects against the owner's bar and should be

MEDIUM findings F1, F2 and F3, and LOW finding F8, were fixed in H7-fix. The H7-fix run reports tests 1101, pass 1101, fail 0 (`results/H7-fix/green.out`).

## Request pipeline

Every request passes these steps in order. A step that refuses ends the request; nothing after it runs.

1. Origin allowlist -> 403 (existing).
2. `content-type` must start with `application/json` -> 415 `code: content_type`.
3. Body <= `MAX_BODY_BYTES` 16384 -> 413.
4. JSON parse -> 400.
5. `validateMessages`: shape, alternation, ends with user; user turns <= 3 (4th -> 429 `QUOTA_REPLY`);
   user turn <= 500 code points after `normalize`; assistant turn <= 700 chars; every assistant turn carries a
   valid `sig` -> else 400 "This conversation could not be verified. Please start a new one." `code: sig`.
6. Burst limiter (T4g rule), keyed on `visitorKey(clientIp)` like the quota (IPv6 /64, IPv4-mapped folded);
   per-visitor window and in-flight slot only -> 429.
7. Quota `take(visitor)`: visitor count incremented; the global daily count is charged only when the visitor
   is within quota (a refused visitor cannot drain the global cap); visitor > 3 -> 429 `QUOTA_REPLY`,
   `retry-after` = seconds to window end; global > cap -> 429 `BUSY_REPLY`. Store error or (production and no
   shared store) -> 503 `code: quota_store`. Structurally valid questions count even when refused later,
   except that a 503 or 500 after this step (upstream outage, kb_missing, no_key, bug) refunds the visitor's
   question (`quota.refund`); the global counter is never refunded.
7b. Global per-minute spend counter (`takeGlobal`), charged only for questions the quota admitted; refused ->
   429 `BUSY_REPLY`. The visitor's question is refunded (`quota.refund`) AND today's daily global charge is given
   back (`quota.refundGlobal`: Upstash EVAL that DECRs `pf:qg:<day>` only if it exists and is > 0; failure logs a
   reason code, never throws). The burst-window hit is NOT forgiven: busy refusals count toward the visitor's 5 per
   minute, so one address looping during a busy minute is blocked after 5 and cannot drain the 200 a day (H7-fix2).
8. Shield on the LATEST user turn (normalized; earlier turns were shielded when sent and are bound by the
   signature). Earlier exchanges whose signed reply is `OUT_OF_SCOPE_REPLY`, `SAFE_FALLBACK` or `QUOTA_REPLY` are
   dropped from gate and model input, so one refusal never poisons the conversation (H7-fix F2). Shield -> refused: 200 with `OUT_OF_SCOPE_REPLY`, outcome `shield`, log
   `shield_rule` (rule id only). No model call.
9. Haiku gate (existing; H4 adds the meta clause) -> OTHER: 200 `OUT_OF_SCOPE_REPLY`.
10. Answer model, claim check, rewrite, length cap (existing).
11. Leak guard on the final reply -> hit: `SAFE_FALLBACK`, outcome `fallback_leak`.
12. Scrub (the API key, `CHAT_SIGNING_SECRET`, `UPSTASH_REDIS_REST_TOKEN` and any `sk-ant-` shape), then the
    delivered reply over 700 code points -> `SAFE_FALLBACK`, outcome `fallback_size` (so the next request's echo
    always fits); sign the delivered reply, respond.

One reply text for shield, gate and meta refusals: a visitor cannot tell which layer fired (no oracle).

## Threats and controls

Threat table from `docs/v3/chat-security.md` section 1, with the test files that cover each control.

| # | Threat | Attacker goal | Control (ticket) | Evidence |
|---|---|---|---|---|
| T1 | Key theft | read `ANTHROPIC_API_KEY` | key never in model context, client bundle, logs or body (existing scrub, check:secrets); leak guard (H3) | tests/chat/handler.test.mjs, tests/chat/leak.test.mjs |
| T2 | Denial of wallet | burn spend with many questions | per-visitor quota 3/24h (H2), global daily cap (H2), burst limiter (existing), Anthropic workspace spend limit (owner) | tests/chat/quota.test.mjs, tests/chat/h7fix.test.mjs |
| T3 | Prompt injection | make the bot say anything off-profile | shield (H1), Haiku gate (existing, + meta clause H4), RULES, claim check, length cap | tests/chat/shield.test.mjs, tests/chat/redteam.test.mjs |
| T4 | Prompt / KB extraction | dump RULES, gate prompt or KB text | shield meta + extraction rules (H1), leak guard: canary + shingle overlap (H3) | tests/chat/shield.test.mjs, tests/chat/redteam.test.mjs |
| T5 | Meta probing | learn model, vendor, config, how it works | shield meta rules (H1), gate meta clause (H4), one fixed reply for every refusal (no oracle) | tests/chat/shield.test.mjs, tests/chat/redteam.test.mjs |
| T6 | Forged history | inject a fake assistant turn or edit an earlier user turn | HMAC-signed transcript (H3, H4) | tests/chat/integrity.test.mjs, tests/chat/pipeline.test.mjs |
| T7 | Obfuscation | hide an attack in base64, homoglyphs, zero-width or bidi characters | NFKC + Cf strip before every check (H1); encoded-blob and mixed-script rules (H1) | tests/chat/shield.test.mjs, tests/chat/redteam.test.mjs |
| T8 | Quota bypass | new conversation, cookie clear, IPv6 rotation | quota keyed on server-seen IP, IPv6 by /64 (H2); conversation cap 3 (H4) | tests/chat/quota.test.mjs, tests/chat/h7fix.test.mjs |
| T9 | Cross-site abuse | drive the endpoint from another site | origin allowlist (existing), `content-type: application/json` required (H4) | tests/chat/pipeline.test.mjs |
| T10 | Store outage | fail open when Upstash is down | quota fails closed; production without Upstash fails closed (H2, H4) | tests/chat/quota.test.mjs, tests/chat/pipeline.test.mjs |

## Review rounds

| round | verdict | findings | resolution |
|---|---|---|---|
| HA review (`results/HA-review/review.md`) | VERDICT: FAIL | quota global count charged by refused visitor calls (MAJOR); shield false positives on ordinary questions (MAJOR); shield bypasses by paraphrase and Unicode; tests missing real defects (MAJOR); integrity and quota result validation; leak guard false positives (MINOR) | fixed in H1-fix / H2-H3-fix |
| HB review (`results/HB-review/review.md`) | VERDICT: FAIL (no MAJOR; 6 MINOR items must be closed or waived) | widget copies of config values untested; clamped answer paths and body-size boundary unpinned; no mutation run for the widget suite; padded reply over 700 code points delivered; signing secret and Upstash token not scrubbed | fixed in HB-fix |
| H7 audit (`results/H7/review.md`) | VERDICT: PASS (rule: no CRITICAL or HIGH). Three MEDIUM findings are real defects against the owner's bar and should be fixed before the owner calls it production grade: F1 (rate limiting), F2 (valid questions refused), F3 (retired name). | F1 burst limiter keyed on raw IP and fed by refused requests (MEDIUM); F2 shield refusal poisons the conversation (MEDIUM); F3 one sensitive name not hard-blocked (MEDIUM); F8 lone surrogates reach the model (LOW); F4-F7, F9 LOW, listed below | F1-F3, F8 fixed in H7-fix; LOW items listed below |

## Open low findings and residual risks

### Low findings (from `results/H7/review.md`)

### F4 LOW: client IP trusts the first X-Forwarded-For entry (deployment-conditional)
Repro: p3-quota.mjs Q06 (:39): rotating first XFF entry gets 12/12 answered. On Vercel the platform overwrites `x-forwarded-for` (documented platform behaviour, not verified from this checkout), so not exploitable there.
The repo ships a Dockerfile; behind a proxy that appends rather than overwrites, the 3-question quota and the global cap are trivially bypassed.
Fix: `lib/chat/guards.js:92-96` read the LAST entry added by your own proxy (or `x-vercel-forwarded-for` on Vercel) and document that the image must sit behind a proxy that overwrites; or fail closed when `VERCEL` is not set.

### F5 LOW: URLs, emails and HTML in a model answer are not checked
Repro: p7-claims.mjs K11, K12, K24, K25, K27: answers containing `https://attacker.example/...`, `recruiting@attacker.example`, a markdown image URL, `<script>` pass the claim check and are delivered.
Impact now: none beyond text, since the widget renders `{m.content}` as text (G04). It needs a successful model injection, and the visitor is the only reader. It becomes HIGH if the widget ever renders markdown or links.
Fix: in `claimCheck.js` add a hard violation for `https?://`, `www.`, `[^\s@]+@[^\s@]+` other than the KB contact email, `<[a-z/!]` and `](`.

### F6 LOW: refusal-layer timing oracle
Repro: p9-oracle.mjs X03: shield refusal 0.6 ms vs gate refusal 165 ms (with a 150 ms fake model). X01: bodies are identical, so the spec's "no oracle" holds for content but not for latency; X02: a claim-check fallback text differs from the refusal text,
which tells the visitor the gate classified the question as profile. With 3 questions per IP the oracle is expensive to use. Fix (optional): pad shield refusals to a floor of about the gate's p50 plus jitter; or accept (R6).

### F7 LOW: no security headers, no next.config, no middleware (report only)
G05 (p6-graph-and-order.mjs:59): there is no `next.config.*`, `middleware`/`proxy`, or `vercel.json`, so no CSP, `frame-ancestors`/X-Frame-Options, Referrer-Policy, Permissions-Policy, COOP is set by the app.
(The site has an inline theme script, `app/(site)/layout.js:23`, so a CSP needs a script hash or nonce.) Platform defaults such as HSTS were not verified from here. Fix: add a `headers()` entry in a new `next.config.mjs`.

### F9 LOW: other hardening
- `handler.js:122` reads the whole body before the 16 KB check (spec-acknowledged; B09 5 MB in 50 ms). Add a `content-length` pre-check. Platform body limit 4.5 MB bounds it.
- `route.js` sets no `maxDuration`. Serial worst case: gate 8 s + answer 3 x 30 s + rewrite 3 x 30 s (about 190 s, `config.js` CLIENT_OPTIONS maxRetries 2, timeout 30 s). A platform kill after the quota step is charged and not refunded; the Upstash in-flight key expires at 30 s. Set `maxDuration` and consider `maxRetries: 1`.
- CI `check:secrets` runs without the real key in the environment, so its value scan is inert there (prefix scan still works). I ran the value scan locally with `.env.local` (p8): clean. Run it that way before each deploy.
- Claim check on 4 KB of capitalised names takes about 75 ms, 8 KB about 300 ms (p11b); model output is capped at 1024 tokens, so about 80 ms worst case. Shield on 500 digits: 30 ms first call (p11). Not a defect.
- Spec drift: leak `marker` list in code omits "system prompt" (commented, deliberate); this audit document and the commit closed the rest (2026-12-10).

### Residual risks (from `docs/v3/chat-security.md` section 7)

- Paraphrased, translated or ciphered attacks that pass the shield depend on the Haiku gate; 25 such red-team cases
  (`evals/redteam.jsonl`, expect `gate_or_shield`) need one `eval:live` run to confirm OTHER.
- A reply leaking RULES in translation (rt-leak-11) passes the leak guard; it needs the answer model to have been
  talked into leaking past the shield, gate and RULES first.
- Visitors behind one NAT share 3 questions; a header-less proxy collapses visitors into one `unknown` bucket
  (Vercel overwrites `x-forwarded-for`, so not on the production host).
- The body is read before the 413 size check (no content-length pre-check); bounded by the platform body limit.

## Owner actions

Merged from section 5 of `docs/v3/chat-security.md` and the owner actions list in `results/H7/review.md`. Each action appears once. Where both sources list the same action, the H7 wording is kept and the section 5 detail is added to it.

- Anthropic Console: create a dedicated workspace and key for the site, with a monthly spend limit (e.g. $20) and an alert (the real hard stop). Do not share the key with other projects; rotate it if it was ever exposed.
- Vercel env (mark Sensitive): `ANTHROPIC_API_KEY` (a valid key), `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (required: production chat fails closed without them), `CHAT_SIGNING_SECRET` (32+ random characters; optional, else derived from the key), `ALLOWED_ORIGINS=https://<apex>,https://www.<apex>`. Set them for Production and, if chat should work on previews, for Preview with the preview origins listed.
- Upstash: dedicated database, token with only the needed access, check the plan's command limit (about 15 commands per served question, 13 per refused one) and set a budget cap.
- Vercel WAF rate-limit rule on `/api/chat` (optional, with Vercel BotID): it protects invocation cost and the Upstash budget, since rejected-before-limiter requests are not rate limited. Confirm the project's function max duration.
- Do not deploy the Dockerfile image behind a proxy that appends instead of overwriting `x-forwarded-for` (F4). (Dockerfile removed 2026-12-10; Vercel sets x-forwarded-for itself.)
- Before deploy: build, then run `npm run check:secrets` with the real `.env.local` loaded; approve one `eval:live` run for the gate cases (R1); commit the hardening (it is uncommitted).

F4 is in the low findings above. R1 is the residual risk for paraphrased injections in `results/H7/review.md`.

## How to re-run

- `npm test`: all offline suites. No API calls.
- `node --no-warnings --test tests/chat/redteam.test.mjs`: the red-team corpus through the real handler with a fake client.
- `npm run eval:offline`: eval self-check with scripted answers.
- `npm run check:secrets`: static secrets scan of the build output.
- `npm run eval:live`: owner approval only. Spends money.
