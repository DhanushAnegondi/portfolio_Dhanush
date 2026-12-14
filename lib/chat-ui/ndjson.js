// NDJSON reading for the chat stream. The parser is pure (text in, events out) so a line cut across chunks
// is testable without a network; readNdjson wires it to a fetch body.

// push(text) returns every complete line parsed so far; the unfinished tail waits for the next push.
// Blank lines, malformed JSON and non-object values are skipped: one bad line never kills the stream.
export function createLineParser() {
  let tail = "";
  const parse = (line) => {
    const s = line.trim();
    if (!s) return [];
    try {
      const v = JSON.parse(s);
      return v && typeof v === "object" && !Array.isArray(v) ? [v] : [];
    } catch {
      return [];
    }
  };
  return {
    push(text) {
      const parts = (tail + text).split("\n");
      tail = parts.pop();
      return parts.flatMap(parse);
    },
    flush() {
      const rest = tail;
      tail = "";
      return parse(rest);
    },
  };
}

// Reads a ReadableStream of bytes. TextDecoder runs in stream mode so a multi-byte character cut between
// two chunks is not mangled. Rejects if the stream errors; the caller decides what that means.
export async function readNdjson(body, onEvent) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const parser = createLineParser();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parser.push(decoder.decode(value, { stream: true })).forEach(onEvent);
    }
    parser.push(decoder.decode()).forEach(onEvent);
    parser.flush().forEach(onEvent);
  } finally {
    reader.releaseLock?.();
  }
}
