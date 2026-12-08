import { createChatHandler } from "../../../lib/chat/handler.js";

// Runs on the server only. ANTHROPIC_API_KEY is read from process.env inside lib/chat/client.js
// and never reaches the browser, a response body or a log line. The Anthropic SDK needs Node.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handler = createChatHandler();

export async function POST(req) {
  return handler(req);
}
