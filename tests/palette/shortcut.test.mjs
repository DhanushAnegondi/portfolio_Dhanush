// V21: when a key press opens the palette (DESIGN.md D15, SC 2.1.4). Cmd/Ctrl+K always; "/" only when no
// field has focus and the per-browser setting is on. The storage read and write never throw.
import { test } from "node:test";
import assert from "node:assert/strict";
import { shouldOpen, readSlashEnabled, writeSlashEnabled } from "../../lib/palette/index.js";

const key = (k, mods = {}) => ({ key: k, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods });
const el = (tagName, extra = {}) => ({ tagName, isContentEditable: false, getAttribute: () => null, ...extra });
const on = { slashEnabled: true };

test("Ctrl+K and Cmd+K open it, in any case", () => {
  assert.equal(shouldOpen(key("k", { ctrlKey: true }), { focusedEl: null, ...on }), true);
  assert.equal(shouldOpen(key("K", { metaKey: true }), { focusedEl: null, ...on }), true);
});

test("Ctrl+K opens it even from an input, a textarea, a contenteditable and with the slash setting off", () => {
  for (const focusedEl of [el("INPUT"), el("TEXTAREA"), el("DIV", { isContentEditable: true })]) {
    assert.equal(shouldOpen(key("k", { ctrlKey: true }), { focusedEl, slashEnabled: false }), true);
  }
});

test("plain k opens nothing", () => {
  assert.equal(shouldOpen(key("k"), { focusedEl: null, ...on }), false);
});

test("slash opens it when nothing editable is focused and the setting is on", () => {
  assert.equal(shouldOpen(key("/"), { focusedEl: null, ...on }), true);
  assert.equal(shouldOpen(key("/"), { focusedEl: el("BODY"), ...on }), true);
  assert.equal(shouldOpen(key("/"), { focusedEl: el("BUTTON"), ...on }), true);
});

test("slash is ignored while an input, textarea, select or contenteditable has focus", () => {
  assert.equal(shouldOpen(key("/"), { focusedEl: el("INPUT"), ...on }), false);
  assert.equal(shouldOpen(key("/"), { focusedEl: el("TEXTAREA"), ...on }), false);
  assert.equal(shouldOpen(key("/"), { focusedEl: el("SELECT"), ...on }), false);
  assert.equal(shouldOpen(key("/"), { focusedEl: el("DIV", { isContentEditable: true }), ...on }), false);
  assert.equal(shouldOpen(key("/"), { focusedEl: el("DIV", { getAttribute: (n) => (n === "contenteditable" ? "true" : null) }), ...on }), false);
});

test("slash is ignored when the setting is off", () => {
  assert.equal(shouldOpen(key("/"), { focusedEl: null, slashEnabled: false }), false);
});

test("slash with Ctrl, Cmd or Alt is not the shortcut", () => {
  assert.equal(shouldOpen(key("/", { ctrlKey: true }), { focusedEl: null, ...on }), false);
  assert.equal(shouldOpen(key("/", { metaKey: true }), { focusedEl: null, ...on }), false);
  assert.equal(shouldOpen(key("/", { altKey: true }), { focusedEl: null, ...on }), false);
});

const memory = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
const throwing = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("denied"); } };

test("the slash setting defaults to on and round-trips", () => {
  const s = memory();
  assert.equal(readSlashEnabled(s), true);
  writeSlashEnabled(s, false);
  assert.equal(readSlashEnabled(s), false);
  writeSlashEnabled(s, true);
  assert.equal(readSlashEnabled(s), true);
});

test("storage that throws or is absent leaves the shortcut on and never throws", () => {
  assert.equal(readSlashEnabled(throwing), true);
  assert.doesNotThrow(() => writeSlashEnabled(throwing, false));
  assert.equal(readSlashEnabled(null), true);
  assert.doesNotThrow(() => writeSlashEnabled(null, false));
});
