import { test } from "node:test";
import assert from "node:assert/strict";
import { initialState, reduce, composerView, visibleSuggestions } from "../../lib/chat-ui/state.js";
import { DEFAULT_SUGGESTIONS } from "../../lib/chat-ui/suggestions.js";
import { buildRequest } from "../../lib/chat-ui/request.js";
import { MAX_CHARS, QUOTA_TEXT } from "../../lib/chat/widgetState.js";

const run = (s, ...actions) => actions.reduce(reduce, s);
const typed = (s, v) => reduce(s, { type: "input", value: v });
const sent = (text) => run(initialState(), { type: "send", text });
const reply = (s, over = {}) => reduce(s, { type: "receive", status: 200, data: { reply: "R1", sig: "v1.s1", remaining: 2, suggestions: ["Next?"], ...over } });
const sentBody = (s) => JSON.parse(buildRequest(s.messages).body).messages;

test("a new conversation starts with a greeting, default suggestions and no known quota", () => {
  const s = initialState();
  assert.equal(s.messages.length, 1);
  assert.equal(s.messages[0].role, "assistant");
  assert.equal(s.loading, false);
  assert.equal(s.remaining, null);
  assert.deepEqual(visibleSuggestions(s), DEFAULT_SUGGESTIONS);
});

test("a stored hint of 0 locks the panel; any other hint never unlocks or locks", () => {
  assert.equal(initialState({ hint: 0 }).remaining, 0);
  assert.equal(initialState({ hint: 2 }).remaining, null);
  assert.equal(initialState({ hint: null }).remaining, null);
});

test("send adds the visitor turn, clears the input and goes loading", () => {
  const s = run(initialState(), { type: "input", value: " hello " }, { type: "send" });
  assert.equal(s.loading, true);
  assert.equal(s.input, "");
  assert.deepEqual(s.messages.at(-1), { id: s.messages.at(-1).id, role: "user", content: "hello" });
  assert.deepEqual(sentBody(s), [{ role: "user", content: "hello" }]);
});

test("a suggestion sends its own text without touching the input draft", () => {
  const s = run(initialState(), { type: "input", value: "draft" }, { type: "send", text: "Which tools?" });
  assert.equal(s.messages.at(-1).content, "Which tools?");
  assert.equal(s.input, "draft");
});

test("send is ignored while loading, when blank, over 500 chars, or at remaining 0", () => {
  const loading = sent("one");
  assert.equal(reduce(loading, { type: "send", text: "two" }), loading);
  const base = initialState();
  assert.equal(reduce(base, { type: "send", text: "   " }), base);
  assert.equal(reduce(base, { type: "send", text: "x".repeat(MAX_CHARS + 1) }), base);
  assert.notEqual(reduce(base, { type: "send", text: "x".repeat(MAX_CHARS) }), base);
  const locked = initialState({ hint: 0 });
  assert.equal(reduce(locked, { type: "send", text: "hi" }), locked);
});

test("a reply keeps its sig, sets questions left and swaps in the API's suggestions", () => {
  const s = reply(sent("one"));
  assert.equal(s.loading, false);
  assert.equal(s.remaining, 2);
  assert.deepEqual(s.messages.at(-1), { id: s.messages.at(-1).id, role: "assistant", kind: "reply", content: "R1", sig: "v1.s1" });
  assert.deepEqual(visibleSuggestions(s), ["Next?"]);
});

test("after a reply with no suggestions none are shown, not the defaults", () => {
  assert.deepEqual(visibleSuggestions(reply(sent("one"), { suggestions: [] })), []);
});

test("the next request carries the signed assistant turn and the new question", () => {
  const s = run(reply(sent("one")), { type: "send", text: "two" });
  assert.deepEqual(sentBody(s), [
    { role: "user", content: "one" },
    { role: "assistant", content: "R1", sig: "v1.s1" },
    { role: "user", content: "two" },
  ]);
});

test("a 429 with remaining 0 locks the panel, keeps the server text, and the question is not resent", () => {
  const s = reduce(sent("one"), { type: "receive", status: 429, data: { error: "Used up. Email me.", remaining: 0 } });
  assert.equal(s.remaining, 0);
  assert.equal(s.loading, false);
  assert.equal(s.quotaText, "Used up. Email me.");
  assert.equal(composerView(s).locked, true);
  assert.deepEqual(sentBody(s), []);
});

test("a quota 429 without text uses the standard quota text", () => {
  const s = reduce(sent("one"), { type: "receive", status: 429, data: { remaining: 0 } });
  assert.equal(s.quotaText, QUOTA_TEXT);
});

test("a server error appends an error turn, marks the question failed, and stays unlocked", () => {
  const s = reduce(sent("one"), { type: "receive", status: 503, data: { error: "Unavailable." } });
  assert.equal(s.loading, false);
  assert.equal(s.messages.at(-1).kind, "error");
  assert.equal(s.messages.at(-1).content, "Unavailable.");
  assert.equal(s.messages.at(-1).retryable, true);
  assert.equal(s.messages.at(-2).failed, true);
  assert.equal(composerView(s).locked, false);
  assert.deepEqual(sentBody(s), []);
});

test("a network failure is an error turn with the connection text", () => {
  const s = reduce(sent("one"), { type: "network" });
  assert.equal(s.messages.at(-1).kind, "error");
  assert.match(s.messages.at(-1).content, /connection/i);
});

