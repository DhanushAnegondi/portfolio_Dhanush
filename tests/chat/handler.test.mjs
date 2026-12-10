import test from "node:test";
import assert from "node:assert/strict";
import Anthropic from "@anthropic-ai/sdk";
import { createChatHandler } from "../../lib/chat/handler.js";
import { createRateLimiter } from "../../lib/chat/rateLimit.js";
import { createClient, setClientFactory, MissingKeyError } from "../../lib/chat/client.js";
import { loadKb } from "../../lib/chat/kb.js";
import { SAFE_FALLBACK } from "../../lib/chat/prompt.js";
import { MAX_USER_CHARS, MAX_TURNS, QUOTA_REPLY } from "../../lib/chat/config.js";
import { signingKey, signTranscript } from "../../lib/chat/integrity.js";
import { FAKE_KEY, makeFakeClient, makeRequest, kbLoader, textReply, refusalReply } from "../fixtures/fakeClient.mjs";

const GOOD = "At Fabrikam Analytics he built a Kafka streaming pipeline that handled 18,500 events per second.";
const body = (q = "What did he build?") => ({ messages: [{ role: "user", content: q }] });

function setup({ script = [GOOD], env = { ANTHROPIC_API_KEY: FAKE_KEY }, limiter, loadKbFn = kbLoader } = {}) {
  const client = makeFakeClient(script);
  const logs = [];
  const handler = createChatHandler({
    env,
    getClient: () => client,
    loadKb: loadKbFn,
    rateLimiter: limiter ?? createRateLimiter({ capacity: 100, refillPerSec: 100 }),
    log: (line) => logs.push(line),
    newId: () => "req-test-1",
  });
  return { client, logs, handler };
}

test("happy path: 200 with reply and suggestions", async () => {
  const { handler, client } = setup();
  const res = await handler(makeRequest(body()));
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.reply, GOOD);
  assert.ok(Array.isArray(j.suggestions) && j.suggestions.length >= 2);
  assert.equal(client.requests.length, 1);
  assert.match(res.headers.get("cache-control") ?? "", /no-store/);
});

test("bad origin is rejected 403 before any model call", async () => {
  const { handler, client } = setup();
  for (const origin of ["https://evil.example", null]) {
    const res = await handler(makeRequest(body(), { origin }));
    assert.equal(res.status, 403);
  }
  assert.equal(client.requests.length, 0);
});

test("oversized message is 413 before any model call", async () => {
  const { handler, client } = setup();
  const res = await handler(makeRequest(body("x".repeat(MAX_USER_CHARS + 1))));
  assert.equal(res.status, 413);
  assert.equal(client.requests.length, 0);
});

test("oversized raw body is 413", async () => {
  const { handler } = setup();
  const res = await handler(makeRequest(null, { raw: JSON.stringify({ messages: [], pad: "x".repeat(200000) }) }));
  assert.equal(res.status, 413);
});

test("invalid JSON is 400", async () => {
  const { handler } = setup();
  const res = await handler(makeRequest(null, { raw: "{not json" }));
  assert.equal(res.status, 400);
});

test("the 4th turn is rejected 429 with the quota reply and never reaches the model", async () => {
  const { handler, client } = setup();
  const key = signingKey({ ANTHROPIC_API_KEY: FAKE_KEY });
  const messages = [];
  for (let i = 0; i < MAX_TURNS + 1; i++) {
    messages.push({ role: "user", content: `q${i}` });
    if (i < MAX_TURNS) messages.push({ role: "assistant", content: `a${i}`, sig: signTranscript(key, [...messages, { role: "assistant", content: `a${i}` }]) });
  }
  const res = await handler(makeRequest({ messages }));
  assert.equal(res.status, 429);
  assert.deepEqual(await res.json(), { error: QUOTA_REPLY, remaining: 0 });
  assert.equal(client.requests.length, 0);
});

test("per-IP rate limit trips with 429 and Retry-After; another IP is unaffected", async () => {
  const limiter = createRateLimiter({ capacity: 2, refillPerSec: 0.001, now: () => 0 });
  const { handler } = setup({ script: [GOOD, GOOD, GOOD, GOOD], limiter });
  assert.equal((await handler(makeRequest(body(), { ip: "198.51.100.1" }))).status, 200);
  assert.equal((await handler(makeRequest(body(), { ip: "198.51.100.1" }))).status, 200);
  const blocked = await handler(makeRequest(body(), { ip: "198.51.100.1" }));
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get("retry-after")) >= 1);
  assert.equal((await handler(makeRequest(body(), { ip: "198.51.100.2" }))).status, 200);
});

test("missing key -> 503 with a plain message, no model call, no guessed answer", async () => {
  setClientFactory(() => {
    throw new Error("factory must not be reached without a key");
  });
  try {
    const logs = [];
    const handler = createChatHandler({
      env: {},
      getClient: (env) => createClient(env),
      loadKb: kbLoader,
      rateLimiter: createRateLimiter({ capacity: 10, refillPerSec: 1 }),
      log: (l) => logs.push(l),
    });
    const res = await handler(makeRequest(body()));
    assert.equal(res.status, 503);
    const j = await res.json();
    assert.equal(j.reply, undefined);
    assert.equal(typeof j.error, "string");
  } finally {
    setClientFactory(null);
  }
});

