// Loads the compiled KB (lib/kb.generated.js, produced by scripts/build-kb.mjs) lazily.
// Missing module -> null, and the route answers 503. Never a guessed answer.
// The KB is bundled at build time: after scripts/build-kb.mjs writes a new lib/kb.generated.js,
// production needs a rebuild (next build) before the route sees it; `next dev` picks it up live.
let cached = null; // only a successful load is cached, so a KB built later is picked up

// A literal require inside try/catch is an optional dependency for webpack: the build succeeds
// (with a warning) if lib/kb.generated.js does not exist, and the route answers 503. Tests never reach this loader; they inject their own.
const defaultLoader = async () => {
  try {
    return require("../kb.generated.js");
  } catch (err) {
    if (err?.code === "MODULE_NOT_FOUND" || /Cannot find module|Module not found/i.test(err?.message ?? "")) {
      const e = new Error("kb.generated.js not found");
      e.code = "ERR_MODULE_NOT_FOUND";
      throw e;
    }
    throw err;
  }
};

const isChunk = (c) =>
  c && typeof c === "object" && typeof c.slug === "string" && typeof c.text === "string" && typeof c.title === "string" && Array.isArray(c.tags);

export async function loadKb(loader = defaultLoader, { fresh = false } = {}) {
  if (!fresh && cached) return cached;
  let result = null;
  try {
    const mod = await loader();
    const text = mod?.KB_TEXT;
    if (typeof text === "string" && text.trim()) {
      // PROJECT_NAMES is generated with the KB (scripts/build-kb.mjs) for the profile gate; an older build has none.
      const projects = Array.isArray(mod.PROJECT_NAMES) ? mod.PROJECT_NAMES.filter((n) => typeof n === "string" && n) : [];
      // KB_CORE (the cached prompt block) and KB_CHUNKS (retrieval corpus) come from the v4 build; an older build has
      // neither, and the answer path then puts all of `text` in the prompt and retrieves nothing.
      const core = typeof mod.KB_CORE === "string" && mod.KB_CORE.trim() ? mod.KB_CORE : undefined;
      const chunks = Array.isArray(mod.KB_CHUNKS) ? mod.KB_CHUNKS.filter(isChunk) : [];
      result = {
        text,
        hash: String(mod.KB_HASH ?? ""),
        ...(core ? { core } : {}),
        ...(chunks.length ? { chunks } : {}),
        ...(projects.length ? { projects } : {}),
      };
    }
  } catch (err) {
    const missing = err?.code === "ERR_MODULE_NOT_FOUND" || err?.code === "MODULE_NOT_FOUND" || /Cannot find module|Module not found/i.test(err?.message ?? "");
    if (!missing) throw err;
  }
  if (!fresh && result) cached = result;
  return result;
}
