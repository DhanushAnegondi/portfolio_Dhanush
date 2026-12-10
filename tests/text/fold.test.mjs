// Shared text normaliser (G3-A2): the one fold used by lib/github/repos.js and lib/trees/names.js.
import test from "node:test";
import assert from "node:assert/strict";
import { fold, squash, singleRuns, foldedMatcher } from "../../lib/text/fold.js";

test("fold: NFKC, strips format chars, lowercases, non-alphanumeric runs become one space", () => {
  assert.equal(fold("Data__Pipeline"), "data pipeline");
  assert.equal(fold("  data.pipeline/v2  "), "data pipeline v2");
  assert.equal(fold("ｄａｔａ"), "data"); // fullwidth
  assert.equal(fold("da​ta­pipe‍line"), "datapipeline"); // zero-width space, soft hyphen, joiner
  assert.equal(fold("data pipeline"), "data pipeline"); // nbsp via NFKC
  assert.equal(fold(null), "");
  assert.equal(fold(undefined), "");
});

test("squash: fold with every space removed", () => {
  assert.equal(squash("Data-Pipe line"), "datapipeline");
});

test("singleRuns: joins runs of single-character tokens; two-character tokens end a run", () => {
  assert.deepEqual(singleRuns("a b c"), ["abc"]);
  assert.deepEqual(singleRuns("x y pipeline q r s"), ["xy", "qrs"]);
  assert.deepEqual(singleRuns("md pipeline"), []);
  assert.deepEqual(singleRuns(""), []);
});

test("foldedMatcher: spaced pass matches across separators and case", () => {
  const m = foldedMatcher(["Data Pipeline"]);
  assert.equal(m("my_data-pipeline_v2"), true);
  assert.equal(m("DATA.PIPELINE"), true);
  assert.equal(m("other thing"), false);
});

test("foldedMatcher: separator-free pass matches camelCase for names of 5+ characters", () => {
  const m = foldedMatcher(["Data Pipeline"]);
  assert.equal(m("dataPipelineKit"), true);
  assert.equal(m("data​pipe​line"), true);
});

test("foldedMatcher: names under 5 characters skip the separator-free pass but match single-character runs", () => {
  const m = foldedMatcher(["abc"]);
  assert.equal(m("abc-service"), true); // spaced pass
  assert.equal(m("a.b.c"), true); // single-character run
  assert.equal(m("ab-cd"), false); // two-character tokens do not join
  assert.equal(m("a b c d"), true); // run "abcd" contains "abc"
  assert.equal(m("ab-c"), false);
});

test("foldedMatcher: empty or blank names never match everything", () => {
  const m = foldedMatcher(["", "  ", "--"]);
  assert.equal(m("anything"), false);
});