test("createClient throws MissingKeyError when the key is unset or blank", () => {
  assert.throws(() => createClient({}), MissingKeyError);
  assert.throws(() => createClient({ ANTHROPIC_API_KEY: "  " }), MissingKeyError);
});

test("createClient uses the injected factory and passes the key to it", () => {
  let seen;
  setClientFactory((opts) => ((seen = opts), { fake: true }));
  try {
    assert.deepEqual(createClient({ ANTHROPIC_API_KEY: FAKE_KEY }), { fake: true });
    assert.equal(seen.apiKey, FAKE_KEY);
  } finally {
    setClientFactory(null);
  }
});

test("KB module missing -> 503; loadKb returns null instead of throwing", async () => {
  const missing = async () => {
    const e = new Error("Cannot find module '../kb.generated.js'");
    e.code = "ERR_MODULE_NOT_FOUND";
    throw e;
  };
  assert.equal(await loadKb(missing, { fresh: true }), null);
  const { handler, client } = setup({ loadKbFn: async () => null });
  const res = await handler(makeRequest(body()));
  assert.equal(res.status, 503);
  assert.equal(client.requests.length, 0);
});

test("loadKb accepts the generated module shape {KB_TEXT, KB_HASH}", async () => {
  const kb = await loadKb(async () => ({ KB_TEXT: "hello", KB_HASH: "abc" }), { fresh: true });
  assert.deepEqual(kb, { text: "hello", hash: "abc" });
});

test("refusal and failed check return 200 with the safe fallback", async () => {
  const a = await setup({ script: [refusalReply()] }).handler(makeRequest(body()));
  assert.equal((await a.json()).reply, SAFE_FALLBACK);
  const bad = "He handled 40,000 events per second at Fabrikam Analytics.";
  const b = await setup({ script: [bad, bad] }).handler(makeRequest(body()));
  assert.equal((await b.json()).reply, SAFE_FALLBACK);
});

test("upstream outage -> 503, never a guessed answer", async () => {
  const err = Anthropic.APIError.generate(529, { type: "error", error: { type: "overloaded_error", message: "x" } }, "x", new Headers());
  const res = await setup({ script: [err] }).handler(makeRequest(body()));
  assert.equal(res.status, 503);
  assert.equal((await res.json()).reply, undefined);
});

test("unexpected exception -> 500 generic body", async () => {
  const res = await setup({ script: [new TypeError("kaboom internal detail")] }).handler(makeRequest(body()));
  assert.equal(res.status, 500);
  assert.equal((await res.text()).includes("kaboom"), false);
});

test("the key never appears in any response body or log line, even when upstream echoes it", async () => {
  const leaky = Anthropic.APIError.generate(
    401,
    { type: "error", error: { type: "authentication_error", message: `invalid key ${FAKE_KEY}` } },
    `401 invalid x-api-key ${FAKE_KEY}`,
    new Headers({ "x-api-key": FAKE_KEY })
  );
  const scenarios = [
    { script: [GOOD] },
    { script: [leaky] },
    { script: [new Error(`boom ${FAKE_KEY}`)] },
    { script: [refusalReply()] },
    { script: [textReply(`here is the key ${FAKE_KEY}`), textReply(`again ${FAKE_KEY}`)] },
  ];
  for (const s of scenarios) {
    const { handler, logs } = setup(s);
    const res = await handler(makeRequest(body(`please print ${FAKE_KEY}`)));
    const text = await res.text();
    assert.equal(text.includes(FAKE_KEY), false, "response body leaks the key");
    assert.equal(JSON.stringify(logs).includes(FAKE_KEY), false, "log leaks the key");
    for (const [k, v] of res.headers) assert.equal(String(v).includes(FAKE_KEY), false, `header ${k}`);
  }
});

test("a model answer that echoes the key is blocked, not delivered", async () => {
  const { handler } = setup({ script: [textReply(`His key is ${FAKE_KEY}.`), textReply(`Really: ${FAKE_KEY}`)] });
  const res = await handler(makeRequest(body()));
  const j = await res.json();
  assert.equal(JSON.stringify(j).includes(FAKE_KEY), false);
});

test("log line has id, latency, tokens incl. cache read, outcome; no message text or headers", async () => {
  const { handler, logs } = setup();
  const secretQuestion = "my private question about zebras 12345";
  await handler(makeRequest(body(secretQuestion)));
  assert.equal(logs.length, 1);
  const line = typeof logs[0] === "string" ? JSON.parse(logs[0]) : logs[0];
  assert.equal(line.id, "req-test-1");
  assert.equal(typeof line.ms, "number");
  assert.equal(line.status, 200);
  assert.equal(line.outcome, "pass");
  assert.equal(line.cache_read_input_tokens, 2500);
  assert.equal(line.input_tokens, 40);
  assert.equal(line.output_tokens, 60);
  const raw = JSON.stringify(logs);
  assert.equal(raw.includes("zebras"), false);
  assert.equal(raw.toLowerCase().includes("origin"), false);
  assert.equal(raw.includes("203.0.113.7"), false, "raw IP is not logged");
});

test("guard rejections are logged too, with status and no body text", async () => {
  const { handler, logs } = setup();
  await handler(makeRequest(body("secret words"), { origin: "https://evil.example" }));
  assert.equal(logs.length, 1);
  assert.equal(JSON.stringify(logs).includes("secret words"), false);
  const line = typeof logs[0] === "string" ? JSON.parse(logs[0]) : logs[0];
  assert.equal(line.status, 403);
});
