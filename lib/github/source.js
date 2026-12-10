// Shared fetch plumbing for lib/github. Pure ESM: no `server-only`, no static `next/*` import,
// so `node --test` can import it. The server-only entry (lib/github/index.js, V17b) wraps this core.

export const DEFAULT_TIMEOUT_MS = 4000; // D20: every fetch uses AbortSignal.timeout(4000)

export class SourceError extends Error {
  // kind: 'timeout' | 'rate-limit' | 'http' | 'network' | 'parse'
  constructor(kind, message, status) {
    super(message);
    this.name = 'SourceError';
    this.kind = kind;
    this.status = status;
  }
}

// One request, three ways to say "try the next source": timeout, rate limit, any non-2xx.
// A response with x-ratelimit-remaining: 0 is treated as rate limited even on 200, so the chain
// moves on instead of spending the last allowed call. The body is never copied into the error,
// so a token echoed by an upstream cannot leak through error text.
export async function fetchSource(fetchImpl, url, init = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  let res;
  try {
    res = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    if (e && (e.name === 'TimeoutError' || e.name === 'AbortError')) {
      throw new SourceError('timeout', `timed out after ${timeoutMs}ms`);
    }
    throw new SourceError('network', 'network error');
  }
  const remaining = res.headers?.get?.('x-ratelimit-remaining');
  if (res.status === 403 || res.status === 429 || remaining === '0') {
    throw new SourceError('rate-limit', `rate limited (HTTP ${res.status})`, res.status);
  }
  if (!res.ok) throw new SourceError('http', `HTTP ${res.status}`, res.status);
  return res;
}

// Cache wrapper contract: (fn, keyParts, { revalidate }) => fn. Tests pass the identity;
// production passes this adapter. `next/cache` is imported on first call, never at module load,
// so importing lib/github outside Next (tests, scripts) never needs the framework.
export const identityCache = (fn) => fn;

export function makeNextCache() {
  return (fn, keyParts, options) => async (...args) => {
    const { unstable_cache } = await import('next/cache');
    return unstable_cache(fn, keyParts, options)(...args);
  };
}
