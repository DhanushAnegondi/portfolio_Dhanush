// V23w: under reduced motion Lenis is absent (getLenis() null), so an open modal needs a native scroll lock.
// Expected values are hand-derived from the ticket: lock on the first open, nested opens keep it, the last
// close restores the exact inline values that were there before, and a live Lenis means no native lock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { emit, bindModalScroll } from "../../lib/nav/events.js";

const rig = (lenis, inline = {}) => {
  const t = new EventTarget();
  const root = { style: { overflowY: "", overscrollBehavior: "", ...inline } };
  const calls = [];
  const live = lenis ? { stop: () => calls.push("stop"), start: () => calls.push("start") } : null;
  const unbind = bindModalScroll(t, () => live, root);
  return { t, root, calls, unbind };
};

test("no Lenis: the first modal:open locks native scroll", () => {
  const r = rig(false);
  emit(r.t, "modal:open");
  assert.equal(r.root.style.overflowY, "hidden");
  assert.equal(r.root.style.overscrollBehavior, "contain");
});

test("no Lenis: the last modal:close restores the exact previous inline values", () => {
  const r = rig(false, { overflowY: "scroll", overscrollBehavior: "none" });
  emit(r.t, "modal:open");
  emit(r.t, "modal:close");
  assert.equal(r.root.style.overflowY, "scroll");
  assert.equal(r.root.style.overscrollBehavior, "none");
});

test("no Lenis: empty inline values come back empty", () => {
  const r = rig(false);
  emit(r.t, "modal:open");
  emit(r.t, "modal:close");
  assert.equal(r.root.style.overflowY, "");
  assert.equal(r.root.style.overscrollBehavior, "");
});

test("no Lenis: nested modals keep the lock until the last close", () => {
  const r = rig(false);
  emit(r.t, "modal:open");
  emit(r.t, "modal:open");
  emit(r.t, "modal:close");
  assert.equal(r.root.style.overflowY, "hidden");
  emit(r.t, "modal:close");
  assert.equal(r.root.style.overflowY, "");
});

test("no Lenis: a stray close does not touch the root", () => {
  const r = rig(false, { overflowY: "auto" });
  emit(r.t, "modal:close");
  assert.equal(r.root.style.overflowY, "auto");
});

test("with Lenis: it stops and starts and the native lock is not applied", () => {
  const r = rig(true);
  emit(r.t, "modal:open");
  assert.equal(r.root.style.overflowY, "");
  assert.deepEqual(r.calls, ["stop"]);
  emit(r.t, "modal:close");
  assert.deepEqual(r.calls, ["stop", "start"]);
});

test("unbind releases a lock that is still held", () => {
  const r = rig(false, { overflowY: "auto" });
  emit(r.t, "modal:open");
  r.unbind();
  assert.equal(r.root.style.overflowY, "auto");
});
