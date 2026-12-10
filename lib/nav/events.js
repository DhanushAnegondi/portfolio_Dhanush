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
export function bindModalScroll(target, getLenis) {
  let depth = 0;
  const onOpen = () => {
    depth += 1;
    if (depth === 1) getLenis()?.stop();
  };
  const onClose = () => {
    if (depth === 0) return;
    depth -= 1;
    if (depth === 0) getLenis()?.start();
  };
  target.addEventListener(EVENTS.MODAL_OPEN, onOpen);
  target.addEventListener(EVENTS.MODAL_CLOSE, onClose);
  return () => {
    target.removeEventListener(EVENTS.MODAL_OPEN, onOpen);
    target.removeEventListener(EVENTS.MODAL_CLOSE, onClose);
  };
}
