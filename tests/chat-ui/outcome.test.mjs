import { test } from "node:test";
import assert from "node:assert/strict";
import { describeOutcome, NETWORK_TEXT } from "../../lib/chat-ui/outcome.js";
import { EMAIL, QUOTA_TEXT } from "../../lib/chat/widgetState.js";

test("200 with a reply maps to a reply carrying sig, remaining and suggestions", () => {
  const o = describeOutcome(200, { reply: "Hello.", suggestions: ["a?"], sig: "v1.abc", remaining: 2 });
  assert.equal(o.kind, "reply");
  assert.equal(o.reply, "Hello.");
  assert.equal(o.sig, "v1.abc");
  assert.equal(o.remaining, 2);
  assert.deepEqual(o.suggestions, ["a?"]);
});

test("200 without a reply string is an error, not an empty answer", () => {
  for (const data of [null, {}, { reply: 5 }]) {
    const o = describeOutcome(200, data);
    assert.equal(o.kind, "error");
    assert.equal(o.retryable, true);
    assert.ok(o.text.length > 0);
  }
});

test("429 with remaining 0 is the quota state: locked, server text kept, email shown, no retry", () => {
  const o = describeOutcome(429, { error: QUOTA_TEXT, remaining: 0 });
  assert.equal(o.kind, "quota");
  assert.equal(o.remaining, 0);
  assert.equal(o.text, QUOTA_TEXT);
  assert.equal(o.retryable, false);
});

test("429 with remaining 0 and no text falls back to the quota text", () => {
  assert.equal(describeOutcome(429, { remaining: 0 }).text, QUOTA_TEXT);
});

test("any other 429 is the busy state: points to email, can retry, not locked", () => {
  const o = describeOutcome(429, { error: "slow down" });
  assert.equal(o.kind, "busy");
  assert.equal(o.email, true);
  assert.equal(o.retryable, true);
  assert.equal(o.remaining, undefined);
  assert.equal(describeOutcome(429, null).text.includes(EMAIL), true);
});

test("a 400 'could not be verified' offers a new conversation, not a retry", () => {
  const o = describeOutcome(400, { error: "The conversation could not be verified." });
  assert.equal(o.kind, "unverified");
  assert.equal(o.retryable, false);
  assert.equal(o.newConversation, true);
});

test("503 and other server errors show the server's plain message and can retry", () => {
  const o = describeOutcome(503, { error: "The assistant is unavailable right now." });
  assert.equal(o.kind, "error");
  assert.equal(o.text, "The assistant is unavailable right now.");
  assert.equal(o.retryable, true);
  assert.equal(o.email, false);
});

test("a non-JSON error body gets the generic text", () => {
  assert.equal(describeOutcome(500, null).text, "Something went wrong. Please try again.");
  assert.equal(describeOutcome(413, undefined).kind, "error");
});

test("a network failure says it is the connection and can retry", () => {
  const o = describeOutcome(0, null);
  assert.equal(o.text, NETWORK_TEXT);
  assert.match(NETWORK_TEXT, /connection/i);
  assert.equal(o.kind, "error");
  assert.equal(o.retryable, true);
});

test("an error text never carries a key-like string even if the server body did (display text is the error field only)", () => {
  const o = describeOutcome(500, { error: "boom", debug: "sk-ant-api03-SECRET" });
  assert.equal(JSON.stringify(o).includes("sk-ant"), false);
});
