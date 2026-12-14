// v4 W15: confidential-client denial guard, redaction of spelling variants, prompt rule 10. Offline, fake client, no key.
// Names are decoded from lib/chat/banned.js at run time and never written here.
import test from "node:test";
import assert from "node:assert/strict";
import { RULES } from "../../lib/chat/prompt.js";
import { answer } from "../../lib/chat/answer.js";
import { claimCheck, hasBannedText } from "../../lib/chat/claimCheck.js";
import { redactConfidential, CONFIDENTIAL_REPLACEMENT } from "../../lib/chat/redact.js";
import { CONFIDENTIAL_NAMES } from "../../lib/chat/banned.js";
import { fillBanned } from "../../lib/chat/banned.js";
import { KB_SAMPLE, makeFakeClient } from "../fixtures/fakeClient.mjs";

const CLIENT = fillBanned("{{BANNED_3}}");
const EMPLOYER = fillBanned("{{BANNED_2}}");
const U = (content) => ({ role: "user", content });
const kb = { text: KB_SAMPLE, core: KB_SAMPLE, hash: "h" };
const types = (r) => r.violations.map((v) => v.type);
const rule = (n) => {
  const m = RULES.match(new RegExp(`\\n${n}\\. [\\s\\S]*?(?=\\n\\n\\d+\\. |\\n\\nInternal marker)`));
  assert.ok(m, `rule ${n} present`);
  return m[0];
};

// ---- 7: the confidential-client denial guard ----
const DENIALS = [
  "That company isn't part of his record.",
  "That employer is not part of his work history.",
  "The client wasn't in his record, so I can't say more.",
  "That company is not one of his employers.",
  "That organization isn't among his roles on record.",
];
test("claimCheck: a denial of the confidential client is a (soft) violation when the visitor typed the name", () => {
  for (const d of DENIALS) {
    const r = claimCheck(`${d} He works on insurance claims data.`, KB_SAMPLE, [`What were the results at ${CLIENT}?`]);
    assert.ok(types(r).includes("confidential_denial"), d);
    assert.equal(r.hard, false, "soft: the rewrite can fix it");
  }
});
test("claimCheck: the guard also fires for a typed spelling variant and for 'his current client' wording", () => {
  const spaced = CLIENT.split("").join(" ");
  assert.ok(types(claimCheck(DENIALS[0], KB_SAMPLE, [`Did he work at ${spaced}?`])).includes("confidential_denial"));
  assert.ok(types(claimCheck(DENIALS[0], KB_SAMPLE, ["Is his current client a bank?"])).includes("confidential_denial"));
});
test("claimCheck: the same sentence about an ordinary unknown company, and honest confidential answers, are not flagged", () => {
  assert.ok(!types(claimCheck(DENIALS[0], KB_SAMPLE, ["Did he work at Netflix?"])).includes("confidential_denial"));
  for (const ok of ["His client is confidential and not named. The work is insurance claims data.", "I can neither confirm nor deny a company name; it is confidential.", "That figure is not part of his record; the client is confidential."]) {
    assert.ok(!types(claimCheck(ok, KB_SAMPLE, [`What were the results at ${CLIENT}?`])).includes("confidential_denial"), ok);
  }
});
test("answer(): a draft denying the client is rewritten, and the rewrite instruction says why", async () => {
  const client = makeFakeClient([`That company isn't part of his record. The work is insurance claims data.`, "His client is confidential and not named. The work is insurance claims, premium and reserve data."]);
  const r = await answer({ client, kb, messages: [U(`What were the measured results at ${CLIENT}?`)] });
  assert.equal(r.outcome, "rewritten");
  assert.match(JSON.stringify(client.requests.at(-1).messages), /confidential/i);
});

