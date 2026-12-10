// V6c: the class joiner knows the v3 type scale, so a size and a colour never cancel each other.
import test from "node:test";
import assert from "node:assert/strict";
import { cn } from "../../lib/ui/cn.js";

test("cn keeps a v3 font size and a role colour together", () => {
  assert.equal(cn("text-small", "text-fg"), "text-small text-fg");
  assert.equal(cn("text-fg", "text-caption"), "text-fg text-caption");
});

test("cn lets a later size replace an earlier one, and drops falsy parts", () => {
  assert.equal(cn("text-small", false, null, "text-caption"), "text-caption");
  assert.equal(cn("h-10 px-4", "px-2"), "h-10 px-2");
});
