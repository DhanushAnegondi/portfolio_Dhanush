import { test } from "node:test";
import assert from "node:assert/strict";
import { toApiMessages } from "../../lib/chat/payload.js";
import { validateMessages } from "../../lib/chat/guards.js";

const GREETING = { role: "assistant", content: "Hi! I'm the greeting." };
const u = (content, extra = {}) => ({ role: "user", content, ...extra });
const a = (content, extra = {}) => ({ role: "assistant", content, ...extra });

test("the UI greeting is dropped and the first message is the visitor's", () => {
  const out = toApiMessages([GREETING, u("hi")]);
  assert.deepEqual(out, [{ role: "user", content: "hi" }]);
  assert.equal(validateMessages({ messages: out }).ok, true);
});

test("a multi-turn history alternates and passes validateMessages", () => {
  const out = toApiMessages([GREETING, u("one"), a("r1"), u("two")]);
  assert.deepEqual(out.map((m) => m.role), ["user", "assistant", "user"]);
  assert.equal(validateMessages({ messages: out }).ok, true);
});

test("only role and content are forwarded", () => {
  const out = toApiMessages([GREETING, u("q"), a("r", { id: 4, kind: "reply" }), u("q2", { id: 5 })]);
  for (const m of out) assert.deepEqual(Object.keys(m).sort(), ["content", "role"]);
});

test("a failed question and its error line are dropped so the next send still alternates", () => {
  const ui = [GREETING, u("first"), a("r1"), u("second", { failed: true }), a("Too many.", { kind: "error" }), u("third")];
  const out = toApiMessages(ui);
  assert.deepEqual(out.map((m) => m.content), ["first", "r1", "third"]);
  assert.equal(validateMessages({ messages: out }).ok, true);
});

test("without dropping the greeting the history would be rejected (guards the premise)", () => {
  const raw = [GREETING, u("hi")].map(({ role, content }) => ({ role, content }));
  assert.equal(validateMessages({ messages: raw }).ok, false);
});
