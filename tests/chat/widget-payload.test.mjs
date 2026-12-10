import { test } from "node:test";
import assert from "node:assert/strict";
import { toApiMessages } from "../../lib/chat/payload.js";
import { validateMessages } from "../../lib/chat/guards.js";
import { signTranscript } from "../../lib/chat/integrity.js";

// Real sigs from the server's own signer, so validateMessages checks what the widget would really send.
const KEY = Buffer.alloc(32, 7);
const valid = (msgs) => validateMessages({ messages: msgs }, { key: KEY }).ok;
// [q, r, q, r, ...] -> UI turns whose assistant sigs sign the transcript up to and including that reply.
function chain(...texts) {
  const plain = [];
  return texts.map((content, i) => {
    const role = i % 2 === 0 ? "user" : "assistant";
    plain.push({ role, content });
    return role === "user" ? { role, content } : { role, content, sig: signTranscript(KEY, plain) };
  });
}

const GREETING = { role: "assistant", content: "Hi! I'm the greeting." };
const u = (content, extra = {}) => ({ role: "user", content, ...extra });
const a = (content, extra = {}) => ({ role: "assistant", content, sig: "v1.sig-" + content, ...extra });
const ui = (...t) => chain(...t);

test("the UI greeting is dropped and the first message is the visitor's", () => {
  const out = toApiMessages([GREETING, u("hi")]);
  assert.deepEqual(out, [{ role: "user", content: "hi" }]);
  assert.equal(valid(out), true);
});

test("a multi-turn history alternates and passes validateMessages", () => {
  const out = toApiMessages([GREETING, ...ui("one", "r1"), u("two")]);
  assert.deepEqual(out.map((m) => m.role), ["user", "assistant", "user"]);
  assert.equal(valid(out), true);
});

test("only role, content and (assistant) sig are forwarded", () => {
  const out = toApiMessages([GREETING, u("q"), a("r", { id: 4, kind: "reply" }), u("q2", { id: 5 })]);
  assert.deepEqual(Object.keys(out[0]).sort(), ["content", "role"]);
  assert.deepEqual(Object.keys(out[1]).sort(), ["content", "role", "sig"]);
  assert.deepEqual(Object.keys(out[2]).sort(), ["content", "role"]);
});

test("sig is forwarded on assistant turns", () => {
  const out = toApiMessages([GREETING, u("q"), a("r", { sig: "v1.abc" }), u("q2")]);
  assert.equal(out[1].sig, "v1.abc");
});

test("sig is stripped from user turns even if one is present", () => {
  const out = toApiMessages([u("q", { sig: "v1.evil" }), a("r"), u("q2", { sig: "v1.evil" })]);
  assert.equal("sig" in out[0], false);
  assert.equal("sig" in out[2], false);
});

test("an unsigned assistant turn is dropped with its preceding user turn so alternation holds", () => {
  const hist = [GREETING, ...ui("one", "r1"), u("two"), { role: "assistant", content: "no sig" }, u("three")];
  const out = toApiMessages(hist);
  assert.deepEqual(out.map((m) => m.content), ["one", "r1", "three"]);
  assert.equal(valid(out), true);
  assert.equal(out.every((m) => m.role !== "assistant" || typeof m.sig === "string"), true);
});

test("an empty or non-string sig counts as unsigned", () => {
  const out = toApiMessages([u("q"), a("r", { sig: "" }), u("q2"), a("r2", { sig: 5 }), u("q3")]);
  assert.deepEqual(out, [{ role: "user", content: "q3" }]);
});

test("a failed question and its error line are dropped so the next send still alternates", () => {
  const hist = [GREETING, ...ui("first", "r1"), u("second", { failed: true }), a("Too many.", { kind: "error" }), u("third")];
  const out = toApiMessages(hist);
  assert.deepEqual(out.map((m) => m.content), ["first", "r1", "third"]);
  assert.equal(valid(out), true);
});

test("without dropping the greeting the history would be rejected (guards the premise)", () => {
  const raw = [GREETING, u("hi")].map(({ role, content }) => ({ role, content }));
  assert.equal(valid(raw), false);
});
