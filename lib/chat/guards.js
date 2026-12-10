import { MAX_TURNS, MAX_USER_CHARS, MAX_ASSISTANT_CHARS, MAX_TOKENS, QUOTA_REPLY } from "./config.js";
import { normalize } from "./shield.js";
import { verifyTranscript } from "./integrity.js";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function normaliseOrigin(value) {
  try {
    const u = new URL(value.trim());
    return `${u.protocol}//${u.host}`;
  } catch {
    return null;
  }
}

// Browsers always send Origin on a cross-origin POST. Missing or "null" is rejected.
export function isAllowedOrigin(origin, env = process.env) {
  if (!origin || origin === "null") return false;
  let u;
  try {
    u = new URL(origin);
  } catch {
    return false;
  }
  // Localhost is a development convenience only; production lists its origins in ALLOWED_ORIGINS.
  if (env.NODE_ENV !== "production" && LOCAL_HOSTS.has(u.hostname) && (u.protocol === "http:" || u.protocol === "https:")) return true;
  const allowed = (env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((s) => normaliseOrigin(s))
    .filter(Boolean);
  return allowed.includes(`${u.protocol}//${u.host}`);
}


const fail = (status, error, code) => ({ ok: false, status, error, ...(code ? { code } : {}) });

export const SIG_ERROR = "This conversation could not be verified. Please start a new one.";

// Spec s2 step 2: the body must be declared JSON, so a cross-site form post (text/plain, multipart) is refused.
export function isJsonContentType(header) {
  return /^application\/json\s*(;|$)/i.test(String(header ?? "").trim());
}

// Returns {ok:true, messages} or {ok:false, status, error, code?, quota?}. A turn is one user message. Roles must
// alternate, start and end with the user. User content comes back normalized (the text every later layer and the
// model see); assistant turns come back byte for byte with their `sig`, which the caller strips before the model.
// Order inside this step (spec s2 step 5): shape, alternation, last is user, 4th question (429), lengths (413),
// then the transcript signature (400). `key` is the signing key; without one no assistant turn can verify.
export function validateMessages(body, { key } = {}) {
  const list = body?.messages;
  if (!Array.isArray(list) || list.length === 0) return fail(400, "Send a non-empty messages array.");
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    const role = m?.role;
    if ((role !== "user" && role !== "assistant") || typeof m?.content !== "string") {
      return fail(400, "Each message needs a role (user or assistant) and string content.");
    }
    if (role !== (i % 2 === 0 ? "user" : "assistant")) {
      return fail(400, "Messages must alternate user, assistant, user.");
    }
    out.push(role === "user" ? { role, content: normalize(m.content) } : { role, content: m.content, ...(typeof m.sig === "string" ? { sig: m.sig } : {}) });
  }
  if (out.at(-1).role !== "user") return fail(400, "The last message must be from the user.");
  const userTurns = out.filter((m) => m.role === "user").length;
  if (userTurns > MAX_TURNS) return { ...fail(429, QUOTA_REPLY, "turn_cap"), quota: true };
  for (const m of out) {
    const cap = m.role === "user" ? MAX_USER_CHARS : MAX_ASSISTANT_CHARS;
    if ([...m.content].length > cap) return fail(413, `Messages are limited to ${cap} characters.`, "chars");
    if (m.role === "user" && !m.content) return fail(400, "Messages cannot be empty.");
  }
  if (out.some((m) => m.role === "assistant") && (!key || !verifyTranscript(key, out))) return fail(400, SIG_ERROR, "sig");
  return { ok: true, messages: out };
}

export function capMaxTokens(requested) {
  const n = Number(requested);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), MAX_TOKENS) : MAX_TOKENS;
}

// "1.2.3.4:5678" -> "1.2.3.4"; "[2001:db8::1]:443" -> "2001:db8::1". A bare IPv6 address has several colons and is left alone.
// A port left on would make every visitor behind such a proxy a different (or all the same "unknown") quota key.
function stripPort(addr) {
  const bracket = addr.match(/^\[([^\]]*)\](?::\d+)?$/);
  if (bracket) return bracket[1];
  const v4 = addr.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
  return v4 ? v4[1] : addr;
}

// Behind Vercel the first x-forwarded-for entry is the client. Elsewhere it is client-controlled,
// so run behind a proxy that overwrites it.
export function clientIp(headers) {
  const xff = headers.get("x-forwarded-for");
  if (xff) return stripPort(xff.split(",")[0].trim()) || "unknown";
  return stripPort(headers.get("x-real-ip")?.trim() ?? "") || "unknown";
}
