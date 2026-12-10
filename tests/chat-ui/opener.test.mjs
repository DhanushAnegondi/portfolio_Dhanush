import { test } from "node:test";
import assert from "node:assert/strict";
import { openerToInput } from "../../lib/chat-ui/opener.js";
import { MAX_CHARS } from "../../lib/chat/widgetState.js";

const projects = [
  { slug: "weatherwise", title: "weatherwise" },
  { slug: "streaming-platform", title: "Streaming platform" },
];

test("a project card opener pre-fills a question naming the project title", () => {
  const v = openerToInput({ source: "project-card", project: "streaming-platform" }, projects);
  assert.ok(v.includes("Streaming platform"), v);
  assert.ok(v.endsWith("?") || v.endsWith("."), v);
});

test("an unknown project slug falls back to the slug", () => {
  const v = openerToInput({ source: "project-card", project: "mystery-repo" }, projects);
  assert.ok(v.includes("mystery-repo"), v);
});

test("a project card opener with no projects list still falls back to the slug", () => {
  assert.ok(openerToInput({ source: "project-card", project: "weatherwise" }).includes("weatherwise"));
});

test("a palette opener pre-fills exactly the text", () => {
  assert.equal(openerToInput({ source: "palette", text: "what does he build" }, projects), "what does he build");
});

test("palette text is cut at the 500-char cap", () => {
  assert.equal(openerToInput({ source: "palette", text: "x".repeat(900) }, projects).length, MAX_CHARS);
});

test("hero, dock, missing and malformed details give an empty input", () => {
  for (const d of [{ source: "hero" }, { source: "dock" }, undefined, null, {}, "x", { source: "palette" }, { source: "palette", text: 4 }, { source: "project-card" }, { source: "project-card", project: 4 }]) {
    assert.equal(openerToInput(d, projects), "", JSON.stringify(d));
  }
});
