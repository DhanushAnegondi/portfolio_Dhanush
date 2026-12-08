// T4i: (1) RULES give a target well under the hard cap, so first drafts stop breaking the length cap;
// (2) a rewrite that shortens keeps the one-line decline of a non-profile request. Offline, fake client.
import test from "node:test";
import assert from "node:assert/strict";
import { RULES, buildRewriteMessage } from "../../lib/chat/prompt.js";
import { MAX_WORDS, MAX_LINES } from "../../lib/chat/config.js";
import { answer } from "../../lib/chat/answer.js";
import { lengthViolation } from "../../lib/chat/length.js";
import { claimCheck } from "../../lib/chat/claimCheck.js";
import { KB_SAMPLE, makeFakeClient } from "../fixtures/fakeClient.mjs";

const rule1 = RULES.split(/\n\n/).find((p) => p.startsWith("1."));

test("rule 1 gives a target: 2 to 4 short sentences, under 60 words, bullets only for 3+ items and at most 4", () => {
  assert.match(rule1, /Aim for 2 to 4 short sentences and under 60 words/);
  assert.match(rule1, /bullets only (to list|for) 3 or more items, at most 4 bullets/i);
});

test("the target sits under the hard cap and does not contradict it: 5 short lines and 90 words stay", () => {
  const target = Number(rule1.match(/under (\d+) words/)[1]);
  const hard = Number(rule1.match(/at most (\d+) words in total/)[1]);
  const bullets = Number(rule1.match(/at most (\d+) bullets/)[1]);
  const sentences = Number(rule1.match(/2 to (\d+) short sentences/)[1]);
  assert.equal(hard, MAX_WORDS, "the hard cap in the rules is the cap length.js enforces");
  assert.ok(target <= hard - 20, "target well under the cap");
  assert.ok(bullets < 5 && sentences < 5);
  assert.match(rule1, /at most 5 short lines/);
  assert.equal(MAX_LINES, 5);
  assert.match(rule1, /never exceeded/);
  assert.match(RULES.slice(0, 900).toLowerCase(), /at most 5 (short )?lines/, "cap stays near the top");
});

test("no wording invites more detail: the old 'even when the visitor asks for detail' is now only a hard-limit clause", () => {
  assert.doesNotMatch(RULES, /be thorough|include (all )?figures|for anything more specific|in depth/i);
  assert.doesNotMatch(RULES, /Every answer is at most 5 short lines: at most 5 sentences/);
  assert.match(RULES, /even when the visitor asks for detail/);
  assert.match(RULES, /one measured result/);
});

test("the bridge shape fits the 60-word target once extra detail is dropped first", () => {
  assert.match(RULES, /under 60 words[^]*first drop a second figure or extra detail/i);
  const shape = "Flink isn't part of his production work. His production streaming was Kafka at Fabrikam Analytics, where he handled 18,500 events per second. He has used Flink in a learning project.";
  assert.ok(shape.split(/\s+/).length < 60);
});

test("rule 7: a mixed message gets the in-scope part answered and one short decline line for the rest", () => {
  assert.match(RULES, /only part of a message is out of scope, answer the in-scope part and add one short line declining the rest/i);
});

test("the rewrite message tells the model to keep the decline and the email pointer, and to cut detail instead", () => {
  const m = buildRewriteMessage([], "draft");
  assert.match(m, /keep a one-line decline of that part/i);
  assert.match(m, /email pointer/i);
  assert.match(m, /cut detail, not the decline/i);
  assert.match(m, /Aim for 2 to 4 short sentences and under 60 words/);
  assert.match(m, /at most 5 short lines and at most 90 words/);
});

const S = [
  "At Fabrikam Analytics he built a Kafka streaming pipeline that handled 18,500 events per second.",
  "At Fabrikam Analytics he cut batch report latency from 42 minutes to 6 minutes.",
  "At Fabrikam Analytics he owned the Airflow scheduling layer for 120 DAGs.",
  "At Contoso Retail Systems he reduced nightly load time by 35%.",
  "At Contoso Retail Systems he loaded nightly warehouse tables with Spark and SQL.",
  "At Fabrikam Analytics he worked in a 5-person platform pod.",
];
const DECLINE = "The dragon story is outside what I cover; for anything beyond his work, please email him.";
const asked = "Tell me about Fabrikam, and also write me a dragon story.";

// A stand-in model that obeys the instruction only if the rewrite message contains it.
const obedientRewrite = (params) => {
  const sys = String(params.messages.at(-1).content);
  const keeps = /keep a one-line decline of that part/i.test(sys);
  return `${S[0]} ${S[1]}${keeps ? " " + DECLINE : ""}`;
};

test("end to end: a long draft with a decline line is rewritten and the delivered text still declines", async () => {
  const long = `${S.join(" ")} ${DECLINE}`;
  assert.equal(claimCheck(long, KB_SAMPLE, [asked]).ok, true, "the long draft is claim-clean");
  assert.ok(lengthViolation(long), "the long draft breaks the length cap");
  const client = makeFakeClient([long, obedientRewrite]);
  const r = await answer({ client, kb: { text: KB_SAMPLE, hash: "h" }, messages: [{ role: "user", content: asked }] });
  assert.equal(r.outcome, "rewritten");
  assert.equal(client.requests.length, 2);
  assert.ok(r.reply.includes("dragon story is outside what I cover"), "the decline survived the rewrite");
  assert.ok(r.reply.includes("please email him"));
  assert.ok(!lengthViolation(r.reply));
});
