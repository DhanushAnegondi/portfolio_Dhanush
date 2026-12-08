---
name: scroll-journey
description: "How to build and verify scroll-scrubbed pixel animation (the Education journey, the boot sequence) without jank or crashes. Distilled from this project's ledger lessons. Use before touching any ScrollTrigger, pinned section or sprite sequence."
---

# Scroll journey

Source: `ledger/lessons.md` (2026-06-07 entries) and `ledger/2026-06-07/errors.md`. These failures already happened here.

## Build

- **One pure `render(progress)`** sets every layer (sprite src, transform, opacity) from scroll progress. Call it from `ScrollTrigger.onUpdate`. No timeline of competing tweens: two tweens on one transform caused jitter.
- **Frames, not autoplay.** Drive one `<img>` through a PNG frame sequence: `idx = floor(local * nFrames)`. Autoplaying webp/gif loops on its own clock and reads as glitching. Preload each act's frames before its act starts.
- **Refs, not React state**, inside render. No re-render per scroll tick.
- **Group each act under one container** whose opacity you drive, or reset shared layers at the top of render; otherwise state leaks between acts. When verifying, read effective visibility (parent x own).
- **Never an infinite tween (`repeat: -1`) inside a scrubbed timeline.** It makes `totalDuration()` about 1e10 and scrubs straight to the end. Loops go in CSS keyframes.
- **Every GSAP target non-null.** A null target throws `_gsap of null`; with no error boundary it blanks the page. In Next, wrap the journey in an error boundary anyway.
- **Transform and opacity only.** `image-rendering: pixelated` on sprites. `will-change` only on the layers that move, removed when idle.
- **Cleanup** every ScrollTrigger and listener on unmount (`ctx.revert()` with `gsap.context`).
- **Reduced motion:** no pin, no scrub; a static composed scene with every milestone visible.
- Keep raw asset packs out of git; ship only the curated frames the component uses.

## Verify

- Real scroll, not a freeze harness: killing the ScrollTrigger and setting progress disables `onUpdate`. Scroll with `scrollTo` until `st.progress` reaches the target, then assert the DOM.
- Measure fps with a rAF counter during a scripted scroll in both directions, after a 2 s settle. Record min and median. A screenshot hides jank.
- Check the console after a reload; the buffer may persist, so confirm the tree mounted.
