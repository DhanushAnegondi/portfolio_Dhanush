// The /api/chat request. The body is built through toApiMessages (lib/chat/payload.js), never from the UI
// list: the greeting, error lines and failed questions stay out, assistant turns keep their sig and user
// turns lose theirs.
import { toApiMessages } from "../chat/payload.js";

export function buildRequest(uiMessages) {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: toApiMessages(uiMessages) }),
  };
}

// fetchFn is injectable so tests never touch the network. Status 0 = the request itself failed.
export async function postChat(uiMessages, fetchFn = globalThis.fetch) {
  let res;
  try {
    res = await fetchFn("/api/chat", buildRequest(uiMessages));
  } catch {
    return { status: 0, data: null };
  }
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}
