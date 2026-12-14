// Prices (USD per million tokens) and the spend arithmetic shared by the live runner and the cost plan.
// Sonnet 5.5 $2 in / $10 out, cache reads $0.10; cache writes are assumed at 1.25x input (assumption).
// Haiku 5.5 $0.10 in / $0.50 out (prompts up to 100K tokens), cache reads $0.01 (claude-api skill).
export const PRICES = {
  sonnet: { input: 2, output: 10, cache_read: 0.1, cache_write: 2.5 },
  haiku: { input: 0.1, output: 0.5, cache_read: 0.01 },
};

export const usd = (tokens, perMTok) => (tokens * perMTok) / 1e6;

// Spend of one usage object ({input_tokens, output_tokens, cache_read_input_tokens, cache_creation_input_tokens}).
export const costOf = (u, p) =>
  usd(u.input_tokens ?? 0, p.input) + usd(u.output_tokens ?? 0, p.output) + usd(u.cache_read_input_tokens ?? 0, p.cache_read) + usd(u.cache_creation_input_tokens ?? 0, p.cache_write ?? p.input * 1.25);

// The only per-call token numbers recorded for the chat so far: one dev-server log line (results/G4/dev-3100.log, KB hash 8db540e5,
// before the v4 retrieval build): gate call 1021 in / 13 out (Haiku); answer call 12 uncached in, 20,567 cache-write in, 112 out
// (Sonnet, effort low). The evals/results record of 2026-12-10 holds usage zeros, so it has no token numbers.
export const RECORDED_CALL = {
  source: "results/G4/dev-3100.log (one logged chat request, old whole-KB prompt)",
  gate: { input_tokens: 1021, output_tokens: 13 },
  answer: { input_tokens: 12, cache_creation_input_tokens: 20567, output_tokens: 112 },
};
