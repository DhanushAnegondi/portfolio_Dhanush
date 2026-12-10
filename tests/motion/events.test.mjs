// V9a: events contract. Names are the PLAN/ticket literals; modal events drive Lenis stop/start.
import { test } from "node:test";
import assert from "node:assert/strict";
import { EVENTS, emit, bindModalScroll } from "../../lib/nav/events.js";

test("event names", () => {
  assert.deepEqual(EVENTS, {
    ASSISTANT_OPEN: "assistant:open",
    PALETTE_OPEN: "palette:open",
    CHAT_FOCUS: "chat:focus",
    MODAL_OPEN: "modal:open",
    MODAL_CLOSE: "modal:close",
    THEME_CHANGE: "theme-change",
  });
});

test("emit dispatches a bubbling CustomEvent with detail", () => {
  const t = new EventTarget();
  let got;
  t.addEventListener("assistant:open", (e) => (got = e));
  emit(t, EVENTS.ASSISTANT_OPEN, { project: "p1" });
  assert.equal(got.type, "assistant:open");
  assert.deepEqual(got.detail, { project: "p1" });
  assert.equal(got.bubbles, true);
});

function lenisRig() {
  const calls = [];
  const lenis = { stop: () => calls.push("stop"), start: () => calls.push("start") };
  const t = new EventTarget();
  let current = lenis;
  const unbind = bindModalScroll(t, () => current);
  return { calls, t, unbind, setLenis: (l) => (current = l) };
}

test("modal:open stops Lenis, modal:close starts it", () => {
  const r = lenisRig();
  emit(r.t, "modal:open");
  emit(r.t, "modal:close");
  assert.deepEqual(r.calls, ["stop", "start"]);
});

test("nested modals: Lenis restarts only when the last one closes", () => {
  const r = lenisRig();
  emit(r.t, "modal:open");
  emit(r.t, "modal:open");
  emit(r.t, "modal:close");
  assert.deepEqual(r.calls, ["stop"]);
  emit(r.t, "modal:close");
  assert.deepEqual(r.calls, ["stop", "start"]);
});

test("stray modal:close does not start Lenis or go negative", () => {
  const r = lenisRig();
  emit(r.t, "modal:close");
  assert.deepEqual(r.calls, []);
  emit(r.t, "modal:open");
  assert.deepEqual(r.calls, ["stop"]);
});

test("no Lenis (reduced motion, not loaded yet): events are safe", () => {
  const r = lenisRig();
  r.setLenis(null);
  emit(r.t, "modal:open");
  emit(r.t, "modal:close");
  assert.deepEqual(r.calls, []);
});

test("unbind removes the listeners", () => {
  const r = lenisRig();
  r.unbind();
  emit(r.t, "modal:open");
  assert.deepEqual(r.calls, []);
});
