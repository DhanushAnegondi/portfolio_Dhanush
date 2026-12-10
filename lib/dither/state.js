// Character state machine on an injected clock: idle > hover > hello > idle, blink, easing.
// now() returns ms; rand() returns [0, 1). Pure: no DOM, no timers; the caller ticks once per drawn frame.
import { easeToward, pupilOffset, leanOffset } from "./gaze.js";
import { bubbleCurve, idleBob } from "./form-b.js";

export const RISE_MS = 200;
export const HOLD_MS = 1600;
export const BLINK_MS = 120;
const MAX_DT = 250; // a tab coming back from the background must not jump the easing

export function createCharacter({ now, rand = Math.random, reduced = false }) {
  let hover = false, focus = false;
  let helloStart = 0, riseEnd = 0, holdEnd = 0; // hello is active while now < holdEnd
  let last = null, gx = 0, gy = 0, f = 0, nextBlink = 0;
  const gap = () => 2500 + rand() * 3500;

  const helloActive = (t) => t < holdEnd;
  const stateAt = (t) => (helloActive(t) ? "hello" : hover || focus ? "hover" : "idle");

  return {
    setHover(v) { hover = !!v; },
    setFocus(v) { focus = !!v; },
    setReduced(v) { reduced = !!v; },
    state() { return stateAt(now()); },
    press() {
      const t = now();
      if (reduced) { helloStart = riseEnd = t; holdEnd = t + HOLD_MS; return; }
      if (helloActive(t)) { holdEnd = Math.max(t, riseEnd) + HOLD_MS; return; } // a press during hello restarts the hold
      helloStart = t; riseEnd = t + RISE_MS; holdEnd = riseEnd + HOLD_MS;
    },
    // target: the raw gaze vector {gx, gy}. Returns the pose for this frame.
    tick(target) {
      const t = now();
      const dt = last === null ? 0 : Math.min(MAX_DT, Math.max(0, t - last));
      if (reduced || last === null) { gx = target.gx; gy = target.gy; }
      else { gx = easeToward(gx, target.gx, dt); gy = easeToward(gy, target.gy, dt); }
      f = reduced ? 0 : easeToward(f, hover || focus ? 1 : 0, dt);
      let shut = false;
      if (!reduced) {
        if (last === null) nextBlink = t + gap();
        if (t >= nextBlink) { if (t < nextBlink + BLINK_MS) shut = true; else nextBlink = t + gap(); }
      }
      last = t;
      const { ox, oy } = pupilOffset(gx, gy);
      const { lx, ly } = leanOffset(f, gx, gy);
      let bubble = null;
      if (helloActive(t)) bubble = reduced ? 1 : bubbleCurve(Math.min(1, (t - helloStart) / RISE_MS));
      return { state: stateAt(t), gx, gy, f, ox, oy, lx, ly, bob: reduced ? 0 : idleBob(t), shut, bubble };
    },
  };
}