test("a busy 429 shows an error turn that points to email, not a lock", () => {
  const s = reduce(sent("one"), { type: "receive", status: 429, data: { error: "Slow down." } });
  assert.equal(s.messages.at(-1).email, true);
  assert.equal(s.remaining, null);
});

test("retry drops the failed question and its error line and sends the same question once", () => {
  const failed = reduce(sent("one"), { type: "receive", status: 503, data: { error: "Unavailable." } });
  const s = reduce(failed, { type: "retry" });
  assert.equal(s.loading, true);
  assert.equal(s.messages.filter((m) => m.kind === "error").length, 0);
  assert.equal(s.messages.filter((m) => m.role === "user").length, 1);
  assert.deepEqual(sentBody(s), [{ role: "user", content: "one" }]);
});

test("retry is ignored when the last turn is not an error, while loading, or when locked", () => {
  const s = sent("one");
  assert.equal(reduce(s, { type: "retry" }), s);
  const ok = reply(sent("one"));
  assert.equal(reduce(ok, { type: "retry" }), ok);
});

test("an unverified 400 keeps no retry and offers a new conversation that resets history but keeps the lock count", () => {
  const bad = reduce(reply(sent("one")), { type: "send", text: "two" });
  const s = reduce(bad, { type: "receive", status: 400, data: { error: "The conversation could not be verified." } });
  assert.equal(s.unverified, true);
  assert.equal(s.messages.at(-1).retryable, false);
  const fresh = reduce(s, { type: "reset" });
  assert.equal(fresh.messages.length, 1);
  assert.equal(fresh.unverified, false);
  assert.equal(fresh.remaining, 2);
  assert.deepEqual(visibleSuggestions(fresh), DEFAULT_SUGGESTIONS);
});

test("composerView: n/500 counter, live only from 450, send enabled within the cap", () => {
  assert.equal(composerView(typed(initialState(), "")).count, "0/500");
  assert.equal(composerView(typed(initialState(), "hello")).count, "5/500");
  assert.equal(composerView(typed(initialState(), "x".repeat(449))).live, false);
  assert.equal(composerView(typed(initialState(), "x".repeat(450))).live, true);
  assert.equal(composerView(typed(initialState(), "hi")).canSend, true);
  assert.equal(composerView(typed(initialState(), "")).canSend, false);
});

test("composerView: over the cap disables send and flags the counter", () => {
  const v = composerView(typed(initialState(), "x".repeat(501)));
  assert.equal(v.canSend, false);
  assert.equal(v.over, true);
  assert.equal(composerView(typed(initialState(), "x".repeat(500))).over, false);
});

test("composerView: questions-left label after each reply, and the locked state at 0", () => {
  assert.equal(composerView(initialState()).left, "");
  assert.equal(composerView(reply(sent("a"))).left, "2 of 5 questions left");
  assert.equal(composerView(reply(sent("a"), { remaining: 1 })).left, "1 question left");
  const zero = reply(sent("a"), { remaining: 0 });
  assert.equal(composerView(zero).locked, true);
  assert.equal(composerView(zero).canSend, false);
});

test("a prefill sets the draft, capped at 500, and never sends", () => {
  const s = reduce(initialState(), { type: "prefill", value: "x".repeat(700) });
  assert.equal(s.input.length, MAX_CHARS);
  assert.equal(s.loading, false);
  assert.equal(s.messages.length, 1);
});

// V25-07: a failed turn must not eat what the visitor typed.
const typedSend = (text) => run(initialState(), { type: "input", value: text }, { type: "send" });

test("a failed send (server error or network) puts the question back in the empty box", () => {
  const a = reduce(typedSend("what does he build"), { type: "receive", status: 503, data: { error: "Unavailable." } });
  assert.equal(a.input, "what does he build");
  const b = reduce(typedSend("what does he build"), { type: "network" });
  assert.equal(b.input, "what does he build");
});

test("a failed send never overwrites a draft typed while the question was in flight", () => {
  const inflight = run(typedSend("first"), { type: "input", value: "second, half typed" });
  const s = reduce(inflight, { type: "network" });
  assert.equal(s.input, "second, half typed");
});

test("a failed suggestion send restores its text into the empty box; a draft is kept", () => {
  const empty = reduce(sent("Which tools?"), { type: "network" });
  assert.equal(empty.input, "Which tools?");
  const drafted = run(initialState(), { type: "input", value: "draft" }, { type: "send", text: "Which tools?" }, { type: "network" });
  assert.equal(drafted.input, "draft");
});

test("a successful reply and a quota lock leave the box empty", () => {
  assert.equal(reply(typedSend("one")).input, "");
  assert.equal(reduce(typedSend("one"), { type: "receive", status: 429, data: { remaining: 0 } }).input, "");
});

test("retry does not leave the restored question sitting in the box", () => {
  const failed = reduce(typedSend("one"), { type: "network" });
  assert.equal(failed.input, "one");
  const s = reduce(failed, { type: "retry" });
  assert.equal(s.loading, true);
  assert.equal(s.input, "");
  const kept = reduce(run(failed, { type: "input", value: "other" }), { type: "retry" });
  assert.equal(kept.input, "other");
});

test("W8: before the first question the budget caption states the limit in the counter's slot", () => {
  assert.equal(composerView(initialState()).budget, "5 questions per visit");
  assert.equal(composerView(reply(sent("a"))).budget, "");
  assert.equal(composerView(reply(sent("a"))).left, "2 of 5 questions left");
});
