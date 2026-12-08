import { MAX_TURNS, MAX_USER_CHARS, MAX_ASSISTANT_CHARS, MAX_TOKENS } from "./config.js";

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


const fail = (status, error) => ({ ok: false, status, error });

// Returns {ok:true, messages} with only {role, content} forwarded, or {ok:false, status, error}.
// A turn is one user message. Roles must alternate, start and end with the user.
export function validateMessages(body) {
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
    out.push({ role, content: m.content });
  }
  if (out.at(-1).role !== "user") return fail(400, "The last message must be from the user.");
  const userTurns = out.filter((m) => m.role === "user").length;
  if (userTurns > MAX_TURNS) return fail(429, `This conversation is limited to ${MAX_TURNS} questions. Please start a new one.`);
  for (const m of out) {
    const cap = m.role === "user" ? MAX_USER_CHARS : MAX_ASSISTANT_CHARS;
    if (m.content.length > cap) return fail(413, `Messages are limited to ${cap} characters.`);
    if (m.role === "user" && !m.content.trim()) return fail(400, "Messages cannot be empty.");
  }
  return { ok: true, messages: out };
}

export function capMaxTokens(requested) {
  const n = Number(requested);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), MAX_TOKENS) : MAX_TOKENS;
}

// Behind Vercel the first x-forwarded-for entry is the client. Elsewhere it is client-controlled,
// so run behind a proxy that overwrites it.
export function clientIp(headers) {
  const xff = headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim() || "unknown";
  return headers.get("x-real-ip")?.trim() || "unknown";
}
