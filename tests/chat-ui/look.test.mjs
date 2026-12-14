import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { USER_BUBBLE, ASSISTANT_TEXT } from "../../lib/chat-ui/look.js";

// WCAG 2.x relative luminance and ratio, written here from the formula (not imported from the app).
const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * lin((n >> 16) / 255) + 0.7152 * lin(((n >> 8) & 255) / 255) + 0.0722 * lin((n & 255) / 255);
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const css = readFileSync("app/(v3)/v3.css", "utf8").replace(/\r\n/g, "\n");
const block = (head) => {
  const at = css.indexOf(head);
  assert.notEqual(at, -1, head);
  return css.slice(at, css.indexOf("}", at));
};
const token = (b, name) => b.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`))[1];
const THEMES = { light: block(':root,\n[data-theme="light"]'), dark: block('[data-theme="dark"] {') };

test("the bubble and the assistant text name token roles that tailwind.config.js defines", () => {
  const cfg = readFileSync("tailwind.config.js", "utf8");
  for (const role of [USER_BUBBLE.fill, USER_BUBBLE.text, ASSISTANT_TEXT.text]) assert.ok(cfg.includes(`"${role}"`), role);
  assert.ok(USER_BUBBLE.classes.includes(`bg-${USER_BUBBLE.fill}`));
  assert.ok(USER_BUBBLE.classes.includes(`text-${USER_BUBBLE.text}`));
});

for (const [theme, b] of Object.entries(THEMES)) {
  test(`${theme}: bubble text reaches 4.5:1 on the bubble fill`, () => {
    const r = ratio(token(b, USER_BUBBLE.text), token(b, USER_BUBBLE.fill));
    assert.ok(r >= 4.5, `${theme} ${r.toFixed(2)}`);
  });
  test(`${theme}: the bubble fill is a visibly different shade from the panel (bg)`, () => {
    const r = ratio(token(b, USER_BUBBLE.fill), token(b, "bg"));
    assert.ok(r >= 1.15, `${theme} fill vs panel ${r.toFixed(3)}`);
  });
  test(`${theme}: assistant text reaches 4.5:1 on the panel`, () => {
    assert.ok(ratio(token(b, ASSISTANT_TEXT.text), token(b, "bg")) >= 4.5);
  });
}

test("no hex colour appears in the chat look constants", () => {
  assert.equal(/#[0-9a-f]{3,8}\b/i.test(JSON.stringify([USER_BUBBLE, ASSISTANT_TEXT])), false);
});
