// Draws a project's README onto a canvas and returns a PNG data URL, which PaperCrumple uses as
// the paper's texture. Every word is passed in by the caller from content/work/<slug>.md
// (title, kind, summary, highlights, stack, repo); nothing is written here except the small
// section labels. Sizes are paper pixels; the canvas is drawn at 2x for sharp text.
const SCALE = 2;
const SANS = '"Host Grotesk Variable", ui-sans-serif, system-ui, sans-serif';
const MONO = '"Atkinson Hyperlegible Mono Variable", ui-monospace, monospace';

function wrap(ctx, text, width) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width <= width || !line) line = test;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// Break a long token (a URL) at any character.
function wrapChars(ctx, text, width) {
  const lines = [];
  let line = "";
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > width) {
      lines.push(line);
      line = ch;
    } else line += ch;
  }
  if (line) lines.push(line);
  return lines;
}

function draw(ctx, p, w, h, k, c) {
  const margin = Math.round(34 * k + 4);
  const inner = w - margin * 2;
  let y = margin;
  const text = (str, size, weight, color, lh, family = SANS, breaker = wrap) => {
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.fillStyle = color;
    ctx.textBaseline = "alphabetic";
    for (const ln of breaker(ctx, str, inner)) {
      y += lh;
      ctx.fillText(ln, margin, y - (lh - size) / 2 - size * 0.12);
    }
  };

  text("README", 14 * k, 500, c.muted, 18 * k);
  y += 6 * k;
  text(p.title, 36 * k, 500, c.ink, 40 * k);
  y += 2 * k;
  text(p.kind, 15 * k, 400, c.muted, 21 * k);
  y += 10 * k;
  ctx.fillStyle = c.muted;
  ctx.globalAlpha = 0.4;
  ctx.fillRect(margin, y, inner, 1);
  ctx.globalAlpha = 1;
  y += 12 * k;
  text(p.summary, 16.5 * k, 400, c.ink, 24 * k);
  y += 12 * k;
  text("Highlights", 14 * k, 500, c.muted, 20 * k);
  y += 2 * k;
  for (const item of p.highlights) {
    const start = y;
    const indent = 16 * k;
    ctx.font = `400 ${15.5 * k}px ${SANS}`;
    ctx.fillStyle = c.ink;
    const lines = wrap(ctx, item, inner - indent);
    ctx.beginPath();
    ctx.arc(margin + 4 * k, start + 22 * k * 0.5 + 4 * k, 2.4 * k, 0, Math.PI * 2);
    ctx.fill();
    for (const ln of lines) {
      y += 22 * k;
      ctx.fillText(ln, margin + indent, y - 5.5 * k);
    }
    y += 6 * k;
  }
  y += 6 * k;
  text("Stack", 14 * k, 500, c.muted, 20 * k);
  y += 2 * k;
  text(p.stack.join(", "), 15 * k, 400, c.ink, 21 * k);
  if (p.repo) {
    y += 12 * k;
    text("Repository", 14 * k, 500, c.muted, 20 * k);
    y += 2 * k;
    text(p.repo, 12.5 * k, 400, c.ink, 18 * k, MONO, wrapChars);
  }
  return y + margin <= h;
}

export async function renderReadmeTexture(p, { width, height, colors }) {
  await Promise.all([
    document.fonts.load(`500 36px ${SANS}`),
    document.fonts.load(`400 16px ${SANS}`),
    document.fonts.load(`400 13px ${MONO}`),
  ]).catch(() => {});
  const canvas = document.createElement("canvas");
  canvas.width = width * SCALE;
  canvas.height = height * SCALE;
  const ctx = canvas.getContext("2d");
  for (const k of [1.12, 1.06, 1, 0.94, 0.88, 0.82, 0.76]) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.fillStyle = colors.paper;
    ctx.fillRect(0, 0, width, height);
    if (draw(ctx, p, width, height, k, colors) || k === 0.76) break;
  }
  return canvas.toDataURL("image/png");
}
