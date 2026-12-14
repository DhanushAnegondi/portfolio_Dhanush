import { test } from "node:test";
import assert from "node:assert/strict";
import { createLineParser, readNdjson } from "../../lib/chat-ui/ndjson.js";

const enc = new TextEncoder();
const streamOf = (chunks) =>
  new ReadableStream({
    start(c) {
      for (const ch of chunks) c.enqueue(typeof ch === "string" ? enc.encode(ch) : ch);
      c.close();
    },
  });

test("a line split across two chunks is parsed once, when its newline arrives", () => {
  const p = createLineParser();
  assert.deepEqual(p.push('{"type":"stage","sta'), []);
  assert.deepEqual(p.push('ge":"read"}\n'), [{ type: "stage", stage: "read" }]);
  assert.deepEqual(p.flush(), []);
});

test("several lines in one chunk come out in order; a trailing partial line waits", () => {
  const p = createLineParser();
  const out = p.push('{"a":1}\n{"a":2}\n{"a":');
  assert.deepEqual(out, [{ a: 1 }, { a: 2 }]);
  assert.deepEqual(p.push("3}\n"), [{ a: 3 }]);
});

test("CRLF line ends, blank lines and malformed lines are skipped without throwing", () => {
  const p = createLineParser();
  assert.deepEqual(p.push('{"a":1}\r\n\r\nnot json\n{"a":2}\n'), [{ a: 1 }, { a: 2 }]);
});

test("a final line with no newline is returned by flush", () => {
  const p = createLineParser();
  assert.deepEqual(p.push('{"type":"done"}'), []);
  assert.deepEqual(p.flush(), [{ type: "done" }]);
  assert.deepEqual(p.flush(), []);
});

test("non-object JSON lines (numbers, arrays, null) are not events", () => {
  const p = createLineParser();
  assert.deepEqual(p.push("1\n[1]\nnull\n\"s\"\n"), []);
});

test("readNdjson delivers events per line, in order, across arbitrary chunk cuts", async () => {
  const text = '{"type":"stage","stage":"read"}\n{"type":"stage","stage":"search","passages":12}\n{"type":"done","reply":"ok"}\n';
  const bytes = enc.encode(text);
  // one byte per chunk is the worst case for splitting
  const chunks = Array.from(bytes, (b) => Uint8Array.of(b));
  const got = [];
  await readNdjson(streamOf(chunks), (e) => got.push(e));
  assert.deepEqual(got.map((e) => e.type), ["stage", "stage", "done"]);
  assert.equal(got[1].passages, 12);
});

test("a multi-byte character cut between two chunks survives", async () => {
  const bytes = enc.encode('{"type":"done","reply":"caf\u00e9 \u2014 ok"}\n');
  const cut = bytes.indexOf(0xc3) + 1; // between the two bytes of the e-acute
  const got = [];
  await readNdjson(streamOf([bytes.slice(0, cut), bytes.slice(cut)]), (e) => got.push(e));
  assert.equal(got[0].reply, "caf\u00e9 \u2014 ok");
});

test("readNdjson flushes an unterminated last line", async () => {
  const got = [];
  await readNdjson(streamOf(['{"type":"stage","stage":"read"}\n{"type":"done"}']), (e) => got.push(e.type));
  assert.deepEqual(got, ["stage", "done"]);
});
