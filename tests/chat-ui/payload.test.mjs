import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRequest, postChat } from "../../lib/chat-ui/request.js";
import { validateMessages } from "../../lib/chat/guards.js";
import { signTranscript } from "../../lib/chat/integrity.js";

// Same shape as tests/chat/widget-payload.test.mjs: real sigs from the server's signer, checked by the server's validator.
const KEY = Buffer.alloc(32, 7);
const valid = (msgs) => validateMessages({ messages: msgs }, { key: KEY }).ok;
const bodyOf = (req) => JSON.parse(req.body).messages;

const GREETING = { id: 0, role: "assistant", content: "Hi, greeting." };
const q1 = { id: 1, role: "user", content: "one" };
const sig1 = signTranscript(KEY, [{ role: "user", content: "one" }, { role: "assistant", content: "r1" }]);
const r1 = { id: 2, role: "assistant", content: "r1", sig: sig1, kind: "reply" };
const q2 = { id: 3, role: "user", content: "two", sig: "v1.evil" };

test("buildRequest posts JSON built through toApiMessages: greeting dropped, ui fields stripped", () => {
  const req = buildRequest([GREETING, q1, r1, q2]);
  assert.equal(req.method, "POST");
  assert.equal(req.headers["Content-Type"], "application/json");
  const m = bodyOf(req);
  assert.deepEqual(m.map((x) => x.role), ["user", "assistant", "user"]);
  assert.deepEqual(Object.keys(m[0]).sort(), ["content", "role"]);
  assert.deepEqual(Object.keys(m[1]).sort(), ["content", "role", "sig"]);
  assert.deepEqual(Object.keys(m[2]).sort(), ["content", "role"]);
});

test("sig is kept on the assistant turn and dropped from a user turn that carried one", () => {
  const m = bodyOf(buildRequest([GREETING, q1, r1, q2]));
  assert.equal(m[1].sig, sig1);
  assert.equal("sig" in m[2], false);
});

test("the body only holds a messages array (no ui state, ids or kinds)", () => {
  const body = JSON.parse(buildRequest([GREETING, q1, r1, q2]).body);
  assert.deepEqual(Object.keys(body), ["messages"]);
  assert.equal(JSON.stringify(body).includes('"id"'), false);
  assert.equal(JSON.stringify(body).includes('"kind"'), false);
});

test("the body passes the server's validateMessages with real sigs", () => {
  assert.equal(valid(bodyOf(buildRequest([GREETING, q1, r1, q2]))), true);
});

test("a failed question and its error line are not sent, so the next send still alternates", () => {
  const failed = { id: 3, role: "user", content: "two", failed: true };
  const err = { id: 4, role: "assistant", kind: "error", content: "Something went wrong." };
  const q3 = { id: 5, role: "user", content: "three" };
  const m = bodyOf(buildRequest([GREETING, q1, r1, failed, err, q3]));
  assert.deepEqual(m.map((x) => x.content), ["one", "r1", "three"]);
  assert.equal(valid(m), true);
});

test("an unsigned assistant turn is not sent as a raw turn", () => {
  const unsigned = { id: 2, role: "assistant", content: "no sig" };
  const m = bodyOf(buildRequest([GREETING, q1, unsigned, { id: 3, role: "user", content: "next" }]));
  assert.deepEqual(m, [{ role: "user", content: "next" }]);
});

test("postChat calls /api/chat once with the built request and returns status and parsed body", async () => {
  const calls = [];
  const fake = async (url, init) => {
    calls.push([url, init]);
    return { status: 200, json: async () => ({ reply: "ok", sig: "v1.s", remaining: 2, suggestions: [] }) };
  };
  const res = await postChat([GREETING, q1], fake);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "/api/chat");
  assert.deepEqual(bodyOf(calls[0][1]), [{ role: "user", content: "one" }]);
  assert.equal(res.status, 200);
  assert.equal(res.data.reply, "ok");
});

test("postChat returns data null for a non-JSON body and status 0 on a network error", async () => {
  const bad = async () => ({ status: 502, json: async () => { throw new Error("not json"); } });
  assert.deepEqual(await postChat([q1], bad), { status: 502, data: null });
  const down = async () => { throw new TypeError("fetch failed"); };
  assert.deepEqual(await postChat([q1], down), { status: 0, data: null });
});
