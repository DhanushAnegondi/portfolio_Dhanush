// T4j: (1) bridge drop order keeps the transfer sentence and the transfer names the shared concept;
// (2) a can't-confirm answer ends with one short email pointer. Offline: these are checks on the rules text.
import test from "node:test";
import assert from "node:assert/strict";
import { RULES, buildRewriteMessage } from "../../lib/chat/prompt.js";
import { MAX_WORDS } from "../../lib/chat/config.js";

const rule = (n) => RULES.split(/\n\n/).find((p) => p.startsWith(`${n}.`));
const flat = (s) => s.replace(/\s+/g, " ");
const r6 = flat(rule(6));
const r9 = flat(rule(9));

test("rule 6 drop order: extra detail first, then evidence to one clause; never the denial, the evidence or the transfer", () => {
  assert.match(r6, /60-word target, first drop a second figure or extra detail from the evidence, then shorten the evidence to one clause/);
  assert.match(r6, /never drop the denial, the closest evidence or the one-sentence transfer/);
  assert.doesNotMatch(RULES, /drop the transfer sentence first/i);
});

test("rule 6 keeps the shape deny, evidence, transfer, in that order", () => {
  const a = r6.indexOf("Say plainly it is not part of his production work");
  const b = r6.indexOf("closest real evidence");
  const c = r6.indexOf("what carries over");
  assert.ok(a >= 0 && b > a && c > b, `order a=${a} b=${b} c=${c}`);
});

test("the transfer sentence must name the shared concept or practice; a bare 'the concepts carry over' is not enough", () => {
  assert.match(r6, /name the shared concept or practice/i);
  assert.match(r6, /bare "the concepts carry over" is not enough/i);
  assert.doesNotMatch(r6, /The concepts carry over: </, "the old bare template is gone");
  assert.match(r6, /What carries over is <the shared concept or practice, named>/);
});

test("rule 9: a can't-confirm answer ends with one short email pointer, and only those answers", () => {
  assert.match(r9, /cannot confirm something the visitor asserted/i);
  assert.match(r9, /end with one short line pointing to his email/i);
  assert.match(r9, /only to answers that cannot confirm what the visitor asserted, not to every answer/i);
  assert.match(r9, /address is in the knowledge base contact details/i);
  assert.doesNotMatch(RULES, /[\w.+-]+@[\w-]+\.[\w.]+/, "no address is written into the rules");
});

test("the email line counts inside the target and the cap, and is a pointer, not a closing offer", () => {
  assert.match(r9, /inside the 2 to 4 sentence target and the 5-line limit/);
  assert.match(r9, /pointer, not a closing offer/);
});

test("no contradiction with rule 1's target, the hard cap, or rule 7", () => {
  const r1 = flat(rule(1));
  assert.match(r1, /Aim for 2 to 4 short sentences and under 60 words/);
  assert.equal(Number(r1.match(/at most (\d+) words in total/)[1]), MAX_WORDS);
  assert.match(r1, /at most 5 short lines/);
  assert.match(flat(rule(7)), /one polite line pointing the visitor to email him/);
  assert.match(flat(rule(7)), /answer the in-scope part and add one short line declining the rest/);
  assert.match(RULES, /Rule 6 shape|Shape \(/);
});

test("the rewrite message does not forbid the email pointer on a can't-confirm answer", () => {
  const m = buildRewriteMessage([], "draft");
  assert.match(m, /no closing offer \(a can't-confirm answer still ends with its one-line email pointer\)/i);
  assert.match(m, /cut detail, not the decline/i);
});
