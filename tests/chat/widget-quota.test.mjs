import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_CHARS, QUESTIONS, COUNTER_NEAR, remainingLabel, canSend, counterLive, applyResponse, makeHint, readHint,
} from "../../lib/chat/widgetState.js";
import { QUOTA_TEXT, EMAIL } from "../../lib/chat/widgetState.js";
// config.js is imported by this test only: the client module must not import it (it carries server-side names).
import { QUOTA_REPLY, RATE_LIMITED_REPLY, OUT_OF_SCOPE_REPLY, BUSY_REPLY, MAX_USER_CHARS, MAX_TURNS } from "../../lib/chat/config.js";
import { QUOTA } from "../../lib/chat/quota.js";

test("constants", () => {
  assert.equal(MAX_CHARS, 500);
  assert.equal(QUESTIONS, 3);
  assert.equal(COUNTER_NEAR, 450);
});

test("remainingLabel: plural, singular, zero, unknown", () => {
  assert.equal(remainingLabel(3), "3 of 3 questions left");
  assert.equal(remainingLabel(2), "2 of 3 questions left");
  assert.equal(remainingLabel(1), "1 question left");
  assert.equal(remainingLabel(0), "No questions left");
  assert.equal(remainingLabel(null), "");
  assert.equal(remainingLabel(7), "");
});

test("canSend: empty, whitespace, at cap, over cap, loading, quota zero", () => {
  const ok = { text: "hi", loading: false, remaining: 2 };
  assert.equal(canSend(ok), true);
  assert.equal(canSend({ ...ok, remaining: null }), true);
  assert.equal(canSend({ ...ok, text: "" }), false);
  assert.equal(canSend({ ...ok, text: "   " }), false);
  assert.equal(canSend({ ...ok, text: "x".repeat(500) }), true);
  assert.equal(canSend({ ...ok, text: "x".repeat(501) }), false);
  assert.equal(canSend({ ...ok, loading: true }), false);
  assert.equal(canSend({ ...ok, remaining: 0 }), false);
});

test("counterLive only near the cap", () => {
  assert.equal(counterLive(0), false);
  assert.equal(counterLive(449), false);
  assert.equal(counterLive(450), true);
  assert.equal(counterLive(500), true);
});

test("applyResponse 200 -> reply with sig and remaining", () => {
  const s = applyResponse(200, { reply: "R", suggestions: ["a"], sig: "v1.x", remaining: 2 });
  assert.deepEqual(s, { kind: "reply", reply: "R", suggestions: ["a"], sig: "v1.x", remaining: 2 });
});

test("applyResponse 200 tolerates a missing sig / bad remaining (never invents either)", () => {
  const s = applyResponse(200, { reply: "R", remaining: 9 });
  assert.equal(s.kind, "reply");
  assert.equal(s.sig, undefined);
  assert.equal(s.remaining, null);
  assert.deepEqual(s.suggestions, []);
});

test("applyResponse 200 without a reply string is an error", () => {
  assert.equal(applyResponse(200, {}).kind, "error");
  assert.equal(applyResponse(200, null).kind, "error");
});

test("applyResponse 429 with remaining 0 -> quota state using the body text", () => {
  const s = applyResponse(429, { error: "Used all three.", remaining: 0 });
  assert.deepEqual(s, { kind: "quota", text: "Used all three.", remaining: 0 });
});

test("applyResponse 429 quota without body text falls back to the local quota text", () => {
  const s = applyResponse(429, { remaining: 0 });
  assert.equal(s.kind, "quota");
  assert.match(s.text, /3 questions/);
  assert.match(s.text, /dhanushchandra\.raju@outlook\.com/);
});

test("applyResponse other 429 -> busy, input stays open", () => {
  const s = applyResponse(429, { error: "Slow down." });
  assert.equal(s.kind, "busy");
  assert.equal(s.text, "Slow down.");
  const t = applyResponse(429, null);
  assert.equal(t.kind, "busy");
  assert.match(t.text, /Too many questions in a short time/);
});

test("applyResponse 400 'could not be verified' -> unverified (offers a new conversation)", () => {
  const s = applyResponse(400, { error: "That conversation could not be verified. Please start a new one." });
  assert.equal(s.kind, "unverified");
  assert.match(s.text, /could not be verified/);
});

test("applyResponse other 400 / 500 / non-JSON -> plain error", () => {
  assert.equal(applyResponse(400, { error: "Bad request." }).kind, "error");
  const s = applyResponse(502, null);
  assert.equal(s.kind, "error");
  assert.equal(s.text, "Something went wrong. Please try again.");
});

test("hint: a fresh 0 locks; a fresh non-zero never grants anything; stale or junk is ignored", () => {
  const now = 1_000_000;
  assert.equal(readHint(makeHint(0, null, now), now + 1000), 0);
  assert.equal(readHint(makeHint(2, null, now), now + 1000), 2);
  assert.equal(readHint(makeHint(0, null, now), now + 86_400_001), null);
  for (const junk of [null, "", "x", "{}", '{"remaining":-1,"at":1}', '{"remaining":4,"at":1}', '{"remaining":0}']) {
    assert.equal(readHint(junk, now), null, String(junk));
  }
});

test("hint keeps the first timestamp of the window so it expires with the server's window", () => {
  const first = makeHint(2, null, 1000);
  const second = makeHint(1, first, 5000);
  assert.equal(JSON.parse(second).at, 1000);
  const afterWindow = makeHint(2, first, 1000 + 86_400_001);
  assert.equal(JSON.parse(afterWindow).at, 1000 + 86_400_001);
});

// HB-fix: widgetState.js repeats server values because the client bundle must not import config.js. Nothing else keeps
// the two copies equal, so these pins fail the day one of them changes.
test("the widget copies equal the server values: texts, caps and question count", () => {
  assert.equal(QUOTA_TEXT, QUOTA_REPLY);
  assert.equal(MAX_CHARS, MAX_USER_CHARS);
  assert.equal(QUESTIONS, MAX_TURNS);
  assert.equal(QUESTIONS, QUOTA.perVisitor);
  // BUSY_TEXT is not exported: it is what applyResponse shows for a 429 that is not the quota and carries no error text
  const busy = applyResponse(429, {});
  assert.equal(busy.kind, "busy");
  assert.equal(busy.text, RATE_LIMITED_REPLY);
  const quota = applyResponse(429, { remaining: 0 });
  assert.equal(quota.kind, "quota");
  assert.equal(quota.text, QUOTA_REPLY);
});

test("the widget email is the address in every fixed server reply", () => {
  for (const r of [QUOTA_REPLY, RATE_LIMITED_REPLY, OUT_OF_SCOPE_REPLY, BUSY_REPLY]) assert.ok(r.includes(EMAIL), r.slice(0, 40));
});
