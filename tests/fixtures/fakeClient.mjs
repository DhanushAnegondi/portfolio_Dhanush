// Offline stand-in for the Anthropic client. Records every request; replays scripted replies.
// Not a test file: it only exports helpers.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
export const KB_SAMPLE = readFileSync(path.join(here, "kb.sample.md"), "utf8");
export const FAKE_KEY = "sk-ant-api03-FAKEKEY-for-tests-only-0123456789";

export function textReply(text, extra = {}) {
  return {
    id: "msg_fake",
    model: "claude-sonnet-5-5",
    stop_reason: "end_turn",
    content: [{ type: "text", text }],
    usage: {
      input_tokens: 40,
      output_tokens: 60,
      cache_read_input_tokens: 2500,
      cache_creation_input_tokens: 0,
    },
    ...extra,
  };
}

export function refusalReply() {
  return {
    id: "msg_fake",
    model: "claude-sonnet-5-5",
    stop_reason: "refusal",
    stop_details: { type: "refusal", category: "general_harms", explanation: "x" },
    content: [],
    usage: { input_tokens: 40, output_tokens: 0 },
  };
}

// The profile gate (T4g) is a separate Haiku call. Calls to it are answered here and recorded in
// , so  and  still describe the answer model only.  is a label
// ("PROFILE" | "OTHER"), a reply object, an Error, a function(params) -> any, or an array of those.
export const GATE_MODEL_ID = "claude-haiku-5-5";
export function gateReply(label) {
  return textReply(JSON.stringify({ label }), { model: GATE_MODEL_ID, usage: { input_tokens: 300, output_tokens: 8 } });
}

// script: array of (string | reply object | Error | function(params) -> any), consumed in order.
export function makeFakeClient(script, { gate = "PROFILE" } = {}) {
  const requests = [];
  const gateRequests = [];
  const gateScript = Array.isArray(gate) ? [...gate] : null;
  let i = 0;
  const client = {
    requests,
    gateRequests,
    beta: {
      messages: {
        async create(params) {
          if (params.model === GATE_MODEL_ID) {
            gateRequests.push(structuredClone(params));
            let g = gateScript ? (gateScript.length > 1 ? gateScript.shift() : gateScript[0]) : gate;
            if (typeof g === "function") g = await g(params);
            if (g instanceof Error) throw g;
            return typeof g === "string" ? gateReply(g) : g;
          }
          requests.push(structuredClone(params));
          if (i >= script.length) throw new Error("fake client: script exhausted");
          let step = script[i++];
          if (typeof step === "function") step = await step(params);
          if (step instanceof Error) throw step;
          return typeof step === "string" ? textReply(step) : step;
        },
      },
    },
  };
  return client;
}

export function makeRequest(body, { origin = "http://localhost:3000", ip = "203.0.113.7", raw } = {}) {
  const headers = new Headers({ "content-type": "application/json", "x-forwarded-for": ip });
  if (origin !== null) headers.set("origin", origin);
  return new Request("http://localhost:3000/api/chat", {
    method: "POST",
    headers,
    body: raw ?? JSON.stringify(body),
  });
}

export const kbLoader = async () => ({ text: KB_SAMPLE, hash: "fixture-hash" });
