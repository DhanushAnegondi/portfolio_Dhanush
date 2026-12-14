import { test } from "node:test";
import assert from "node:assert/strict";
import { scrollPlan } from "../../lib/chat-ui/scroll.js";

test("while steps stream, follow the bottom", () => {
  assert.deepEqual(scrollPlan({ loading: true, lastRole: "user", offsetTop: 900, reduced: false }), { mode: "bottom" });
});

test("a reply that just arrived scrolls to the top of its turn, 12px above it", () => {
  assert.deepEqual(scrollPlan({ loading: false, lastRole: "assistant", offsetTop: 900, reduced: false }), { mode: "turn", top: 888, smooth: true });
});

test("the turn offset never goes negative", () => {
  assert.equal(scrollPlan({ loading: false, lastRole: "assistant", offsetTop: 5, reduced: false }).top, 0);
});

test("reduced motion never asks for a smooth scroll", () => {
  assert.equal(scrollPlan({ loading: false, lastRole: "assistant", offsetTop: 900, reduced: true }).smooth, false);
});

test("an empty log or a trailing user turn goes to the bottom", () => {
  assert.deepEqual(scrollPlan({ loading: false, lastRole: "user", offsetTop: 0, reduced: false }), { mode: "bottom" });
  assert.deepEqual(scrollPlan({ loading: false, lastRole: null, offsetTop: 0, reduced: false }), { mode: "bottom" });
});

// W8: keep the visitor's question anchored when it and the top of the answer fit the viewport together.
const arrived = { loading: false, lastRole: "assistant", reduced: false };

test("question and answer top fit the viewport: scroll to the question turn, 12px above it", () => {
  assert.deepEqual(
    scrollPlan({ ...arrived, offsetTop: 900, questionTop: 800, viewport: 400 }),
    { mode: "turn", top: 788, smooth: true },
  );
});

test("the question is too far above for both to fit: scroll to the answer top as before", () => {
  // 900 - 400 = 500 of question and gap, plus the 48px peek of the answer, is over a 400px viewport
  assert.deepEqual(
    scrollPlan({ ...arrived, offsetTop: 900, questionTop: 400, viewport: 400 }),
    { mode: "turn", top: 888, smooth: true },
  );
});

test("the fit boundary: question-to-answer distance plus the 48px peek equals the viewport still fits", () => {
  assert.equal(scrollPlan({ ...arrived, offsetTop: 1000, questionTop: 648, viewport: 400 }).top, 636);
  assert.equal(scrollPlan({ ...arrived, offsetTop: 1000, questionTop: 647, viewport: 400 }).top, 988);
});

test("no question offset known: answer top, never NaN", () => {
  assert.equal(scrollPlan({ ...arrived, offsetTop: 900 }).top, 888);
  assert.equal(scrollPlan({ ...arrived, offsetTop: 900, questionTop: 800 }).top, 888);
});

test("a question at the very top never gives a negative scroll", () => {
  assert.equal(scrollPlan({ ...arrived, offsetTop: 100, questionTop: 4, viewport: 400 }).top, 0);
});
