// Transcript signing (H3, D65). Each assistant turn carries the HMAC of the transcript up to and including it.
import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";

const PREFIX = "v1.";

// CHAT_SIGNING_SECRET (>= 32 chars) wins; else HKDF of the API key; else null. Never logs or returns the API key.
export function signingKey(env = {}) {
  const secret = typeof env.CHAT_SIGNING_SECRET === "string" ? env.CHAT_SIGNING_SECRET.trim() : "";
  if (secret.length >= 32) return Buffer.from(secret);
  const api = typeof env.ANTHROPIC_API_KEY === "string" ? env.ANTHROPIC_API_KEY.trim() : "";
  if (api) return Buffer.from(hkdfSync("sha256", api, "pf-chat", "transcript-sig-v1", 32));
  return null;
}

export function signTranscript(key, messages) {
  const canonical = JSON.stringify(messages.map(({ role, content }) => [role, content]));
  return PREFIX + createHmac("sha256", key).update(canonical).digest("base64url");
}

// Fail closed: anything that is not an array of { role: string, content: string } objects is false, never a throw.
const wellFormed = (m) => m !== null && typeof m === "object" && typeof m.role === "string" && typeof m.content === "string";

export function verifyTranscript(key, messages) {
  if (!Array.isArray(messages) || !messages.every(wellFormed)) return false;
  for (let i = 0; i < messages.length; i++) {
    if (messages[i].role !== "assistant") continue;
    const got = messages[i].sig;
    if (typeof got !== "string") return false;
    const a = Buffer.from(got);
    const b = Buffer.from(signTranscript(key, messages.slice(0, i + 1)));
    if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  }
  return true;
}
