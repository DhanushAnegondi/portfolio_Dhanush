export * from "./codes.js";
export { BAYER, threshold, isPaper } from "./bayer.js";
export { R, pupilOffset, leanOffset, gazeVector, easeToward } from "./gaze.js";
export { pipeLayers, pipeMask, createFrame, restPose, drawFrame, bubbleCurve, idleBob } from "./form-b.js";
export { createCharacter, RISE_MS, HOLD_MS, BLINK_MS } from "./state.js";
export { toSVGPath, posterSVG } from "./svg.js";
export { resolveColour, relativeLuminance, polarity, paletteSources, resolvePalette, paintRGBA } from "./colour.js";
