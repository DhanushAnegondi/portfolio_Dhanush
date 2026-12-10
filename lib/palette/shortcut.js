// V21: when a key press opens the palette, and the per-browser "/" setting (DESIGN.md D15, SC 2.1.4).
// Cmd/Ctrl+K always opens it. "/" opens it only when no input, textarea, select or contenteditable has
// focus and the setting is on. Storage access is wrapped: private modes and blocked storage throw.
export const SLASH_KEY = "palette:slash";

export function isEditable(el) {
  if (!el) return false;
  const tag = String(el.tagName || "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (el.isContentEditable === true) return true;
  const attr = typeof el.getAttribute === "function" ? el.getAttribute("contenteditable") : null;
  return attr !== null && attr !== undefined && String(attr).toLowerCase() !== "false";
}

export function shouldOpen(event, { focusedEl = null, slashEnabled = true } = {}) {
  const key = String(event?.key ?? "");
  if ((event.metaKey || event.ctrlKey) && !event.altKey && key.toLowerCase() === "k") return true;
  if (key !== "/") return false;
  if (event.metaKey || event.ctrlKey || event.altKey) return false;
  return !!slashEnabled && !isEditable(focusedEl);
}

export function readSlashEnabled(storage) {
  try {
    return storage?.getItem(SLASH_KEY) !== "off";
  } catch {
    return true;
  }
}

export function writeSlashEnabled(storage, enabled) {
  try {
    storage?.setItem(SLASH_KEY, enabled ? "on" : "off");
  } catch {
    /* storage blocked: the setting lasts for this page view only */
  }
}
