// Cross-component event contract. Plain DOM CustomEvents on window so any island can fire or
// listen without a shared React tree.
export const EVENTS = Object.freeze({
  ASSISTANT_OPEN: "assistant:open",
  PALETTE_OPEN: "palette:open",
  CHAT_FOCUS: "chat:focus",
  MODAL_OPEN: "modal:open",
  MODAL_CLOSE: "modal:close",
  THEME_CHANGE: "theme-change",
});

export function emit(target, name, detail) {
  target.dispatchEvent(new CustomEvent(name, { detail, bubbles: true }));
}

// modal:open stops Lenis, modal:close starts it again. A depth counter keeps nested modals
// from restarting scroll early; getLenis may return null (reduced motion, not loaded yet).
// With no Lenis (reduced motion, or not loaded yet) the first open locks native scroll on `root` instead:
// overflow-y hidden and overscroll contained (what Lenis's stopped state does too). The last close puts
// back the exact inline values that were there before.
export function bindModalScroll(target, getLenis, root = target?.document?.documentElement) {
  let depth = 0;
  let saved = null;
  const unlock = () => {
    if (!saved || !root) return;
    root.style.overflowY = saved.overflowY;
    root.style.overscrollBehavior = saved.overscrollBehavior;
    saved = null;
  };
  const onOpen = () => {
    depth += 1;
    if (depth !== 1) return;
    const lenis = getLenis();
    if (lenis) {
      lenis.stop();
      return;
    }
    if (!root) return;
    const s = root.style;
    saved = { overflowY: s.overflowY, overscrollBehavior: s.overscrollBehavior };
    s.overflowY = "hidden";
    s.overscrollBehavior = "contain";
  };
  const onClose = () => {
    if (depth === 0) return;
    depth -= 1;
    if (depth !== 0) return;
    getLenis()?.start();
    unlock();
  };
  target.addEventListener(EVENTS.MODAL_OPEN, onOpen);
  target.addEventListener(EVENTS.MODAL_CLOSE, onClose);
  return () => {
    target.removeEventListener(EVENTS.MODAL_OPEN, onOpen);
    target.removeEventListener(EVENTS.MODAL_CLOSE, onClose);
    unlock();
  };
}
