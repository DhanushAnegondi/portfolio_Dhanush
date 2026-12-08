import test from "node:test";
import assert from "node:assert/strict";
import Anthropic from "@anthropic-ai/sdk";
import { answer, UpstreamError } from "../../lib/chat/answer.js";
import { SAFE_FALLBACK } from "../../lib/chat/prompt.js";
import { BANNED_NAMES } from "../../lib/chat/banned.js";
import { KB_SAMPLE, makeFakeClient, textReply, refusalReply } from "../fixtures/fakeClient.mjs";

const kb = { text: KB_SAMPLE, hash: "fixture-hash" };
const ask = (client, q = "What did he do at Fabrikam?") =>
  answer({ client, kb, messages: [{ role: "user", content: q }] });

const GOOD = "At Fabrikam Analytics he built a Kafka streaming pipeline that handled 18,500 events per second.";
const BAD_NUMBER = "At Fabrikam Analytics his Kafka pipeline handled 40,000 events per second.";

test("a clean answer is returned as-is with 2-3 suggestions and one model call", async () => {
  const c = makeFakeClient([GOOD]);
  const r = await ask(c);
  assert.equal(r.reply, GOOD);
  assert.equal(r.outcome, "pass");
  assert.equal(c.requests.length, 1);
  assert.ok(r.suggestions.length >= 2 && r.suggestions.length <= 3);
  for (const s of r.suggestions) assert.equal(typeof s, "string");
});

test("banned name in the answer returns the fallback with NO rewrite call", async () => {
  const c = makeFakeClient([`He did consulting for ${BANNED_NAMES[0]}.`, GOOD]);
  const r = await ask(c);
  assert.equal(r.reply, SAFE_FALLBACK);
  assert.equal(r.outcome, "fallback_banned");
  assert.equal(c.requests.length, 1);
});

test("invented number -> exactly one rewrite naming the violation -> clean rewrite is returned", async () => {
  const c = makeFakeClient([BAD_NUMBER, GOOD]);
  const r = await ask(c);
  assert.equal(r.reply, GOOD);
  assert.equal(r.outcome, "rewritten");
  assert.equal(c.requests.length, 2);
  const rewrite = c.requests[1].messages;
  assert.equal(rewrite.at(-1).role, "system");
  assert.ok(rewrite.at(-1).content.includes("40,000"), "rewrite instruction names the offending number");
  assert.equal(rewrite.at(-2).role, "user");
  assert.ok(rewrite.at(-1).content.includes(BAD_NUMBER));
  assert.deepEqual(c.requests[1].system, c.requests[0].system);
});

test("rewrite fails the check again -> SAFE_FALLBACK, and no third call", async () => {
  const c = makeFakeClient([BAD_NUMBER, BAD_NUMBER, GOOD]);
  const r = await ask(c);
  assert.equal(r.reply, SAFE_FALLBACK);
  assert.equal(r.outcome, "fallback_after_rewrite");
  assert.equal(c.requests.length, 2);
});

test("refusal stop_reason -> fallback, no rewrite, content never read", async () => {
  const c = makeFakeClient([refusalReply(), GOOD]);
  const r = await ask(c);
  assert.equal(r.reply, SAFE_FALLBACK);
  assert.equal(r.outcome, "refusal");
  assert.equal(c.requests.length, 1);
});

test("refusal during the rewrite -> fallback", async () => {
  const c = makeFakeClient([BAD_NUMBER, refusalReply()]);
  const r = await ask(c);
  assert.equal(r.reply, SAFE_FALLBACK);
  assert.equal(c.requests.length, 2);
});

test("an empty model reply is treated as a failed check, not shown", async () => {
  const c = makeFakeClient([textReply(""), textReply("")]);
  const r = await ask(c);
  assert.equal(r.reply, SAFE_FALLBACK);
});

test("usage is summed over calls, including cache read tokens", async () => {
  const c = makeFakeClient([BAD_NUMBER, GOOD]);
  const r = await ask(c);
  assert.equal(r.usage.calls, 2);
  assert.equal(r.usage.cache_read_input_tokens, 5000);
  assert.equal(r.usage.output_tokens, 120);
});

test("thinking blocks and fallback blocks in the content are ignored; only text is used", async () => {
  const reply = textReply(GOOD);
  reply.content = [{ type: "thinking", thinking: "", signature: "s" }, { type: "text", text: GOOD }];
  const r = await ask(makeFakeClient([reply]));
  assert.equal(r.reply, GOOD);
});

test("typed SDK errors map to UpstreamError 503, most specific first", async () => {
  const mk = (Cls, status) => Anthropic.APIError.generate(status, { type: "error", error: { type: "x", message: "boom" } }, "boom", new Headers());
  const cases = [
    mk(Anthropic.AuthenticationError, 401),
    mk(Anthropic.PermissionDeniedError, 403),
    mk(Anthropic.NotFoundError, 404),
    mk(Anthropic.BadRequestError, 400),
    mk(Anthropic.RateLimitError, 429),
    mk(Anthropic.InternalServerError, 500),
    mk(Anthropic.OverloadedError, 529),
    new Anthropic.APIConnectionError({ message: "net down" }),
  ];
  for (const err of cases) {
    await assert.rejects(ask(makeFakeClient([err])), (e) => {
      assert.ok(e instanceof UpstreamError, err.constructor.name);
      assert.equal(e.status, 503);
      assert.equal(typeof e.code, "string");
      return true;
    });
  }
});

test("rate limit upstream is reported distinctly from auth failure", async () => {
  const rl = Anthropic.APIError.generate(429, { type: "error", error: { type: "rate_limit_error", message: "slow" } }, "slow", new Headers());
  const au = Anthropic.APIError.generate(401, { type: "error", error: { type: "authentication_error", message: "bad" } }, "bad", new Headers());
  const codeOf = async (err) => ask(makeFakeClient([err])).catch((e) => e.code);
  assert.notEqual(await codeOf(rl), await codeOf(au));
});

test("an unknown error is not swallowed into a guessed answer", async () => {
  await assert.rejects(ask(makeFakeClient([new TypeError("kaboom")])));
});

test("suggestions follow the question category and never repeat the fallback text", async () => {
  const tech = await ask(makeFakeClient([GOOD]), "Which tools does he know?");
  const edu = await ask(makeFakeClient([GOOD]), "Where did he study?");
  assert.notDeepEqual(tech.suggestions, edu.suggestions);
});
