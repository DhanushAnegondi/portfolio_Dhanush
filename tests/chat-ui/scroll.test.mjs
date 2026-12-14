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
