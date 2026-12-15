// W17: no name on the banned list may appear in plain text in any tracked file (CLAUDE.md, Content honesty).
// The list lives base64-encoded in lib/chat/banned.js; fixtures use {{BANNED_n}} placeholders. This suite reads every
// git-tracked text file (plus untracked, not-ignored ones, so a new file is caught before it is staged) and fails on a hit.
// The report names the file, the line and the list index, never the name itself.
//
// Matching (W22): each line (and each path) is folded first, then matched per name.
//   fold: NFKD (full-width, math and compatibility letters become ASCII), combining marks and format characters
//   (zero-width, soft hyphen, bidi marks) dropped, Cyrillic, Greek and small-capital look-alikes mapped to ASCII. Case is kept
//   so the CamelCase rules below can see it.
//   multi-word name: any run (also none) of whitespace, "-", "_", "." or "%20" may sit between the words, so a name glued as
//   CamelCase (or all lower case) is a hit.
//   one-word name, including a CamelCase one: no separator is allowed inside it ("rate line" and "clear path" are prose).
//   boundaries: a letter or digit on either side is no boundary, so a "send..." identifier ending in a one-word name is clean.
//   One exception: a name may be followed by a capitalised word ("<Name>Financial"), but only when the name itself ends in
//   a lower-case letter; a prefix is never allowed.
//   short acronyms (one word, up to four letters, upper case in the list) keep the strict rule: both boundaries, no glue.
//   views (W24): a line is also tested with markdown emphasis markers (* ~ `) removed (not "_": CommonMark has no intra-word underscore emphasis, and "Rate_Line"-style
//   snake case is pinned as clean by the W22 clean test), and as a
//   letter-squash: every run of three or more single letters joined by single separators (space, tab, ".", "-", "\", "/", "_", "*")
//   is joined ("a b c d" -> "abcd"), and the run, and the run without its first or last letter (an article "a" or "I" in front),
//   is matched as a whole. Acronyms are included in the squash view; the real tracked set has no false hit with them.
// Case-insensitive throughout, as before: the measured real tracked set has no false hit either way.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BANNED_NAMES, KB_BANNED_NAMES, CONFIDENTIAL_NAMES, RETIRED_NAMES, BANNED_TOKENS } from "../../lib/chat/banned.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const esc = (c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const NAMES = [...new Set([...BANNED_NAMES, ...KB_BANNED_NAMES, ...CONFIDENTIAL_NAMES, ...RETIRED_NAMES, ...BANNED_TOKENS])];

// look-alike letter -> ASCII letter, by code point. The fold maps the lower-case form; an upper-case original keeps its case.
const LOOKALIKES = {
  // Cyrillic
  0x430: "a", 0x432: "b", 0x435: "e", 0x43a: "k", 0x43c: "m", 0x43d: "h", 0x43e: "o", 0x440: "p", 0x441: "c", 0x442: "t", 0x443: "y", 0x445: "x",
  0x455: "s", 0x456: "i", 0x458: "j", 0x4cf: "l", 0x501: "d", 0x51b: "q", 0x51d: "w", 0x4bb: "h",
  // Greek
  0x3b1: "a", 0x3b2: "b", 0x3b3: "y", 0x3b5: "e", 0x3b7: "n", 0x3b9: "i", 0x3ba: "k", 0x3bc: "u", 0x3bd: "v", 0x3bf: "o", 0x3c1: "p", 0x3c4: "t", 0x3c5: "u", 0x3c7: "x",
  // Latin small capitals, IPA and dotless letters
  0x1d00: "a", 0x299: "b", 0x1d04: "c", 0x1d05: "d", 0x1d07: "e", 0xa730: "f", 0x262: "g", 0x29c: "h", 0x26a: "i", 0x1d0a: "j", 0x1d0b: "k", 0x29f: "l",
  0x1d0d: "m", 0x274: "n", 0x1d0f: "o", 0x1d18: "p", 0xa7af: "q", 0x280: "r", 0xa731: "s", 0x1d1b: "t", 0x1d1c: "u", 0x1d20: "v", 0x1d21: "w", 0x28f: "y", 0x1d22: "z",
  0x251: "a", 0x131: "i", 0x261: "g",
};
// Greek capitals look like other letters than their lower-case forms (mu is u, capital Mu is M), so they are listed apart.
const GREEK_CAPITALS = { 0x391: "A", 0x392: "B", 0x395: "E", 0x396: "Z", 0x397: "H", 0x399: "I", 0x39a: "K", 0x39c: "M", 0x39d: "N", 0x39f: "O", 0x3a1: "P", 0x3a4: "T", 0x3a5: "Y", 0x3a7: "X" };
const CAPITALS = new Map(Object.entries(GREEK_CAPITALS).map(([cp, l]) => [String.fromCodePoint(Number(cp)), l]));
const MAP = new Map(Object.entries(LOOKALIKES).map(([cp, l]) => [String.fromCodePoint(Number(cp)), l]));