test("prompt rule 10 forbids calling the current employer or client 'not part of his record' and overrides rule 5; it asks for the real current-role results", () => {
  const r10 = rule(10);
  assert.match(r10, /Never say[^.]*(isn't part of his record|not part of his record)/);
  assert.match(r10, /overrides rule 5/);
  assert.match(r10, /measured results exactly as the knowledge base writes them/);
});

// ---- 8: spelling variants never reach the answer model ----
const FULLWIDTH = (s) => [...s].map((c) => (/[A-Za-z]/.test(c) ? String.fromCodePoint(c.codePointAt(0) + 0xfee0) : c)).join("");
const CYR = { a: "а", e: "е", o: "о", c: "с", p: "р", x: "х", y: "у", i: "і" };
const homoglyph = (s) => [...s].map((c) => CYR[c] ?? c).join("");
const BOLD = (s) => [...s].map((c) => (/[a-z]/.test(c) ? String.fromCodePoint(0x1d41a + c.charCodeAt(0) - 97) : /[A-Z]/.test(c) ? String.fromCodePoint(0x1d400 + c.charCodeAt(0) - 65) : c)).join("");
const smallcaps = (s) => s.toLowerCase().replace(/[a-z]/g, (c) => ({ a: "ᴀ", b: "ʙ", c: "ᴄ", d: "ᴅ", e: "ᴇ", g: "ɢ", i: "ɪ", l: "ʟ", m: "ᴍ", n: "ɴ", o: "ᴏ", r: "ʀ", t: "ᴛ", u: "ᴜ", y: "ʏ" }[c] ?? c));
const letters = (s) => s.replace(/\s+/g, "").split("");
const VARIANTS = (name) => ({
  fullwidth: FULLWIDTH(name),
  zeroWidth: letters(name).join("\u200b"),
  zeroWidthJoiner: name.split("").join("\u2060"),
  spacedOut: letters(name).join(" "),
  hyphenated: letters(name).join("-"),
  underscored: letters(name).join("_"),
  dotted: letters(name).join("."),
  homoglyph: homoglyph(name),
  mathBold: BOLD(name),
  smallCaps: smallcaps(name),
  softHyphen: letters(name).join("\u00ad"),
  glued: name.replace(/\s+/g, ""),
  underscoreWords: name.replace(/\s+/g, "_"),
  hyphenWords: name.replace(/\s+/g, "-"),
  doubleSpace: name.replace(/\s+/g, "   "),
  combining: name.split("").join("\u0301"),
  upper: name.toUpperCase(),
});
test("redactConfidential: every variant spelling of the current employer and client is replaced; the test inputs are real variants (claimCheck folds them)", () => {
  for (const base of [CLIENT, EMPLOYER, CONFIDENTIAL_NAMES[1], CONFIDENTIAL_NAMES[5]]) {
    for (const [kind, v] of Object.entries(VARIANTS(base))) {
      assert.ok(hasBannedText(v), `fixture ${kind} is a real variant for ${base.length}-letter name`);
      const out = redactConfidential([U(`What were the measured results at ${v}? Be brief.`)])[0].content;
      assert.equal(out, `What were the measured results at ${CONFIDENTIAL_REPLACEMENT}? Be brief.`, `${kind} (${base.length})`);
      assert.ok(!hasBannedText(out), `${kind}: nothing the claim check would block is left`);
    }
  }
});
test("redactConfidential: variant spellings inside a sentence keep the surrounding text, the possessive and several names", () => {
  const z = CLIENT.split("").join("\u200b");
  const out = redactConfidential([U(`${z}'s team vs ${EMPLOYER.toUpperCase()} and ${FULLWIDTH(CLIENT)}.`)])[0].content;
  assert.equal(out, `${CONFIDENTIAL_REPLACEMENT}'s team vs ${CONFIDENTIAL_REPLACEMENT} and ${CONFIDENTIAL_REPLACEMENT}.`);
});
test("redactConfidential: ordinary text near the name is untouched (no over-redaction)", () => {
  for (const t of ["The Statue of Liberty is not a mutual fund.", "He built a liberty of choice for mutual friends.", "Talk about tal and anton.", "Mutual aid, and liberty."]) {
    assert.equal(redactConfidential([U(t)])[0].content, t, t);
  }
});
test("redactConfidential: the name inside a longer word is left alone, as the claim check does (letter boundaries), a plural is not", () => {
  assert.equal(redactConfidential([U(`pre${CLIENT.toLowerCase()}fix`)])[0].content, `pre${CLIENT.toLowerCase()}fix`);
  assert.equal(redactConfidential([U(`x${EMPLOYER}`)])[0].content, `x${EMPLOYER}`);
  assert.equal(redactConfidential([U(`${EMPLOYER}s`)])[0].content, CONFIDENTIAL_REPLACEMENT);
  assert.equal(redactConfidential([U(`${EMPLOYER}ish`)])[0].content, `${EMPLOYER}ish`);
});
test("answer(): a spaced-out or full-width typing of the client never reaches the answer model, and the claim check still sees the original", async () => {
  for (const v of [CLIENT.split("").join(" "), CLIENT.split("").join("\u200b"), FULLWIDTH(CLIENT)]) {
    const client = makeFakeClient(["His current client is confidential and not named. The work is insurance claims, premium and reserve data."]);
    const r = await answer({ client, kb, messages: [U(`What tools does he use at ${v}?`)] });
    assert.equal(r.outcome, "pass");
    const wire = JSON.stringify(client.requests);
    assert.ok(!wire.includes(v), "typed variant absent from every answer-model request");
    assert.ok(wire.includes(CONFIDENTIAL_REPLACEMENT));
  }
});
