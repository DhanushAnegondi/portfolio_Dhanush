// V21: ranking and the Ask row. Expected orders are worked by hand: prefix beats word-start beats
// substring, ties keep input order, the match is case-insensitive.
import { test } from "node:test";
import assert from "node:assert/strict";
import { filterRows, ASK_ID } from "../../lib/palette/index.js";

const row = (label) => ({ id: label, group: "G", label, kind: "K", action: { type: "section", id: label } });
const ROWS = ["Stack", "Lakehouse stack", "Backstage", "Contact", "Experience", "Now"].map(row);
const labels = (rows) => rows.map((r) => r.label);

test("empty query returns every row in input order and no Ask row", () => {
  assert.deepEqual(labels(filterRows("", ROWS)), labels(ROWS));
  assert.deepEqual(labels(filterRows("   ", ROWS)), labels(ROWS));
});

test("prefix ranks above word-start, which ranks above substring", () => {
  // "stack": Stack (prefix), Lakehouse stack (word start), Backstage has "stag" not "stack": no match.
  // "sta": Stack prefix; Backstage substring ("backSTAge"); Lakehouse stack word-start.
  const out = labels(filterRows("sta", ROWS)).filter((l) => l !== "Ask the assistant about 'sta'");
  assert.deepEqual(out, ["Stack", "Lakehouse stack", "Backstage"]);
});

test("ties keep input order", () => {
  const rows = ["Bravo", "Alpha", "Alps", "Alto"].map(row);
  const out = labels(filterRows("al", rows)).slice(0, 3);
  assert.deepEqual(out, ["Alpha", "Alps", "Alto"]);
});

test("matching is case-insensitive", () => {
  const out = filterRows("CONTACT", ROWS);
  assert.equal(out[0].label, "Contact");
  assert.equal(filterRows("contact", ROWS)[0].label, "Contact");
});

test("rows that do not match are dropped", () => {
  const out = filterRows("exp", ROWS).filter((r) => r.id !== ASK_ID);
  assert.deepEqual(labels(out), ["Experience"]);
});

test("a non-empty query adds the Ask row, last, with the trimmed text", () => {
  const out = filterRows("  exp  ", ROWS);
  const last = out[out.length - 1];
  assert.equal(last.id, ASK_ID);
  assert.equal(last.label, "Ask the assistant about 'exp'");
  assert.deepEqual(last.action, { type: "ask", text: "exp" });
  assert.equal(out.filter((r) => r.id === ASK_ID).length, 1);
});

test("the Ask row is never filtered out: a query that matches nothing still returns it", () => {
  const out = filterRows("zzzq", ROWS);
  assert.deepEqual(labels(out), ["Ask the assistant about 'zzzq'"]);
});

test("the Ask row is absent when the text is empty or only spaces", () => {
  assert.equal(filterRows("", ROWS).some((r) => r.id === ASK_ID), false);
  assert.equal(filterRows(" \t ", ROWS).some((r) => r.id === ASK_ID), false);
});

test("a query containing regex characters is matched literally", () => {
  const out = filterRows("a.c", [row("a.c"), row("abc")]);
  assert.deepEqual(labels(out).slice(0, 1), ["a.c"]);
  assert.equal(labels(out).includes("abc"), false);
});

test("matches stay together by group, groups ordered by their best match, rank kept inside a group", () => {
  const g = (group, label) => ({ id: `${group}:${label}`, group, label, kind: "K", action: { type: "section", id: label } });
  const rows = [g("S", "Stack"), g("P", "Pipeline stack"), g("S", "Backstage"), g("P", "Stacks lab")];
  // "sta": Stack prefix, Stacks lab prefix, Pipeline stack word start, Backstage substring.
  // Group S holds the first best match, so S comes first: Stack, Backstage; then P: Stacks lab, Pipeline stack.
  const out = filterRows("sta", rows).filter((r) => r.id !== ASK_ID);
  assert.deepEqual(labels(out), ["Stack", "Backstage", "Stacks lab", "Pipeline stack"]);
});

test("a label with a substring hit before a later word-start hit ranks as word-start", () => {
  // "sta" in "Backstage stack": first hit is inside "backSTage" (substring), the later "stack" starts a word.
  const rows = ["Backstage", "Backstage stack", "Lakehouse stack"].map(row);
  const out = labels(filterRows("sta", rows)).filter((l) => !l.startsWith("Ask the"));
  assert.deepEqual(out, ["Backstage stack", "Lakehouse stack", "Backstage"]);
});