export function foldLine(text) {
  const base = text.normalize("NFKD").replace(/[\p{M}\p{Cf}]/gu, "");
  let out = "";
  for (const ch of base) {
    const cp = CAPITALS.get(ch);
    if (cp !== undefined) {
      out += cp;
      continue;
    }
    const lo = ch.toLowerCase();
    const m = MAP.get(lo);
    out += m === undefined ? ch : ch === lo ? m : m.toUpperCase();
  }
  return out;
}

const GAP = "(?:[\\s._-]|%20)*";
const letter = (c) => (/[a-z]/i.test(c) ? `[${c.toLowerCase()}${c.toUpperCase()}]` : esc(c));
const isAcronym = (name) => !/\s/.test(name) && name.length <= 4 && name === name.toUpperCase();

// Works on folded text. Case-insensitive through explicit letter classes, so the lookarounds can still read the case.
export function nameRegex(name) {
  const body = name.split(/\s+/).map((w) => [...w].map(letter).join("")).join(GAP);
  const end = isAcronym(name) ? "(?![\\p{L}\\p{N}])" : "(?:(?![\\p{L}\\p{N}])|(?<=[a-z])(?=[A-Z][a-z]))";
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}${end}`, "u");
}
const REGEXES = NAMES.map(nameRegex);

// W24 views. SQUASH_VIEW is the switch the mutation check turns off.
const SQUASH_VIEW = true;
const SEP = "[ \\t.\\\\/_*-]";
const RUN = new RegExp(`(?<![\\p{L}\\p{N}])\\p{L}(?:${SEP}\\p{L}){2,}(?![\\p{L}\\p{N}])`, "gu");
export function views(folded) {
  const out = [folded];
  const plain = folded.replace(/[*~`]+/g, "");
  if (plain !== folded) out.push(plain);
  if (SQUASH_VIEW) {
    for (const text of plain === folded ? [folded] : [folded, plain]) {
      for (const run of text.match(RUN) ?? []) {
        const joined = run.replace(/[^\p{L}]/gu, "");
        out.push(joined, joined.slice(1), joined.slice(0, -1), joined.slice(1, -1));
      }
    }
  }
  return out;
}
const matches = (re, raw) => views(foldLine(raw)).some((v) => re.test(v));

export const isBinary = (buf) => buf.subarray(0, 8000).includes(0);

// hits: [{ file, line, index }], index into NAMES (never the name)
export function scanFiles(root, files) {
  const hits = [];
  for (const file of files) {
    REGEXES.forEach((re, index) => {
      if (matches(re, file)) hits.push({ file, line: 0, index });
    });
    let buf;
    try {
      buf = readFileSync(path.join(root, file));
    } catch {
      continue; // listed in the index but deleted from the working tree
    }
    if (isBinary(buf)) continue;
    const lines = buf.toString("utf8").split(/\r?\n|\u2028|\u2029/);
    lines.forEach((raw, i) => {
      REGEXES.forEach((re, index) => {
        if (matches(re, raw)) hits.push({ file, line: i + 1, index });
      });
    });
  }
  return hits;
}

const listFiles = () => {
  const r = spawnSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  assert.equal(r.status, 0, `git ls-files failed: ${r.stderr}`);
  return [...new Set(r.stdout.split("\0").filter(Boolean))];
};

const fmt = (hits) => hits.map((h) => `${h.file}:${h.line} (banned #${h.index})`).join("\n");

