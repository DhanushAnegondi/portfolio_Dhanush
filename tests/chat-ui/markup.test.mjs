import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { parseReply } from "../../lib/chat-ui/markup.js";

const t = (s, bold = false) => ({ text: s, bold });

test("plain text is one paragraph of one plain run", () => {
  assert.deepEqual(parseReply("He builds pipelines."), [{ type: "p", inline: [t("He builds pipelines.")] }]);
});

test("lines starting with '- ' become a list; text around them stays paragraphs", () => {
  const blocks = parseReply("Tools he uses:\n- Python\n- SQL\nThat is the core.");
  assert.deepEqual(blocks.map((b) => b.type), ["p", "ul", "p"]);
  assert.deepEqual(blocks[1].items, [[t("Python")], [t("SQL")]]);
});

test("**x** is bold, in paragraphs and in list items; the markers are gone", () => {
  assert.deepEqual(parseReply("a **b** c")[0].inline, [t("a "), t("b", true), t(" c")]);
  assert.deepEqual(parseReply("- **Rocket**: data")[0].items[0], [t("Rocket", true), t(": data")]);
  assert.equal(JSON.stringify(parseReply("**x** and **y**")).includes("**"), false);
});

test("an unmatched or empty bold marker stays literal text", () => {
  assert.deepEqual(parseReply("a **b")[0].inline, [t("a **b")]);
  assert.deepEqual(parseReply("** **")[0].inline, [t("** **")]);
  assert.deepEqual(parseReply("2 ** 3")[0].inline, [t("2 ** 3")]);
});

test("a blank line starts a new paragraph; single newlines stay inside one", () => {
  const blocks = parseReply("one\ntwo\n\nthree");
  assert.equal(blocks.length, 2);
  assert.deepEqual(blocks[0].inline, [t("one\ntwo")]);
});

test("'-x', '--' and a lone '-' are not list items", () => {
  for (const s of ["-x", "-- y", "-", "- "]) assert.equal(parseReply(s).every((b) => b.type === "p"), true, s);
});

test("HTML-looking text stays literal text; nothing is interpreted", () => {
  const evil = '<img src=x onerror=alert(1)> <script>x</script> &amp;';
  const [p] = parseReply(evil);
  assert.equal(p.inline.map((r) => r.text).join(""), evil);
  const [ul] = parseReply("- " + evil);
  assert.equal(ul.items[0].map((r) => r.text).join(""), evil);
});

test("empty and non-string input give no blocks", () => {
  for (const v of ["", "   \n ", null, undefined, 5, {}]) assert.deepEqual(parseReply(v), []);
});

test("no chat component injects HTML", () => {
  const dirs = ["components/home/ui", "components/home"];
  const files = dirs.flatMap((d) => readdirSync(d).filter((f) => f.endsWith(".js")).map((f) => `${d}/${f}`));
  const chat = files.filter((f) => /ai-conversation|chat/i.test(f));
  assert.ok(chat.length >= 2, "chat component files found");
  for (const f of chat) assert.equal(/dangerouslySetInnerHTML|innerHTML/.test(readFileSync(f, "utf8")), false, f);
});
