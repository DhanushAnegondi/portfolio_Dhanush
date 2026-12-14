import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRequest, postChat } from "../../lib/chat-ui/request.js";

const enc = new TextEncoder();
const Q = { id: 1, role: "user", content: "one" };
const lines = (...evs) => evs.map((e) => JSON.stringify(e) + "\n").join("");
const ndjson = (text, { status = 200, chunk = 7 } = {}) => {
  const bytes = enc.encode(text);
  const parts = [];
  for (let i = 0; i < bytes.length; i += chunk) parts.push(bytes.slice(i, i + chunk));
  return {
    status,
    headers: new Headers({ "content-type": "application/x-ndjson; charset=utf-8" }),
    body: new ReadableStream({ start(c) { parts.forEach((p) => c.enqueue(p)); c.close(); } }),
    json: async () => { throw new Error("body is a stream"); },
  };
};

test("the request asks for NDJSON and still posts JSON", () => {
  const req = buildRequest([Q]);
  assert.equal(req.headers.accept, "application/x-ndjson");
  assert.equal(req.headers["Content-Type"], "application/json");
});

test("an NDJSON reply: stage and sources events reach onEvent, done becomes status 200 plus data", async () => {
  const body = lines(
    { type: "stage", stage: "read" },
    { type: "stage", stage: "search", passages: 142 },
    { type: "sources", items: [{ slug: "a", title: "Current role", role: "Senior Data Engineer" }] },
    { type: "stage", stage: "write" },
    { type: "stage", stage: "verify" },
    { type: "done", reply: "Hello.", suggestions: ["Next?"], sig: "v1.s", remaining: 4, sources: [{ slug: "a", title: "Current role", role: "r" }] },
  );
  const seen = [];
  const res = await postChat([Q], async () => ndjson(body), (e) => seen.push(e));
  assert.deepEqual(seen.map((e) => e.type + (e.stage ? ":" + e.stage : "")), ["stage:read", "stage:search", "sources", "stage:write", "stage:verify"]);
  assert.equal(seen[1].passages, 142);
  assert.equal(res.status, 200);
  assert.equal(res.data.reply, "Hello.");
  assert.equal(res.data.sig, "v1.s");
  assert.equal(res.data.remaining, 4);
  assert.deepEqual(res.data.suggestions, ["Next?"]);
  assert.equal(res.data.sources[0].title, "Current role");
});

test("an out-of-scope stream goes read then done with no search event", async () => {
  const seen = [];
  const res = await postChat([Q], async () => ndjson(lines({ type: "stage", stage: "read" }, { type: "done", reply: "Out of scope.", suggestions: [], sig: "v1.x", remaining: 3, sources: [] })), (e) => seen.push(e.stage));
  assert.deepEqual(seen, ["read"]);
  assert.equal(res.data.reply, "Out of scope.");
});

test("an error event after the stream began maps to its status and the fixed text", async () => {
  const res = await postChat([Q], async () => ndjson(lines({ type: "stage", stage: "read" }, { type: "error", status: 503, error: "Unavailable." })), () => {});
  assert.deepEqual(res, { status: 503, data: { error: "Unavailable." } });
});

test("a stream that ends with no done or error is a failed request (status 0)", async () => {
  const res = await postChat([Q], async () => ndjson(lines({ type: "stage", stage: "read" })), () => {});
  assert.deepEqual(res, { status: 0, data: null });
});

test("a read error mid-stream is status 0, not a throw", async () => {
  const broken = {
    status: 200,
    headers: new Headers({ "content-type": "application/x-ndjson" }),
    body: new ReadableStream({ start(c) { c.enqueue(enc.encode('{"type":"stage","stage":"read"}\n')); c.error(new TypeError("network")); } }),
  };
  assert.deepEqual(await postChat([Q], async () => broken, () => {}), { status: 0, data: null });
});

test("a pre-stream refusal (JSON, 429) falls back to today's JSON handling and calls no onEvent", async () => {
  const refusal = { status: 429, headers: new Headers({ "content-type": "application/json" }), json: async () => ({ error: "Used up.", remaining: 0 }) };
  const seen = [];
  const res = await postChat([Q], async () => refusal, (e) => seen.push(e));
  assert.deepEqual(res, { status: 429, data: { error: "Used up.", remaining: 0 } });
  assert.deepEqual(seen, []);
});

test("an older server's JSON 200 reply still works, with or without an onEvent", async () => {
  const old = { status: 200, headers: new Headers({ "content-type": "application/json" }), json: async () => ({ reply: "ok", sig: "v1.s", remaining: 2, suggestions: [] }) };
  assert.equal((await postChat([Q], async () => old)).data.reply, "ok");
  const plain = { status: 200, json: async () => ({ reply: "ok2" }) }; // no headers object at all
  assert.equal((await postChat([Q], async () => plain, () => {})).data.reply, "ok2");
});
