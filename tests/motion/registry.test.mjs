// V12-1: the Lenis registry. The shell registers its instance; dock, modals and later tickets read it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setLenis, getLenis, onLenis } from "../../lib/motion/registry.js";

test("starts empty, set then get returns the instance", () => {
  setLenis(null);
  assert.equal(getLenis(), null);
  const a = { id: "a" };
  setLenis(a);
  assert.equal(getLenis(), a);
});

test("setLenis(null) on cleanup clears it", () => {
  setLenis({ id: "x" });
  setLenis(null);
  assert.equal(getLenis(), null);
});

test("StrictMode order set(A), clear, set(B) leaves the live instance B", () => {
  const a = { id: "a" };
  const b = { id: "b" };
  setLenis(a);
  setLenis(null);
  setLenis(b);
  assert.equal(getLenis(), b);
});

test("onLenis notifies on set and clear, and unsubscribe stops it", () => {
  setLenis(null);
  const seen = [];
  const off = onLenis((l) => seen.push(l));
  const a = { id: "a" };
  setLenis(a);
  setLenis(null);
  assert.deepEqual(seen, [a, null]);
  off();
  setLenis({ id: "b" });
  assert.equal(seen.length, 2);
  setLenis(null);
});

test("onLenis replays a current instance to a late subscriber", () => {
  const a = { id: "a" };
  setLenis(a);
  const seen = [];
  const off = onLenis((l) => seen.push(l));
  assert.deepEqual(seen, [a]);
  off();
  setLenis(null);
});
