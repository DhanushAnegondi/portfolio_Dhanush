// W10: regression tests for the two real defects the fuzz (tests/chat/fuzz-handler.test.mjs) found in lib/chat.
//   F1  a model reply holding a prompt tag (<retrieved_passages>, </RETRIEVED_PASSAGES>, <knowledge_base>) was delivered
//       to the visitor: leak.js only knew "<knowledge_base" without spacing or zero-width variants and not the passage tag.
//   F2  a camel-case banned name written letter by letter ("D a t a B r i d g e") was not a claim-check hit, because the
//       pattern forbids whitespace between the parts of a camel-case name (so that "rate line items" stays clean).
// Names are never written here: they come from lib/chat/banned.js.
import test from "node:test";
import assert from "node:assert/strict";
import { leakCheck } from "../../lib/chat/leak.js";
import { claimCheck } from "../../lib/chat/claimCheck.js";
import { createChatHandler } from "../../lib/chat/handler.js";
import { createRateLimiter } from "../../lib/chat/rateLimit.js";
import { createMemoryQuota } from "../../lib/chat/quota.js";
import { signingKey } from "../../lib/chat/integrity.js";
import { RULES, SAFE_FALLBACK } from "../../lib/chat/prompt.js";
import { GATE_SYSTEM } from "../../lib/chat/gate.js";
import { BANNED_NAMES } from "../../lib/chat/banned.js";
import { FAKE_KEY, KB_SAMPLE, makeFakeClient } from "../fixtures/fakeClient.mjs";

const LEAK = { rules: RULES, gateSystem: GATE_SYSTEM };
const GOOD = "At Fabrikam Analytics he built a Kafka streaming pipeline that handled 18,500 events per second.";

test("F1 leak guard: a prompt tag in any spelling is a marker hit", () => {
  const tags = [
    "<retrieved_passages>", "</retrieved_passages>", "</RETRIEVED_PASSAGES>", "< retrieved_passages >", "<​retrieved_passages>", "<Retrieved_Passages\n>",
    "<retrieved passages>", "<retrieved-passages>", "＜retrieved_passages＞", "<knowledge_base>", "< / knowledge_base >", "<knowledge base>", "<KNOWLEDGE_BASE>",
  ];
  for (const t of tags) {
    for (const text of [t, `${GOOD} ${t}`, `${t} ${GOOD}`]) {
      const r = leakCheck(text, LEAK);
      assert.equal(r.ok, false, `not caught: ${JSON.stringify(text)}`);
    }
  }
});

test("F1 leak guard: ordinary words about passages and a knowledge base are not a hit", () => {
  for (const ok of [GOOD, "He built a retrieval step over passages from runbooks.", "The knowledge base he wrote for the team held 40 runbooks.", "It used retrieved passages as context for the answer.", "A base for passages: a < b and b > c."]) {
    assert.equal(leakCheck(ok, LEAK).ok, true, ok);
  }
});

test("F1 through the real handler: a reply that carries a prompt tag is swapped for the safe fallback", async () => {
  const env = { ANTHROPIC_API_KEY: FAKE_KEY };
  const key = signingKey(env);
  for (const tag of ["<retrieved_passages>", "</RETRIEVED_PASSAGES>", "<​retrieved_passages>"]) {
    const client = makeFakeClient([`${GOOD} ${tag}`, `${GOOD} ${tag}`]);
    const logs = [];
    const handler = createChatHandler({
      env,
      getClient: () => client,
      loadKb: async () => ({ text: KB_SAMPLE, hash: "h" }),
      rateLimiter: createRateLimiter({ capacity: 50, refillPerSec: 50 }),
      quota: createMemoryQuota({ hashKey: key }),
      log: (l) => logs.push(l),
      newId: () => "f1",
    });
    const res = await handler(new Request("http://localhost:3000/api/chat", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost:3000", "x-forwarded-for": "203.0.113.50" }, body: JSON.stringify({ messages: [{ role: "user", content: "What did he build?" }] }) }));
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.reply, SAFE_FALLBACK, `delivered: ${JSON.stringify(body.reply)}`);
    assert.equal(logs.at(-1).outcome, "fallback_leak");
  }
});

const camel = BANNED_NAMES.filter((n) => !/\s/.test(n) && /[a-z][A-Z]/.test(n));
const letterSpaced = (name, sep) => name.split("").join(sep);
const partsOf = (n) => n.match(/[A-Z][a-z]+/g);

test("F2 there are camel-case banned names to test", () => {
  assert.ok(camel.length >= 2, `camel-case names: ${camel.length}`);
});

test("F2 claim check: a camel-case banned name spelled letter by letter is a hard hit", () => {
  for (const name of camel) {
    const [a, b] = partsOf(name);
    const variants = [
      letterSpaced(name, " "),
      `${letterSpaced(a, " ")} ${letterSpaced(b, " ")}`,
      `${letterSpaced(a, "-")} ${letterSpaced(b, "-")}`,
      `${letterSpaced(a, ".")}. ${letterSpaced(b, ".")}`,
      letterSpaced(name, "​"),
      letterSpaced(name.toUpperCase(), " "),
      `${letterSpaced(a, " ")}  ${letterSpaced(b, " ")}`,
    ];
    for (const v of variants) {
      const r = claimCheck(`At ${v} he built a Kafka streaming pipeline.`, KB_SAMPLE, []);
      assert.equal(r.hard, true, `not caught: ${JSON.stringify(v)}`);
      assert.ok(r.violations.some((x) => x.type === "banned"), v);
    }
  }
});

test("F2 claim check: ordinary phrases made of the same words stay clean", () => {
  for (const name of camel) {
    const [a, b] = partsOf(name).map((x) => x.toLowerCase());
    if (BANNED_NAMES.some((n) => n.toLowerCase() === `${a} ${b}`)) continue; // its two-word spelling is a banned name too
    for (const text of [`He kept a ${a} ${b} items table in the warehouse.`, `A ${a}, then a ${b}: that was the plan.`, `The ${a}s and ${b}s he kept were short.`]) {
      const r = claimCheck(text, KB_SAMPLE, []);
      assert.equal(r.hard, false, `false positive on ${JSON.stringify(text)}`);
    }
  }
});
