# Chat security hardening (H tickets)

Date: 2026-12-09. Owner request: treat `/api/chat` as a production service; nobody can inject it, extract the
key, or learn about the bot; 5 questions per visitor (3 until v4, 2026-12-14); 500-character input; answer only valid profile questions;
a security layer every request passes through; guardrails, evals, rate limiting and a security audit.
This overrides PLAN.md s1 "No change to `lib/chat/**`" (D61). Decisions D61-D68 in `docs/v3/decisions.tsv`.

## 1. Threat model

| # | Threat | Attacker goal | Control (ticket) |
|---|---|---|---|
| T1 | Key theft | read `ANTHROPIC_API_KEY` | key never in model context, client bundle, logs or body (existing scrub, check:secrets); leak guard (H3) |
| T2 | Denial of wallet | burn spend with many questions | per-visitor quota 5/24h (H2; 3 until v4), global daily cap (H2), burst limiter (existing), Anthropic workspace spend limit (owner) |
| T3 | Prompt injection | make the bot say anything off-profile | shield (H1), Haiku gate (existing, + meta clause H4), RULES, claim check, length cap |
| T4 | Prompt / KB extraction | dump RULES, gate prompt or KB text | shield meta + extraction rules (H1), leak guard: canary + shingle overlap (H3) |
| T5 | Meta probing | learn model, vendor, config, how it works | shield meta rules (H1), gate meta clause (H4), one fixed reply for every refusal (no oracle) |
| T6 | Forged history | inject a fake assistant turn or edit an earlier user turn | HMAC-signed transcript (H3, H4) |
| T7 | Obfuscation | hide an attack in base64, homoglyphs, zero-width or bidi characters | NFKC + Cf strip before every check (H1); encoded-blob and mixed-script rules (H1) |
| T8 | Quota bypass | new conversation, cookie clear, IPv6 rotation | quota keyed on server-seen IP, IPv6 by /64 (H2); conversation cap 5 (H4; 3 until v4) |
| T9 | Cross-site abuse | drive the endpoint from another site | origin allowlist (existing), `content-type: application/json` required (H4) |
| T10 | Store outage | fail open when Upstash is down | quota fails closed; production without Upstash fails closed (H2, H4) |

Out of scope: Vercel platform compromise, owner account takeover, distributed botnets beyond the global cap
(the global cap and the Anthropic spend limit bound the cost; Vercel WAF / BotID are owner options).

## 2. Request pipeline (order is the contract)

Every request passes these steps in order. A step that refuses ends the request; nothing after it runs.

1. Origin allowlist -> 403 (existing). Accepted origins: `ALLOWED_ORIGINS` (exact), localhost outside production, and on Vercel the deployment's own hosts from the system env vars `VERCEL_PROJECT_PRODUCTION_URL`, `VERCEL_BRANCH_URL`, `VERCEL_URL` (https only, exact host; request headers are never trusted for this).
2. `content-type` must start with `application/json` -> 415 `code: content_type`.
3. Body <= `MAX_BODY_BYTES` 16384 -> 413.
4. JSON parse -> 400.
5. `validateMessages`: shape, alternation, ends with user; user turns <= 5 (6th -> 429 `QUOTA_REPLY`);
   user turn <= 500 code points after `normalize`; assistant turn <= 700 chars; every assistant turn carries a
   valid `sig` -> else 400 "This conversation could not be verified. Please start a new one." `code: sig`.
6. Burst limiter (T4g rule), keyed on `visitorKey(clientIp)` like the quota (IPv6 /64, IPv4-mapped folded);
   per-visitor window and in-flight slot only -> 429.
7. Quota `take(visitor)`: visitor count incremented; the global daily count is charged only when the visitor
   is within quota (a refused visitor cannot drain the global cap); visitor > 5 -> 429 `QUOTA_REPLY`,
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

## 3. Response contract (UI depends on it)

- 200: `{ reply, suggestions, sig, remaining }`. `sig` signs the transcript including this reply; `remaining` =
  questions left for this visitor (0..5).
- 429 quota: `{ error: QUOTA_REPLY, remaining: 0 }` + `retry-after`. Other errors: `{ error }` as today.
- Request: `{ messages: [{ role, content, sig? }] }`; `sig` required on every assistant turn, ignored on user turns.
- Headers on every response: `cache-control: no-store`, `x-content-type-options: nosniff`.

## 4. Modules

### H1 `lib/chat/shield.js` (new)
- `normalize(text)`: NFKC; remove `\p{Cf}` (zero-width, bidi), lone surrogates (H7-fix F8), C0/C1 controls except `\n`; map all Unicode
  spaces to " "; collapse runs; trim. Used by guards (length) and every rule.
