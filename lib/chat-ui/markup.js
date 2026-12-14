// A deliberately tiny reply renderer's parser. The model writes plain text: "- " lines are a list and
// **x** is bold, nothing else. Output is data (blocks of text runs) that React renders as text nodes, so
// no reply text is ever interpreted as HTML.
//   block: { type: "p", inline } | { type: "ul", items: inline[] }      inline: [{ text, bold }]
const BOLD = /\*\*(?=\S)(.+?)(?<=\S)\*\*/g;
const ITEM = /^- +(\S.*)$/;

function inline(text) {
  const runs = [];
  let last = 0;
  for (const m of text.matchAll(BOLD)) {
    if (m.index > last) runs.push({ text: text.slice(last, m.index), bold: false });
    runs.push({ text: m[1], bold: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) runs.push({ text: text.slice(last), bold: false });
  return runs;
}

export function parseReply(raw) {
  if (typeof raw !== "string") return [];
  const blocks = [];
  let para = [];
  let list = null; // the open list, until a plain or blank line closes it
  const endPara = () => {
    if (para.length) blocks.push({ type: "p", inline: inline(para.join("\n")) });
    para = [];
  };
  for (const line of raw.replace(/\r/g, "").split("\n")) {
    const item = line.match(ITEM);
    if (item) {
      endPara();
      if (!list) blocks.push((list = { type: "ul", items: [] }));
      list.items.push(inline(item[1]));
    } else {
      list = null;
      if (line.trim() === "") endPara();
      else para.push(line);
    }
  }
  endPara();
  return blocks;
}
