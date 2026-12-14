// Tooltip state machine (pure, no DOM, no React). The component feeds it pointer, focus and key
// events; it answers with `open`. DESIGN.md Motion: a hovered tooltip waits 400ms (keyboard focus opens at once), then the next opens
// at once for 600ms after one closes. Accessibility SC 1.4.13: dismissible (Escape, focus stays
// put), hoverable (the pointer may cross onto the tooltip), persistent (it stays until dismissed,
// the pointer leaves both, or focus leaves). Touch never opens one: the label lives on the control.

export const TOOLTIP_DELAY = 400;
export const SKIP_WINDOW = 600;
export const CLOSE_GRACE = 100;

const realClock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (h) => clearTimeout(h),
};

// Shared by the tooltips that sit near each other, so the second one skips the wait.
export const createTooltipGroup = () => ({ closedAt: -Infinity });

export function createTooltipMachine({
  clock = realClock,
  group = createTooltipGroup(),
  delay = TOOLTIP_DELAY,
  skipWindow = SKIP_WINDOW,
  grace = CLOSE_GRACE,
} = {}) {
  const s = { open: false, hover: false, tooltipHover: false, focused: false, dismissed: false };
  const listeners = new Set();
  let openTimer = null;
  let closeTimer = null;

  const snapshot = () => ({ ...s });
  const emit = () => listeners.forEach((l) => l(snapshot()));
  const clearOpen = () => { if (openTimer !== null) { clock.clearTimeout(openTimer); openTimer = null; } };
  const clearClose = () => { if (closeTimer !== null) { clock.clearTimeout(closeTimer); closeTimer = null; } };

  const setOpen = (open) => {
    if (s.open === open) return;
    s.open = open;
    if (!open) group.closedAt = clock.now();
    emit();
  };
  const wanted = () => (s.hover || s.tooltipHover || s.focused) && !s.dismissed;

  // Something asked for the tooltip: open now inside the skip window, else after the delay.
  const want = () => {
    clearClose();
    if (s.open || openTimer !== null || !wanted()) return;
    if (clock.now() - group.closedAt <= skipWindow) return setOpen(true);
    openTimer = clock.setTimeout(() => { openTimer = null; if (wanted()) setOpen(true); }, delay);
  };
  const closeNow = () => { clearOpen(); clearClose(); setOpen(false); };
  const closeAfterGrace = () => {
    if (wanted()) return;
    clearOpen();
    if (!s.open || closeTimer !== null) return;
    closeTimer = clock.setTimeout(() => { closeTimer = null; if (!wanted()) setOpen(false); }, grace);
  };

  return {
    snapshot,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    pointerEnterTrigger({ pointerType = "mouse" } = {}) {
      if (pointerType === "touch") return;
      s.hover = true;
      s.dismissed = false;
      want();
    },
    pointerLeaveTrigger() { s.hover = false; closeAfterGrace(); },
    pointerEnterTooltip() { s.tooltipHover = true; want(); },
    pointerLeaveTooltip() { s.tooltipHover = false; closeAfterGrace(); },
    // `visible` is `element.matches(":focus-visible")`: a tap or click that happens to focus never opens one.
    focus({ visible = true } = {}) {
      if (!visible) return;
      s.focused = true;
      s.dismissed = false;
      clearOpen();
      clearClose();
      setOpen(true); // keyboard focus is deliberate: no wait, unlike a pointer passing over
    },
    blur() {
      s.focused = false;
      if (s.hover || s.tooltipHover) return;
      closeNow();
    },
    // Closes without touching focus (it stays `focused`), and holds closed until a new enter or focus.
    escape() {
      if (!s.open && openTimer === null) return;
      s.dismissed = true;
      closeNow();
    },
    destroy() { clearOpen(); clearClose(); listeners.clear(); },
  };
}
