// V9a: section list. Expected order is hand-written from D09 (Hero, Experience, Projects, Stack,
// Contact, Now) and the ids from PLAN s3, not read back from the module.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SECTIONS, SECTION_IDS } from "../../lib/nav/sections.js";

test("section ids are in D09 order", () => {
  assert.deepEqual(
    SECTIONS.map((s) => s.id),
    ["top", "experience", "projects", "stack", "contact", "now"],
  );
});

test("section labels are in D09 order, sentence case, non-empty", () => {
  assert.deepEqual(
    SECTIONS.map((s) => s.label),
    ["Home", "Experience", "Projects", "Stack", "Contact", "Now"],
  );
});

test("SECTION_IDS mirrors SECTIONS and the list is frozen", () => {
  assert.deepEqual([...SECTION_IDS], ["top", "experience", "projects", "stack", "contact", "now"]);
  assert.ok(Object.isFrozen(SECTIONS));
  assert.throws(() => {
    "use strict";
    SECTIONS.push({ id: "x", label: "x" });
  });
});
