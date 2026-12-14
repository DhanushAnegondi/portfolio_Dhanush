import { test } from "node:test";
import assert from "node:assert/strict";
import { startProgress, advance, stepLabel, summarize } from "../../lib/chat-ui/progress.js";
import { initialState, reduce } from "../../lib/chat-ui/state.js";
import { describeOutcome } from "../../lib/chat-ui/outcome.js";

const SRC = [
  { slug: "current-role", title: "Current role", role: "Senior Data Engineer" },
  { slug: "rocket-cdm", title: "Rocket CDM", role: "Data Engineer" },
];
const stage = (s, extra = {}) => ({ type: "stage", stage: s, ...extra });
const keys = (p) => p.steps.map((s) => s.key);
const states = (p) => p.steps.map((s) => s.status);
const full = () =>
  [stage("read"), stage("search", { passages: 142 }), { type: "sources", items: SRC }, stage("write"), stage("verify")].reduce(advance, startProgress());

test("a send starts with one active step: reading the question", () => {
  const p = startProgress();
  assert.deepEqual(keys(p), ["read"]);
  assert.deepEqual(states(p), ["active"]);
  assert.equal(stepLabel(p.steps[0]), "Reading your question");
});

test("the read event does not add a second read step", () => {
  assert.deepEqual(keys(advance(startProgress(), stage("read"))), ["read"]);
});

test("each real event adds one step, the one before it becomes done, only the last is active", () => {
  const p = full();
  assert.deepEqual(keys(p), ["read", "search", "sources", "write", "verify"]);
  assert.deepEqual(states(p), ["done", "done", "done", "done", "active"]);
});

test("labels carry the passage count and the source titles", () => {
  const p = full();
  assert.equal(stepLabel(p.steps[1]), "Searching 142 passages across his roles and projects");
  assert.equal(stepLabel(p.steps[2]), "Found in 2 documents");
  assert.deepEqual(p.steps[2].items.map((i) => i.title), ["Current role", "Rocket CDM"]);
  assert.equal(stepLabel(p.steps[3]), "Writing the answer");
  assert.equal(stepLabel(p.steps[4]), "Checking each fact against his record");
});

test("the found step counts its sources, singular for one", () => {
  const one = advance(startProgress(), { type: "sources", items: SRC.slice(0, 1) });
  assert.equal(stepLabel(one.steps[1]), "Found in 1 document");
});

test("a search event with no usable count still labels honestly, without a number", () => {
  const p = advance(startProgress(), stage("search"));
  assert.equal(stepLabel(p.steps[1]), "Searching his roles and projects");
});

test("a repeated, unknown or malformed event changes nothing", () => {
  const p = advance(startProgress(), stage("search", { passages: 5 }));
  assert.equal(advance(p, stage("search", { passages: 9 })), p);
  assert.equal(advance(p, stage("dance")), p);
  assert.equal(advance(p, { type: "weird" }), p);
  assert.equal(advance(p, null), p);
  assert.equal(advance(p, { type: "sources", items: [] }), p, "empty sources add no step");
});

test("advance never mutates its input", () => {
  const p = startProgress();
  const frozen = JSON.stringify(p);
  advance(p, stage("search", { passages: 3 }));
  assert.equal(JSON.stringify(p), frozen);
});

test("summarize: one quiet line with passages and sources, and the finished steps", () => {
  const s = summarize(full(), SRC);
  assert.equal(s.line, "Searched 142 passages, 2 sources");
  assert.deepEqual(s.steps.map((x) => x.key), ["read", "search", "sources", "write", "verify"]);
  assert.ok(s.steps.every((x) => x.status === "done"));
});

test("summarize: singular source, no sources, and nothing at all for an out-of-scope answer", () => {
  assert.equal(summarize(full(), SRC.slice(0, 1)).line, "Searched 142 passages, 1 source");
  const noSrc = [stage("search", { passages: 142 }), stage("write")].reduce(advance, startProgress());
  assert.equal(summarize(noSrc, []).line, "Searched 142 passages");
  assert.equal(summarize(startProgress(), []), null);
});

// --- reducer wiring ---------------------------------------------------------------------------
const sent = () => reduce(initialState(), { type: "send", text: "What did he build?" });
const events = (s, ...evs) => evs.reduce((st, event) => reduce(st, { type: "progress", event }), s);

test("send puts the panel in the reading step; idle state has no progress", () => {
  assert.equal(initialState().progress, null);
  assert.deepEqual(keys(sent().progress), ["read"]);
});

test("progress events advance the live steps while loading and are ignored when idle", () => {
  const s = events(sent(), stage("search", { passages: 9 }));
  assert.deepEqual(keys(s.progress), ["read", "search"]);
  const idle = initialState();
  assert.equal(reduce(idle, { type: "progress", event: stage("search", { passages: 9 }) }), idle);
});

test("a reply turn keeps the collapsed process line and its source titles; progress is cleared", () => {
  const live = events(sent(), stage("search", { passages: 142 }), { type: "sources", items: SRC }, stage("write"), stage("verify"));
  const s = reduce(live, { type: "receive", status: 200, data: { reply: "R1", sig: "v1.s1", remaining: 4, suggestions: [], sources: SRC } });
  const turn = s.messages.at(-1);
  assert.equal(s.progress, null);
  assert.equal(s.loading, false);
  assert.equal(turn.process.line, "Searched 142 passages, 2 sources");
  assert.deepEqual(turn.sources.map((x) => x.title), ["Current role", "Rocket CDM"]);
  assert.equal(turn.sig, "v1.s1");
});

test("an out-of-scope reply has no process line and no source chips", () => {
  const s = reduce(sent(), { type: "receive", status: 200, data: { reply: "Out of scope.", sig: "v1.x", remaining: 4, sources: [] } });
  const turn = s.messages.at(-1);
  assert.equal(turn.process, undefined);
  assert.equal(turn.sources, undefined);
});

test("a failed or locked request clears the live steps", () => {
  const live = events(sent(), stage("search", { passages: 9 }));
  assert.equal(reduce(live, { type: "receive", status: 503, data: { error: "Unavailable." } }).progress, null);
  assert.equal(reduce(live, { type: "network" }).progress, null);
  assert.equal(reduce(live, { type: "receive", status: 429, data: { remaining: 0 } }).progress, null);
});

test("retry starts a fresh reading step", () => {
  const failed = reduce(sent(), { type: "network" });
  assert.deepEqual(keys(reduce(failed, { type: "retry" }).progress), ["read"]);
});

test("describeOutcome carries cleaned sources: titles only from strings, max 4, no blanks or duplicates", () => {
  const data = {
    reply: "R",
    sources: [{ slug: "a", title: " A ", role: "x" }, { title: "" }, "bad", { slug: "b", title: "A" }, { title: "C" }, { title: "D" }, { title: "E" }, { title: "F" }],
  };
  const o = describeOutcome(200, data);
  assert.deepEqual(o.sources.map((s) => s.title), ["A", "C", "D", "E"]);
  assert.equal(o.sources[0].slug, "a");
  assert.deepEqual(describeOutcome(200, { reply: "R" }).sources, []);
  assert.deepEqual(describeOutcome(200, { reply: "R", sources: "nope" }).sources, []);
});
