// V11: toSVGPath(frame) for the SSR poster. Rasterise the path back and compare to the frame.
import { test } from "node:test";
import assert from "node:assert/strict";
import { toSVGPath, posterSVG } from "../../lib/dither/svg.js";
import { createFrame, drawFrame, restPose, INK, DARK, LIGHT, PAPER } from "../../lib/dither/form-b.js";

// Minimal rasteriser for axis-aligned subpaths: M, h, v, H, V, z. Fills the bounding box of each subpath.
function raster(d) {
  const px = new Set();
  for (const sub of d.split("M").slice(1)) {
    const toks = sub.match(/[a-zA-Z]|-?\d+(?:\.\d+)?/g);
    let [x, y] = [Number(toks[0]), Number(toks[1])];
    const xs = [x], ys = [y];
    for (let i = 2; i < toks.length; i++) {
      const cmd = toks[i];
      if (cmd === "z" || cmd === "Z") break;
      const v = Number(toks[++i]);
      if (cmd === "h") x += v; else if (cmd === "H") x = v; else if (cmd === "v") y += v; else if (cmd === "V") y = v; else throw new Error(`cmd ${cmd}`);
      xs.push(x); ys.push(y);
    }
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) px.add(yy * 64 + xx);
  }
  return px;
}
const pixelsOf = (f, codes) => { const s = new Set(); f.forEach((v, i) => { if (codes.includes(v)) s.add(i); }); return s; };
const same = (a, b) => a.size === b.size && [...a].every((i) => b.has(i));

test("empty frame gives an empty path", () => {
  assert.equal(toSVGPath(createFrame(), [INK]), "");
});

test("rasterising the path returns exactly the ink pixels: rest frame, busy frame, bubble frame", () => {
  for (const pose of [restPose(), { ...restPose(), ox: 1, oy: -1, lx: 2, bob: -1, bubble: 1 }, { ...restPose(), shut: true, bubble: 0.3 }]) {
    const f = createFrame(); drawFrame(f, pose);
    for (const codes of [[INK], [DARK], [LIGHT], [INK, LIGHT]]) {
      assert.ok(same(raster(toSVGPath(f, codes)), pixelsOf(f, codes)), `codes ${codes}`);
    }
  }
});

test("runs merge along a row but never wrap across the row end", () => {
  const f = createFrame();
  f[0] = f[1] = f[2] = INK;      // one run of 3
  f[63] = INK;                   // end of row 0
  f[64] = INK;                   // start of row 1: must be a separate run
  f[4096 - 1] = INK;
  const d = toSVGPath(f, [INK]);
  assert.equal((d.match(/M/g) || []).length, 4, d);
  assert.ok(same(raster(d), pixelsOf(f, [INK])));
});

test("one path string: the merged path is shorter than one rect per pixel", () => {
  const f = createFrame(); drawFrame(f, restPose());
  const ink = pixelsOf(f, [INK]).size;
  const runs = (toSVGPath(f, [INK]).match(/M/g) || []).length;
  assert.ok(runs < ink && runs > 0, `${runs} runs for ${ink} pixels`);
});

test("posterSVG: exact width and height, 64x64 viewBox, crisp edges, no script", () => {
  const f = createFrame(); drawFrame(f, restPose());
  const svg = posterSVG(f, { size: 256 });
  assert.match(svg, /^<svg [^>]*width="256"/);
  assert.match(svg, /height="256"/);
  assert.match(svg, /viewBox="0 0 64 64"/);
  assert.match(svg, /shape-rendering="crispEdges"/);
  assert.ok(!/<script/i.test(svg));
  assert.ok(!/#[0-9a-f]{3,6}\b/i.test(svg), "no literal colour: roles only");
});
