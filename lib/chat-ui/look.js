// Roles for the chat turns. Class names are literal so Tailwind sees them (it scans lib/**); the roles come
// from DESIGN.md Colour and tests/chat-ui/look.test.mjs holds the contrast on both themes.
export const USER_BUBBLE = Object.freeze({
  fill: "surface-hover",
  text: "fg",
  classes: "bg-surface-hover text-fg",
});

export const ASSISTANT_TEXT = Object.freeze({ text: "fg", classes: "text-fg" });
