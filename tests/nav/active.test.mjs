// V12: which section the dock marks current. Entries are IntersectionObserver-like, one per section
// (the latest seen): { id, isIntersecting, visible } where `visible` is the px of the section inside
// the observer band. Expected values are hand-derived from the rules in DESIGN.md "Dock (D08)":
// the page-order list is hero + 5 sections; the hero is not a dock item.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pickActive, DOCK_SECTIONS } from "../../lib/nav/active.js";

const ORDER = ["top", "experience", "projects", "stack", "contact", "now"];
const e = (id, visible, isIntersecting = true) => ({ id, isIntersecting, visible });

test("the dock lists the five sections in page order, hero excluded", () => {
  assert.deepEqual(
    DOCK_SECTIONS.map((s) => s.id),
    ["experience", "projects", "stack", "contact", "now"],
  );
  assert.deepEqual(
    DOCK_SECTIONS.map((s) => s.label),
    ["Experience", "Projects", "Stack", "Contact", "Now"],
  );
});

test("one intersecting section is the active one", () => {
  assert.equal(pickActive([e("stack", 120)], { order: ORDER }), "stack");
});

test("the section with more pixels inside the band wins, whatever the array order", () => {
  const a = [e("experience", 120), e("projects", 300)];
  assert.equal(pickActive(a, { order: ORDER }), "projects");
  assert.equal(pickActive([...a].reverse(), { order: ORDER }), "projects");
  const b = [e("experience", 300), e("projects", 120)];
  assert.equal(pickActive(b, { order: ORDER }), "experience");
});

test("a tie goes to the later section in page order, whatever the array order", () => {
  const a = [e("experience", 200), e("projects", 200)];
  assert.equal(pickActive(a, { order: ORDER }), "projects");
  assert.equal(pickActive([...a].reverse(), { order: ORDER }), "projects");
  const three = [e("stack", 90), e("projects", 90), e("contact", 40)];
  assert.equal(pickActive(three, { order: ORDER }), "stack");
});

test("sections not intersecting, with zero pixels, or unknown are ignored", () => {
  assert.equal(pickActive([e("experience", 500, false), e("projects", 10)], { order: ORDER }), "projects");
  assert.equal(pickActive([e("experience", 0), e("projects", 10)], { order: ORDER }), "projects");
  assert.equal(pickActive([e("footer", 900), e("stack", 5)], { order: ORDER }), "stack");
});

test("top edge: before the first dock section the hero is reported, or nothing", () => {
  assert.equal(pickActive([e("top", 400)], { order: ORDER }), "top");
  assert.equal(pickActive([], { order: ORDER }), null);
  assert.equal(pickActive([e("experience", 0, false)], { order: ORDER, current: null }), null);
});

test("a gap between sections keeps the current one", () => {
  assert.equal(pickActive([], { order: ORDER, current: "stack" }), "stack");
  assert.equal(pickActive([e("stack", 100, false)], { order: ORDER, current: "stack" }), "stack");
});

test("bottom edge: scrolled to the end selects the last section even when it is short", () => {
  const nearEnd = [e("contact", 500), e("now", 0, false)];
  assert.equal(pickActive(nearEnd, { order: ORDER, atBottom: true }), "now");
  assert.equal(pickActive(nearEnd, { order: ORDER, atBottom: false, current: "contact" }), "contact");
  assert.equal(pickActive([], { order: ORDER, atBottom: true, current: "stack" }), "now");
});

test("bottom edge with no order known gives nothing", () => {
  assert.equal(pickActive([e("stack", 10)], { order: [], atBottom: true }), null);
});

test("top edge: scrolled to the very top reports the first section even when the band sits in a later one", () => {
  const shortHero = [e("top", 0, false), e("experience", 90)];
  assert.equal(pickActive(shortHero, { order: ORDER, atTop: true }), "top");
  assert.equal(pickActive(shortHero, { order: ORDER, atTop: false }), "experience");
  assert.equal(pickActive([], { order: [], atTop: true }), null);
});

test("a page short enough to show both ends picks the last section", () => {
  assert.equal(pickActive([e("top", 50)], { order: ORDER, atTop: true, atBottom: true }), "now");
});

// G4-A: a dock or palette jump sets an intent; the target stays current until the next user scroll input clears it.
test("a jump intent beats the band: Contact stays current though Now holds the band", () => {
  const entries = [e("contact", 0, false), e("now", 90)];
  assert.equal(pickActive(entries, { order: ORDER, intent: "contact" }), "contact");
  assert.equal(pickActive(entries, { order: ORDER, intent: null }), "now");
});

test("a jump intent beats both page ends", () => {
  assert.equal(pickActive([], { order: ORDER, intent: "stack", atBottom: true }), "stack");
  assert.equal(pickActive([], { order: ORDER, intent: "stack", atTop: true }), "stack");
});

test("an intent that is not an observed section is ignored", () => {
  assert.equal(pickActive([e("now", 90)], { order: ORDER, intent: "project-x" }), "now");
});