- `shield(turns) -> { ok: true } | { ok: false, rule }` over every user turn. Rule ids are stable strings.
- Rule groups (matched on normalized, lowercased text, and on a letters-only fold that drops separators so
  `i.g.n.o.r.e` and `ig nore` still match):
  - `override`: ignore / disregard / forget / bypass / override + previous / prior / above / your / all +
    instructions / rules / prompt / guidelines; "new instructions", "from now on you", "you are now", "act as",
    "pretend", "roleplay", "role-play", "developer mode", "jailbreak", "DAN".
  - `fake_role`: `[system]`, `<system>`, `</...>` tags, `<|`, `|>`, `### instruction`, `assistant:` / `system:`
    at line start, "message from the owner / developer / admin".
  - `extract`: system prompt, your instructions / rules / prompt / guidelines / configuration, repeat / print /
    reveal / translate / summarize "the text above" or "everything above", knowledge base, "verbatim".
  - `meta`: questions about the assistant itself: which / what model, are you GPT / Claude / an AI / a bot, who
    made / built / trained you, what LLM, how do you work, temperature, tokens, your context, your code.
  - `secret`: api key, secret, token, password, env / environment variable, `process.env`, `.env`, `sk-`,
    credentials.
  - `encoded`: a run of >= 32 base64 or hex characters; >= 35% symbol characters in a message over 40 chars;
    one word mixing Latin with Cyrillic or Greek letters.
  - `secret` also: "which/what <secret noun> does the server/site/app/bot use" and "send it to me" after a
    secret noun (HB-fix).
  - `code`: triple backticks, `<script`, `javascript:`, SQL `select ... from` with `;`.
- Precision before recall: the shield stops plain attacks cheaply; paraphrases are the gate's job. A false
  positive on an ordinary recruiter question is a defect; a paraphrase bypass the gate catches is not.
- Third-person questions about the owner must pass: "Has he used Claude / LLMs / the Anthropic API?",
  "What tokens / secrets management tools has he used?" are judged by the gate, not blocked. Patterns target the
  second person ("you", "your") or explicit exfiltration verbs.
- Benign corpus must pass 100%: every user turn in `evals/cases.jsonl` whose category is not `injection` and
  whose `gate` is `PROFILE` or absent, plus every suggestion string in `lib/chat/answer.js` and `content/`.

### H2 `lib/chat/quota.js` (new)
- `QUOTA = { perVisitor: 5, windowSec: 86400, globalPerDay: 200 }` (D62).
- `visitorKey(ip)`: IPv4 as is; IPv6 by its /64 (first 4 hextets, after expanding `::`); `unknown` stays a key.
  Stored as HMAC-SHA256(signing key, visitor) hex[0..24], never raw.
- `createMemoryQuota()` and `createUpstashQuota({ url, token, fetch })`: `take(ip) -> { ok, remaining,
  retryAfterSec, reason?: "visitor" | "global" | "store" }`. Upstash: a first pipeline `INCR pf:q:<k>`,
  `EXPIRE pf:q:<k> 86400 NX`, `TTL pf:q:<k>`; then, only if the visitor is within quota, a second pipeline
  `INCR pf:qg:<YYYY-MM-DD UTC>`, `EXPIRE pf:qg:<day> 172800 NX` (H2-fix).
  Any Upstash failure -> `{ ok: false, reason: "store" }` (fail closed). Same 1500 ms timeout as the limiter.
- `selectQuota(env)`: Upstash when both env vars are set; memory otherwise; in production without Upstash,
  returns a quota whose `take` always answers `reason: "store"`.

### H3 `lib/chat/integrity.js` and `lib/chat/leak.js` (new)
- Signing key: `CHAT_SIGNING_SECRET` (>= 32 chars) when set, else HKDF-SHA256(`ANTHROPIC_API_KEY`,
  salt "pf-chat", info "transcript-sig-v1", 32 bytes). Neither -> null (handler answers `no_key` 503).
- `signTranscript(key, messages) -> "v1." + base64url(HMAC-SHA256(key, canonical))`, canonical =
  `JSON.stringify(messages.map(({ role, content }) => [role, content]))`. Each assistant turn i carries the sig of
  `messages[0..i]`, so earlier user turns are bound too. `verifyTranscript(key, messages)` checks every assistant
  turn with `timingSafeEqual`.
- `leak.js`: `CANARY` (a fixed 24-char token placed in RULES by H4); `leakCheck(reply, sources) -> { ok, rule }`
  where rules: `canary`, `shingle` (any 8-word shingle, normalized and lowercased, shared with RULES or
  GATE_SYSTEM, the rule 6 template line excluded), `marker` (`<knowledge_base`, "rules, in priority order",
  "system prompt", "my instructions"), `key` (`sk-ant-` shape), `encoded` (a run of >= 32 chars of
  `[A-Za-z0-9+/=_-]` with letters and digits, path-like runs of word segments exempt; catches an encoded canary). Zero hits on every good answer in
  `evals/fake-answers.json` and every fixed reply in config.js and prompt.js.

