// The one live Lenis instance, registered by the shell (components/home/Providers) and read by the
// dock, modal scroll lock and later tickets. Pure module state: no window global.
let current = null;
const listeners = new Set();

export function setLenis(instance) {
  current = instance ?? null;
  for (const cb of [...listeners]) cb(current);
}

export function getLenis() {
  return current;
}

// Replays the current instance (if any) so a late subscriber does not miss it.
export function onLenis(cb) {
  listeners.add(cb);
  if (current) cb(current);
  return () => listeners.delete(cb);
}
