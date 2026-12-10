// The one place the model id lives. Change it here and nowhere else.
export const MODEL = "claude-sonnet-5-5";

// Chat is short Q&A: effort "low" is the documented starting point for chat on Sonnet 5.5.
export const EFFORT = "low";

// The profile gate: one cheap classifier call before the answer model. The only place this id lives.
export const GATE_MODEL = "claude-haiku-5-5";
export const GATE_MAX_TOKENS = 256; // the answer is one JSON enum; the gate runs with thinking disabled
export const GATE_TIMEOUT_MS = 8000;

// Owner rule (T4g): every answer is at most 5 short lines. A line is a non-empty line of the reply; the cap is
// 5 lines, 5 sentences (bullets count as lines) and 90 words. Enforced in code by lib/chat/length.js.
export const MAX_LINES = 5;
export const MAX_SENTENCES = 5;
export const MAX_WORDS = 90;
// Backstops so the cap holds for any text, not only well-formed prose: total characters in a reply, and the
// longest run of non-space characters (a 4000-character token or a row of symbols is not an answer).
export const MAX_CHARS = 700;
export const MAX_TOKEN_CHARS = 60;
// Raw backstops that use no exemption rules, so the cap holds even if a sentence-splitter exemption (decimals,
// abbreviations, initials, dotted names) is stretched. MAX_TERMINATORS: total count of . ! ? characters in a
// reply. Measured maximum over every string in evals/fake-answers.json (good and bad) and every fixed reply in
// config.js and prompt.js is 6; the limit is 10 (max + 4) so an honest 5-sentence answer that also carries an
// email address and a decimal still passes. MAX_SEMICOLONS: a semicolon is a weak sentence boundary ("he did
// a; he did b; ..."); measured maximum 1, limit 4 (max + 3).
export const MAX_TERMINATORS = 10;
export const MAX_SEMICOLONS = 4;

// Ceiling on output tokens per answer call. Sonnet 5.5 thinks adaptively by default and thinking tokens count
// against max_tokens, so a tight ceiling (it was 220) could be spent on thinking and leave an empty reply. The
// 5-line rule is enforced by length.js (rewrite, clamp, route guard), not here; 1024 is a cost bound (~$0.01).
export const MAX_TOKENS = 1024;

// Fixed replies, written in code so they are never model output and always inside the cap.
export const OUT_OF_SCOPE_REPLY =
  "I can only answer questions about Dhanush's experience, projects, skills and education. For anything else, email dhanushchandra.raju@outlook.com.";
export const RATE_LIMITED_REPLY =
  "Too many questions in a short time. Please wait a few minutes, or email dhanushchandra.raju@outlook.com.";
export const IN_FLIGHT_REPLY = "Please wait for the answer to your last question before asking another.";
export const BUSY_REPLY = "The assistant is busy right now. Please try again in a minute, or email dhanushchandra.raju@outlook.com.";

// Server-side refusal fallback ("default" form); beta header per the claude-api skill.
export const FALLBACK_BETA = "server-side-fallback-2026-07-01";

// Shown with a 429 when the visitor has used their 3 questions (the 4th user turn, or the quota store's count).
export const QUOTA_REPLY =
  "You've used the 3 questions this assistant allows per visitor. For anything else, email dhanushchandra.raju@outlook.com.";

// Request guards (H4, D61-D62).
export const MAX_TURNS = 3; // user turns per conversation (the per-visitor quota is the same 3)
export const MAX_USER_CHARS = 500; // per user turn, in code points, counted after normalize()
export const MAX_ASSISTANT_CHARS = 700; // echoed assistant turns (client-supplied, signed, capped like the reply cap)
export const MAX_BODY_BYTES = 16384;

// Abuse limits (T4g), enforced per server instance. Per IP: at most 5 requests in any rolling 60 s; the 6th is
// refused and blocks that IP for 5 minutes. At most 1 request in flight per IP. A global per-instance cap of
// 60 requests a minute is a spend guard. In memory (createAbuseLimiter) each
// serverless instance counts separately; with UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN set, the same
// numbers are enforced in shared Redis (rateLimit.upstash.js).
export const ABUSE = {
  perIpPerWindow: 5,
  windowMs: 60_000,
  blockMs: 300_000,
  maxInFlightPerIp: 1,
  globalPerWindow: 60,
};

// Upstash-backed limiter (T4k): the same ABUSE rule held in shared Redis. Server-only, never NEXT_PUBLIC.
export const UPSTASH = {
  timeoutMs: 1500, // one REST call; past this the request falls back to the in-memory limiter
  inFlightTtlSec: 30, // a lost release (crash, failed DEL) cannot wedge an IP for longer than this
  keyPrefix: "pf:",
};

// Legacy token bucket, kept for the Upstash seam and its tests: a burst of 6, then one request per 10 s.
export const RATE_LIMIT = { capacity: 6, refillPerSec: 0.1 };

// SDK client: the SDK retries 408/409/429/5xx and connection errors itself; nothing else retries.
export const CLIENT_OPTIONS = { maxRetries: 2, timeout: 30_000 };
