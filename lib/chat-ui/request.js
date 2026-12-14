// The /api/chat request. The body is built through toApiMessages (lib/chat/payload.js), never from the UI
// list: the greeting, error lines and failed questions stay out, assistant turns keep their sig and user
// turns lose theirs.
import { toApiMessages } from "../chat/payload.js";
import { readNdjson } from "./ndjson.js";

export function buildRequest(uiMessages) {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json", accept: "application/x-ndjson" },
    body: JSON.stringify({ messages: toApiMessages(uiMessages) }),
  };
}

const isNdjson = (res) => /application\/x-ndjson/i.test(res.headers?.get?.("content-type") ?? "") && typeof res.body?.getReader === "function";

// Reads the stream: stage and sources events go to onEvent as they arrive; the terminal done or error
// event becomes the same { status, data } a JSON reply would. A stream that ends without one failed.
async function readStream(res, onEvent) {
  let result = { status: 0, data: null };
  try {
    await readNdjson(res.body, (e) => {
      if (e.type === "done") {
        const { type, ...data } = e;
        result = { status: 200, data };
      } else if (e.type === "error") {
        result = { status: Number.isInteger(e.status) ? e.status : 500, data: { error: e.error } };
      } else if (e.type === "stage" || e.type === "sources") {
        onEvent?.(e);
      }
    });
  } catch {
    return { status: 0, data: null };
  }
  return result;
}

// fetchFn is injectable so tests never touch the network. Status 0 = the request itself failed.
// A non-NDJSON answer (a pre-stream refusal, or an older server) is read as JSON, as before.
export async function postChat(uiMessages, fetchFn = globalThis.fetch, onEvent) {
  let res;
  try {
    res = await fetchFn("/api/chat", buildRequest(uiMessages));
  } catch {
    return { status: 0, data: null };
  }
  if (res.status === 200 && isNdjson(res)) return readStream(res, onEvent);
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}
