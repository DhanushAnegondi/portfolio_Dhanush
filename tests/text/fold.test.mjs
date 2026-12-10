// Shared text normaliser (G3-A2): the one fold used by lib/github/repos.js and lib/trees/names.js.
import test from "node:test";
import assert from "node:assert/strict";
import { blockedNames } from "../../lib/trees/names.js";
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

// ---- G3-D: marks and default-ignorable code points ------------------------------------------------------
// Inputs are built at test time from the encoded blocked-name list (lib/trees/names.js); no name is written here.
const NAMES = [...new Set(blockedNames())];
const mid = (n) => Math.max(1, Math.floor(n.length / 2));
const ACCENT = { a: "á", e: "é", i: "í", o: "ó", u: "ú" };
const accentFirstVowel = (n) => n.replace(/[aeiou]/i, (v) => ACCENT[v.toLowerCase()]);

test("fold: precomposed accent and combining marks drop to the base letter", () => {
  assert.equal(fold("pipel\u00edne"), "pipeline"); // precomposed i-acute
  assert.equal(fold("pipeli\u0301ne"), "pipeline"); // base + U+0301
  assert.equal(fold("\uff23\uff41\uff46\u00e9"), "cafe");
});

test("fold: U+034F, U+FE0F and other default-ignorable code points vanish", () => {
  assert.equal(fold("ab\u034fcd"), "abcd");
  assert.equal(fold("ab\ufe0fcd"), "abcd");
  assert.equal(fold("ab\u180ecd"), "abcd"); // Mongolian vowel separator
  assert.equal(fold("ab\u3164cd"), "abcd"); // Hangul filler
});

test("fold: every blocked name is still matched after an accented vowel", () => {
  const withVowel = NAMES.filter((n) => /[aeiou]/i.test(n));
  assert.ok(withVowel.length >= 15, `only ${withVowel.length} names with a vowel`);
  for (const n of withVowel) assert.equal(foldedMatcher([n])(accentFirstVowel(n)), true, "accented vowel");
});

test("fold: every blocked name is still matched with a combining acute after its first letter", () => {
  for (const n of NAMES) assert.equal(foldedMatcher([n])(n[0] + "\u0301" + n.slice(1)), true, "combining acute");
});

test("fold: every blocked name is still matched with U+034F or U+FE0F mid-name", () => {
  for (const n of NAMES) {
    const k = mid(n);
    for (const ch of ["\u034f", "\ufe0f"]) {
      assert.equal(foldedMatcher([n])(n.slice(0, k) + ch + n.slice(k)), true, "U+" + ch.codePointAt(0).toString(16));
    }
  }
});

test("fold: marks are only stripped, so unrelated text stays unmatched", () => {
  assert.equal(foldedMatcher(NAMES)("résumé café naïve"), false);
});