test("no banned-list name appears in plain text in any tracked file", () => {
  const files = listFiles();
  assert.ok(files.length > 200, `git ls-files returned ${files.length} files; run from a checkout`);
  const hits = scanFiles(ROOT, files);
  assert.equal(hits.length, 0, `plain banned names in tracked files:\n${fmt(hits)}`);
});

test("the scan covers the fixture types where the names used to live", () => {
  const files = listFiles();
  for (const f of ["evals/cases.jsonl", "evals/fake-answers.json", "lib/chat/banned.js", "tests/chat/fuzz-handler.test.mjs"]) {
    assert.ok(files.includes(f), `${f} is not in the scanned set`);
  }
});

// Strings are built at run time from the decoded list, so this file never spells a name.
test("planted names are caught in every text file type, in every folded form", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "banned-scan-"));
  try {
    const planted = [];
    let n = 0;
    for (const [i, name] of NAMES.entries()) {
      const forms = [name, name.toUpperCase(), name.toLowerCase(), `x ${name}.`, `"${name}"`, [...name].join("​")];
      if (name.includes(" ")) forms.push(name.replace(/ /g, "  "), name.replace(/ /g, "​ "), name.replace(/ /g, "\n"));
      for (const form of forms) {
        for (const ext of ["jsonl", "json", "mjs", "md", "txt"]) {
          const file = `f${n++}.${ext}`;
          writeFileSync(path.join(dir, file), `ok line\n${form}\n`);
          planted.push({ file, index: i, form });
        }
      }
    }
    const hits = scanFiles(dir, planted.map((p) => p.file));
    const caught = new Set(hits.map((h) => h.file));
    const missed = planted.filter((p) => !caught.has(p.file) && !p.form.includes("\n"));
    assert.deepEqual(missed.map((m) => `#${m.index} in ${m.file}`), []);
    // a name split across a line break is two lines of prose, not one name; only the same-line forms are required
    assert.ok(planted.length > 300);
    // the planted file's hit is on line 2, so line numbers are right
    assert.equal(hits.find((h) => h.file === "f0.jsonl")?.line, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a banned name in a file path is a hit", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "banned-scan-"));
  try {
    const sub = `${NAMES[0]}-notes`;
    mkdirSync(path.join(dir, sub));
    writeFileSync(path.join(dir, sub, "a.md"), "clean\n");
    const hits = scanFiles(dir, [`${sub}/a.md`]);
    assert.ok(hits.some((h) => h.line === 0), "path hit expected");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("look-alikes that are not the names stay clean", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "banned-scan-"));
  try {
    const lines = ["interest rate line items", "navigator.send" + "Rate"]; // ordinary prose; an unrelated identifier
    for (const name of NAMES.filter((x) => !x.includes(" "))) lines.push(`s${name}`, `${name}x`, `x${name}x`, `${name}9`);
    writeFileSync(path.join(dir, "clean.txt"), lines.join("\n") + "\n");
    const hits = scanFiles(dir, ["clean.txt"]);
    assert.deepEqual(hits.map((h) => `line ${h.line} #${h.index}`), [], "names with a letter or digit stuck on either side, and rate-line prose, stay clean");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a NUL-byte file is skipped as binary", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "banned-scan-"));
  try {
    writeFileSync(path.join(dir, "b.bin"), Buffer.concat([Buffer.from([0, 1, 2]), Buffer.from(` ${NAMES[0]} `)]));
    assert.deepEqual(scanFiles(dir, ["b.bin"]), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- W22: folded and glued forms. Every string is built at run time from the decoded list. ----
// Substitute letters are written as code points here, independent of the fold table in the scanner (an expected value
// derived from the code under test would pass by construction).
const sub = (map) => (name) => [...name].map((c) => (map[c] ? String.fromCodePoint(map[c]) : c)).join("");
const CYR = sub({ a: 0x430, c: 0x441, e: 0x435, i: 0x456, j: 0x458, o: 0x43e, p: 0x440, s: 0x455, x: 0x445, y: 0x443, A: 0x410, B: 0x412, C: 0x421, E: 0x415, H: 0x41d, I: 0x406, K: 0x41a, M: 0x41c, O: 0x41e, P: 0x420, S: 0x405, T: 0x422, X: 0x425, Y: 0x423 });
const GREEK = sub({ o: 0x3bf, i: 0x3b9, v: 0x3bd, k: 0x3ba, u: 0x3c5, A: 0x391, B: 0x392, E: 0x395, H: 0x397, I: 0x399, K: 0x39a, M: 0x39c, N: 0x39d, O: 0x39f, P: 0x3a1, T: 0x3a4, X: 0x3a7, Y: 0x3a5 });
const SMALLCAP = (name) => sub({ a: 0x1d00, b: 0x299, c: 0x1d04, d: 0x1d05, e: 0x1d07, g: 0x262, h: 0x29c, i: 0x26a, k: 0x1d0b, l: 0x29f, m: 0x1d0d, n: 0x274, o: 0x1d0f, p: 0x1d18, r: 0x280, t: 0x1d1b, u: 0x1d1c, v: 0x1d20, w: 0x1d21, y: 0x28f, z: 0x1d22 })(name.toLowerCase());
const FULL = (name) => [...name].map((c) => (c > " " && c <= "~" ? String.fromCharCode(c.charCodeAt(0) + 0xfee0) : c)).join("");
const cap = (w) => w[0].toUpperCase() + w.slice(1).toLowerCase();

function hitsFor(lines) {
  const dir = mkdtempSync(path.join(tmpdir(), "banned-scan-"));
  try {
    writeFileSync(path.join(dir, "t.txt"), lines.join("\n") + "\n");
    return scanFiles(dir, ["t.txt"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("W22 planted: separator, CamelCase, glued-suffix and look-alike forms of every name are hits", () => {
  const planted = [];
  NAMES.forEach((name, index) => {
    const words = name.split(/\s+/);
    if (words.length > 1) {
      for (const sep of ["-", "_", ".", "%20", " - ", "__", "\t"]) planted.push({ index, kind: `sep ${JSON.stringify(sep)}`, text: `see ${words.join(sep)} here` });
      planted.push({ index, kind: "camel glued", text: `x ${words.map(cap).join("")}.` });
      planted.push({ index, kind: "lower glued", text: words.join("").toLowerCase() });
    }
    if (!isAcronym(name)) planted.push({ index, kind: "suffix glued", text: `the ${name}Financial group` });
    for (const [kind, fn] of [["cyrillic", CYR], ["greek", GREEK], ["small caps", SMALLCAP], ["full-width", FULL]]) {
      const form = fn(name);
      if (form === name && kind !== "small caps") continue; // no letter of this name has that substitute
      planted.push({ index, kind, text: `a ${form} b` });
      if (words.length > 1) planted.push({ index, kind: `${kind} + hyphen`, text: fn(words.join("-")) });
    }
  });
  assert.ok(planted.length > 150, `only ${planted.length} planted forms`);
  const missed = [];
  for (const p of planted) {
    const hits = hitsFor([p.text]);
    if (!hits.some((h) => h.index === p.index)) missed.push(`#${p.index} ${p.kind}`);
  }
  assert.deepEqual(missed, []);
});

test("W22 planted: the homoglyph forms really contain non-ASCII letters and the name is no ASCII hit by itself", () => {
  const sample = NAMES.find((n) => /[aeo]/.test(n) && !isAcronym(n));
  assert.ok(/[^\x00-\x7f]/.test(CYR(sample)));
  assert.ok(/[^\x00-\x7f]/.test(FULL(sample)));
});

test("W22 clean: prose that only looks like a CamelCase name, and names with a letter glued before, stay clean", () => {
  const lines = ["the rate line", "clear path", "A clear path forward", "interest rate line items", "his rate  line"];
  for (const name of NAMES) {
    if (/\s/.test(name)) continue;
    const parts = name.match(/[A-Z][a-z]+|[A-Z]+(?![a-z])/g) ?? [];
    if (parts.length > 1) {
      const spaced = parts.join(" ");
      if (!NAMES.some((n) => n.toLowerCase() === spaced.toLowerCase())) lines.push(`${spaced}`, `${spaced.toLowerCase()}`, `a ${parts.join("-")}`, `a ${parts.join("_")}`);
    }
    lines.push(`send${name}`, `navigator.send${name}.x`, `${name}lowercase`, `${name}9`);
    if (isAcronym(name)) lines.push(`${name}Report`, `${name}Financial`, `${name}X`);
  }
  assert.ok(lines.length > 20);
  assert.deepEqual(hitsFor(lines).map((h) => `line ${h.line} #${h.index}`), []);
});

test("W22 clean: look-alike letters in ordinary words and a name-free sentence stay clean", () => {
  const lines = ["Привет, как дела? Это обычный русский текст про данные и конвейеры.", "Αυτό είναι ένα κείμενο στα ελληνικά για τη μηχανική δεδομένων.", "ＦＵＬＬ ｗｉｄｔｈ ｔｅｘｔ ａｂｏｕｔ ｐｉｐｅｌｉｎｅｓ", "naïve café résumé", "ʟɪᴛᴛʟᴇ ᴛᴇxᴛ"];
  assert.deepEqual(hitsFor(lines), []);
});

// ---- W24: letter-by-letter and emphasis-split forms. Every string is built at run time from the decoded list. ----
const letters = (name) => [...name.replace(/\s+/g, "")];
const halves = (name) => {
  const l = letters(name);
  const k = Math.ceil(l.length / 2);
  return [l.slice(0, k).join(""), l.slice(k).join("")];
};
const W24_KINDS = (name) => {
  const l = letters(name);
  const [a, b] = halves(name);
  const words = name.split(/\s+/);
  return [
    ["spaced", l.join(" ")],
    ["spaced lower", l.join(" ").toLowerCase()],
    ["spaced upper", l.join(" ").toUpperCase()],
    ["dotted", l.join(".")],
    ["hyphenated", l.join("-")],
    ["backslash", l.join("\\")],
    ["underscored", l.join("_")],
    ["asterisked", l.join("*")],
    ["spaced inside a sentence", `see ${l.join(" ")} here`],
    ["spaced after an article", `a ${l.join(" ")}`],
    ["spaced in quotes", `"${l.join(" ")}"`],
    ["emphasis bold split", `${a}**${b}`],
    ["emphasis italic split", `${a}*${b}`],
    ["emphasis strike split", `${a}~~${b}`],
    ["emphasis code split", `${a}\`${b}`],
    ...(words.length > 1 ? [["emphasis per word", words.map((w) => `**${w}**`).join(" ")]] : []),
  ];
};

test("W24 planted: letter-spaced, dotted, hyphenated, backslash and emphasis-split forms of every name are hits", () => {
  const missed = [];
  let total = 0;
  NAMES.forEach((name, index) => {
    for (const [kind, text] of W24_KINDS(name)) {
      total++;
      if (!hitsFor([text]).some((h) => h.index === index)) missed.push(`#${index} ${kind}`);
    }
  });
  assert.ok(total > 250, `only ${total} planted forms`);
  assert.deepEqual(missed, []);
});

test("W24 planted: the same forms in a table cell, a list item, a comment and a path are hits", () => {
  const name = NAMES.find((n) => !isAcronym(n) && !/\s/.test(n));
  const idx = NAMES.indexOf(name);
  const l = letters(name);
  for (const text of [`| ${l.join(" ")} | x |`, `- **${halves(name)[0]}**${halves(name)[1]}`, `<!-- ${l.join(".")} -->`]) {
    assert.ok(hitsFor([text]).some((h) => h.index === idx), `form of ${text.length} chars, name #${idx}`);
  }
  const dir = mkdtempSync(path.join(tmpdir(), "banned-scan-"));
  try {
    writeFileSync(path.join(dir, `${l.join("-")}.md`), "clean\n");
    assert.ok(scanFiles(dir, [`${l.join("-")}.md`]).some((h) => h.line === 0 && h.index === idx), "path hit expected");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("W24 clean: single letters, emphasis and snake_case that are not a name stay clean", () => {
  const lines = [
    "a b c d e f g h", "x-y-z", "e.g. i.e. and so on", "option a, option b or option c", "plan A B C D", "p.q.r.s.t.u",
    "**bold** text and *italic* text and ~~gone~~ and `code`", "snake_case_name and another_one_here", "__init__ and __dirname", "see **Section 3** and *Figure 2*",
    "S.M.A.R.T goals", "grade A - B - C", "L I S T of things", "p a g e number", "n o t e",
  ];
  assert.deepEqual(hitsFor(lines).map((h) => `line ${h.line} #${h.index}`), []);
});