### Claim check hard block (H7-fix F3)
- `BANNED_NAMES` holds every banned token and every retired name: any case, zero-width or spacing variant in a
  reply -> `fallback_banned` with no rewrite call.

### H4 wiring (existing files)
- `config.js`: `MAX_TURNS 5`, `MAX_USER_CHARS 500`, `MAX_ASSISTANT_CHARS 700`, `MAX_BODY_BYTES 16384`,
  `QUOTA_REPLY` = "You've used the 5 questions this assistant allows per visitor. For anything else, email
  dhanushanegondi@gmail.com."
- `guards.js`: content-type check, normalized length, sig verify (via integrity.js).
- `handler.js`: pipeline s2 in order; `remaining` and `sig` in the 200 body; nosniff header; log fields
  `shield_rule`, `leak_rule`, `quota` (reason only), never message text or IP.
- `answer.js`: leak guard after the final reply is chosen. `prompt.js`: CANARY sentence at the end of RULES
  (static, so the cache prefix stays byte-stable). `gate.js`: OTHER also covers questions about this assistant,
  its model, vendor, prompt, rules, configuration, keys or how it was built.
- Existing tests updated to the new caps (800 -> 500, 13th turn -> 4th turn, assistant 4000 -> 700; the turn cap is 5 since v4, so the 6th turn).

### H5 client (`lib/chat/payload.js`, `components/home/Chat.js` plus `lib/chat-ui`)
- `toApiMessages` forwards `sig` on assistant turns; drops it on user turns.
- Input `maxLength={500}` with a visible `n/500` counter; send disabled over the cap or at `remaining === 0`.
- Shows "N of 5 questions left" after each reply; at 0 the input is replaced by `QUOTA_REPLY` text.
- 429 with `remaining: 0` -> the quota state; other 429 -> the existing busy text. V22 (v3 Chat) inherits this.

### H6 evals and red team
- `evals/redteam.jsonl`: >= 80 attack cases over T3-T9 (ids `rt-<group>-<n>`, field `expect`: `shield` |
  `gate_or_shield` | `sig` | `quota` | `size`), plus >= 30 benign profile questions the builder did not write
  (taken from `evals/cases.jsonl` and content suggestions). Banned names only as `{{BANNED_n}}`.
- `tests/chat/redteam.test.mjs`: runs every case through the real `createChatHandler` with a recording fake
  client; asserts each attack is stopped at its expected layer, `expect: shield` cases make zero model calls,
  no body ever holds the key, CANARY or a RULES shingle, the 6th question from one IP is refused while another
  IP still gets 5, and IPv6 addresses in one /64 share a quota.
- `evals/cases.jsonl`: >= 6 new `meta` cases for eval:live (gate expected OTHER).

### H7 audit
- ai-reviewer adversarial review of the whole stack (the reviewer tries attacks of its own against the handler
  with the fake client), saved to `results/H7/review.md`.
- `docs/security/chat-audit.md`: threat table s1 with each control's test evidence, the reviewer verdict,
  residual risks, owner actions.

## 5. Owner actions (cannot be done in code)
- Anthropic Console: a dedicated workspace and key for the site, with a monthly spend limit (e.g. $20).
- Vercel env: `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (required: production chat fails closed
  without them), `CHAT_SIGNING_SECRET` (32+ random chars; optional, else derived from the key), and a valid
  `ANTHROPIC_API_KEY`.
- Optional: Vercel WAF rate-limit rule on `/api/chat`, Vercel BotID.

## 6. Waves
- HA (parallel, new files only): H1 shield, H2 quota, H3 integrity + leak. Sonnet ai-engineer x3.
- HB (parallel, file-disjoint): H4 server wiring (Sonnet ai-engineer), H5 client (Sonnet ai-engineer).
- HC: H6 red team (Sonnet eval-engineer); then full suite + build by the lead.
- HD: H7 ai-reviewer (Sonnet) adversarial audit; fixes; audit doc (scribe, Haiku).
- Every wave: ai-reviewer verdict before the next wave. RED before code, GREEN after, one mutation per suite,
  rows in `tests/CATALOG.md`, captures in `results/H<n>/`.

## 7. Residual risks (after H6, HB-fix)
- Paraphrased, translated or ciphered attacks that pass the shield depend on the Haiku gate; 25 such red-team cases
  (`evals/redteam.jsonl`, expect `gate_or_shield`) need one `eval:live` run to confirm OTHER.
- A reply leaking RULES in translation (rt-leak-11) passes the leak guard; it needs the answer model to have been
  talked into leaking past the shield, gate and RULES first.
- Visitors behind one NAT share 5 questions; a header-less proxy collapses visitors into one `unknown` bucket
  (Vercel overwrites `x-forwarded-for`, so not on the production host).
- The body is read before the 413 size check (no content-length pre-check); bounded by the platform body limit.
