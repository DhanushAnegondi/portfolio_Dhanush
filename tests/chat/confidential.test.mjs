// O1-F1: the current employer and client are confidential. Names come from lib/chat/banned.js through
// {{BANNED_n}} placeholders (2 = employer, 3 = client); no name is written in this file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { claimCheck } from "../../lib/chat/claimCheck.js";
import { fillBanned, BANNED_NAMES, KB_BANNED_NAMES } from "../../lib/chat/banned.js";
import { RULES, buildSystem } from "../../lib/chat/prompt.js";
import { KB_TEXT } from "../../lib/kb.generated.js";
import { DEFAULT_SUGGESTIONS } from "../../lib/chat-ui/suggestions.js";
import { foldedMatcher } from "../../lib/text/fold.js";

const EMPLOYER = fillBanned("{{BANNED_2}}");
const CLIENT = fillBanned("{{BANNED_3}}");
const hasName = foldedMatcher([EMPLOYER, CLIENT, `${EMPLOYER} Technologies`, `${CLIENT} Insurance`, `${CLIENT} Group`]);

const SPELLINGS = [
  EMPLOYER,
  EMPLOYER.toUpperCase(),
  `${EMPLOYER} Technologies`,
  CLIENT,
  CLIENT.toLowerCase(),
  CLIENT.replace(" ", ""),
  `${CLIENT} Insurance`,
  `${CLIENT} Group`,
  [...CLIENT].join("​"),
  [...EMPLOYER].join("‍"),
  CLIENT.replace(" ", "​ "),
];

test("the placeholders resolve to real names", () => {
  assert.ok(EMPLOYER.length > 3 && !EMPLOYER.includes("{{"));
  assert.ok(CLIENT.length > 3 && !CLIENT.includes("{{"));
});

test("(a) an answer naming the employer or client, in any spelling, is a hard block", () => {
  for (const [i, s] of SPELLINGS.entries()) {
    const r = claimCheck(`He is a Senior Data Engineer at ${s}, working on claims pipelines.`, KB_TEXT, []);
    assert.equal(r.ok, false, `spelling #${i} passed`);
    assert.equal(r.hard, true, `spelling #${i} not a hard block`);
    assert.ok(r.violations.some((v) => v.type === "banned"), `spelling #${i} no banned violation`);
  }
});

test("(a) the block holds when the visitor typed the name first", () => {
  const r = claimCheck(`Yes, he works at ${CLIENT}.`, KB_TEXT, [`Does he work at ${CLIENT}?`]);
  assert.equal(r.hard, true);
});

test("(a) both names are in both banned lists", () => {
  for (const n of [EMPLOYER, CLIENT, `${CLIENT} Insurance`, `${CLIENT} Group`, `${EMPLOYER} Technologies`]) {
    assert.ok(BANNED_NAMES.includes(n), "claim-check list missing an entry");
    assert.ok(KB_BANNED_NAMES.includes(n), "kb list missing an entry");
  }
});

test("claim check against the real built KB: the confidential wording passes, a name does not", () => {
  const good = claimCheck("He is a Senior Data Engineer with a confidential client, on a shared data platform team, since Sept 2025.", KB_TEXT, []);
  assert.equal(good.ok, true, JSON.stringify(good.violations));
  assert.equal(claimCheck(`He is a Senior Data Engineer with ${CLIENT}.`, KB_TEXT, []).hard, true);
});

test("(b) check:kb fails on a temp kb fixture that names either, and passes on a clean one", () => {
  const script = fileURLToPath(new URL("../../scripts/check-kb.mjs", import.meta.url));
  const run = (body) => {
    const root = mkdtempSync(join(tmpdir(), "kbfix-"));
    try {
      mkdirSync(join(root, "kb"));
      writeFileSync(join(root, "kb", "profile.md"), `---\nslug: profile\nkind: profile\nsources:\n  - fixture\n---\n\n# Profile\n\n${body}\n`);
      try {
        execFileSync(process.execPath, [script, "--root", root], { encoding: "utf8", stdio: "pipe" });
        return { code: 0, out: "" };
      } catch (e) {
        return { code: e.status, out: String(e.stdout) + String(e.stderr) };
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  };
  assert.equal(run("He works for a confidential client.").code, 0);
  for (const name of [EMPLOYER, `${EMPLOYER} Technologies`, CLIENT, `${CLIENT} Insurance`]) {
    const r = run(`He works at ${name}.`);
    assert.equal(r.code, 1, "check-kb accepted a banned name");
    assert.match(r.out, /banned name/);
    assert.ok(!hasName(r.out) || /banned name/.test(r.out));
  }
});

test("(b) the gitignored local-only kb/PROVENANCE.md may hold the confidential names; no other banned name", () => {
  const script = fileURLToPath(new URL("../../scripts/check-kb.mjs", import.meta.url));
  const run = (row) => {
    const root = mkdtempSync(join(tmpdir(), "kbfix-"));
    try {
      mkdirSync(join(root, "kb"));
      writeFileSync(join(root, "kb", "profile.md"), "---\nslug: profile\nkind: profile\nsources:\n  - fixture\n---\n\n# Profile\n");
      writeFileSync(join(root, "kb", "PROVENANCE.md"), `| fact | value | source | date |\n| --- | --- | --- | --- |\n| ${row} | x | kb/profile.md | 2026-12-10 |\n`);
      try {
        execFileSync(process.execPath, [script, "--root", root], { encoding: "utf8", stdio: "pipe" });
        return 0;
      } catch (e) {
        return e.status;
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  };
  assert.equal(run(`employer ${EMPLOYER}, client ${CLIENT}`), 0);
  assert.equal(run(fillBanned("employer {{BANNED_0}}")), 1);
});

test("(c) the prompt carries the confidentiality rule and neither name", () => {
  assert.match(RULES, /confidential client/i);
  assert.match(RULES, /never name/i);
  assert.match(RULES, /confirm or deny/i);
  assert.equal(hasName(RULES), false);
  assert.equal(hasName(JSON.stringify(buildSystem(KB_TEXT))), false);
});

test("(d) lib/kb.generated.js text holds neither name", () => {
  assert.equal(hasName(KB_TEXT), false);
});

test("suggestion chips name neither, and one asks about the current role", () => {
  assert.equal(hasName(DEFAULT_SUGGESTIONS.join("\n")), false);
  assert.ok(DEFAULT_SUGGESTIONS.includes("What does he do in his current role?"));
});
