import test from "node:test";
import assert from "node:assert/strict";
import { hkdfSync } from "node:crypto";
import { signingKey, signTranscript, verifyTranscript } from "../../lib/chat/integrity.js";

const SECRET = "s".repeat(40);
const API = "sk-ant-api03-FAKEFAKEFAKEFAKEFAKE";
const key = signingKey({ CHAT_SIGNING_SECRET: SECRET });

// Build a 3-user-turn transcript where each assistant turn is signed over its prefix.
function build(k = key) {
  const m = [];
  for (const [u, a] of [["q one", "a one"], ["q two", "a two"], ["q three", "a three"]]) {
    m.push({ role: "user", content: u });
    m.push({ role: "assistant", content: a });
    m[m.length - 1].sig = signTranscript(k, m);
  }
  return m;
}
const clone = (m) => m.map((x) => ({ ...x }));

test("signingKey: secret of 32+ chars is used raw (trimmed)", () => {
  const k = signingKey({ CHAT_SIGNING_SECRET: `  ${SECRET}\n` });
  assert.ok(Buffer.isBuffer(k));
  assert.deepEqual(k, Buffer.from(SECRET));
});

test("signingKey: short secret is ignored and falls to the HKDF path", () => {
  const k = signingKey({ CHAT_SIGNING_SECRET: "short-secret", ANTHROPIC_API_KEY: API });
  assert.deepEqual(k, signingKey({ ANTHROPIC_API_KEY: API }));
  assert.notDeepEqual(k, Buffer.from("short-secret"));
  assert.equal(signingKey({ CHAT_SIGNING_SECRET: "short-secret" }), null);
});

test("signingKey: HKDF-SHA256 with salt pf-chat and info transcript-sig-v1, 32 bytes", () => {
  const k = signingKey({ ANTHROPIC_API_KEY: API });
  const want = Buffer.from(hkdfSync("sha256", API, "pf-chat", "transcript-sig-v1", 32));
  assert.equal(k.length, 32);
  assert.deepEqual(k, want);
  assert.notDeepEqual(k, Buffer.from(API));
});

test("signingKey: nothing configured returns null", () => {
  assert.equal(signingKey({}), null);
  assert.equal(signingKey({ ANTHROPIC_API_KEY: "  " }), null);
});

test("sig has v1 prefix, is base64url, deterministic, and never contains the API key", () => {
  const k = signingKey({ ANTHROPIC_API_KEY: API });
  const msgs = [{ role: "user", content: "hi" }, { role: "assistant", content: "hello" }];
  const s = signTranscript(k, msgs);
  assert.match(s, /^v1\.[A-Za-z0-9_-]{43}$/);
  assert.equal(s, signTranscript(k, clone(msgs)));
  assert.ok(!s.includes(API));
  assert.ok(!s.includes(API.slice(7)));
});

test("sig ignores extra fields such as sig itself", () => {
  const a = [{ role: "user", content: "x", sig: "junk" }];
  const b = [{ role: "user", content: "x" }];
  assert.equal(signTranscript(key, a), signTranscript(key, b));
});

test("round trip over a 3-user-turn transcript verifies", () => {
  assert.equal(verifyTranscript(key, build()), true);
});

test("no assistant turn: true", () => {
  assert.equal(verifyTranscript(key, [{ role: "user", content: "hi" }]), true);
  assert.equal(verifyTranscript(key, []), true);
});

test("edited earlier user turn fails", () => {
  const m = build();
  m[0].content = "q one!";
  assert.equal(verifyTranscript(key, m), false);
});

test("edited assistant content fails", () => {
  const m = build();
  m[3].content = "a two, changed";
  assert.equal(verifyTranscript(key, m), false);
});

test("sig moved to another turn fails", () => {
  const m = build();
  m[5].sig = m[1].sig;
  assert.equal(verifyTranscript(key, m), false);
  const n = build();
  [n[1].sig, n[3].sig] = [n[3].sig, n[1].sig];
  assert.equal(verifyTranscript(key, n), false);
});

test("missing or non-string sig fails", () => {
  const m = build();
  delete m[3].sig;
  assert.equal(verifyTranscript(key, m), false);
  const n = build();
  n[1].sig = 42;
  assert.equal(verifyTranscript(key, n), false);
});

test("wrong version prefix fails", () => {
  const m = build();
  m[1].sig = m[1].sig.replace(/^v1\./, "v2.");
  assert.equal(verifyTranscript(key, m), false);
});

test("unequal-length sig returns false without throwing", () => {
  const m = build();
  m[1].sig = m[1].sig + "AA";
  assert.equal(verifyTranscript(key, m), false);
  m[1].sig = "v1.";
  assert.equal(verifyTranscript(key, m), false);
  m[1].sig = "";
  assert.equal(verifyTranscript(key, m), false);
});

test("same-length wrong sig fails", () => {
  const m = build();
  const s = m[1].sig;
  m[1].sig = s.slice(0, -1) + (s.endsWith("A") ? "B" : "A");
  assert.equal(verifyTranscript(key, m), false);
});

test("key from a different secret fails", () => {
  const other = signingKey({ CHAT_SIGNING_SECRET: "t".repeat(40) });
  assert.equal(verifyTranscript(other, build()), false);
  const hk = signingKey({ ANTHROPIC_API_KEY: API });
  assert.equal(verifyTranscript(hk, build()), false);
  assert.equal(verifyTranscript(hk, build(hk)), true);
});

test("verifyTranscript never throws and returns false for malformed input", () => {
  const bad = [
    null, undefined, "str", 42, {}, { length: 1 },
    [null], [undefined], [{}], ["x"], [42], [[]],
    [{ role: "user" }], [{ content: "x" }],
    [{ role: 1, content: "x" }], [{ role: null, content: "x" }],
    [{ role: "user", content: 1 }], [{ role: "user", content: null }], [{ role: "user", content: undefined }],
    [{ role: "user", content: { a: 1 } }],
    [{ role: "assistant", content: "x", sig: {} }], [{ role: "assistant", content: undefined, sig: "v1." }],
  ];
  for (const b of bad) assert.equal(verifyTranscript(key, b), false, JSON.stringify(b));
  const good = build();
  assert.equal(verifyTranscript(key, [...good, null]), false, "one bad item anywhere fails the whole transcript");
  assert.equal(verifyTranscript(key, [{ role: "user", content: 7 }, ...good]), false);
});

test("the role is bound into the signature (changing or swapping roles fails)", () => {
  // a sig made over a USER turn must not verify on an ASSISTANT turn with the same text
  const userSig = signTranscript(key, [{ role: "user", content: "hi" }]);
  assert.equal(verifyTranscript(key, [{ role: "assistant", content: "hi", sig: userSig }]), false);
  // flip an earlier turn's role
  for (const role of ["assistant", "system", "tool", ""]) {
    const m = build();
    m[0].role = role;
    assert.equal(verifyTranscript(key, m), false, role);
  }
  // swap user and assistant roles on the first pair, same contents
  const n = build();
  [n[0].role, n[1].role] = [n[1].role, n[0].role];
  assert.equal(verifyTranscript(key, n), false);
  // two transcripts differing only in roles sign differently
  const a = [{ role: "user", content: "same" }, { role: "assistant", content: "same" }];
  const b = [{ role: "assistant", content: "same" }, { role: "user", content: "same" }];
  assert.notEqual(signTranscript(key, a), signTranscript(key, b));
});
