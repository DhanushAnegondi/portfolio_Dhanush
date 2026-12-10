// V21: ranking and filtering (DESIGN.md D15). Prefix beats word-start beats substring; ties keep input
// order; case-insensitive; matches stay together by group (groups ordered by their best match) so the list
// never shows one group name twice; the query is matched as plain text. A non-empty query always ends the list with
// the "Ask the assistant about '<text>'" row, which is never filtered out.
export const ASK_ID = "ask";

const isWordChar = (c) => /[\p{L}\p{N}]/u.test(c);

// 0 prefix, 1 word start, 2 substring, -1 no match. `label` and `q` are already lower case.
function score(label, q) {
  if (label.startsWith(q)) return 0;
  let from = 1;
  let found = false;
  for (let i = label.indexOf(q, from); i !== -1; i = label.indexOf(q, from)) {
    found = true;
    if (!isWordChar(label[i - 1])) return 1;
    from = i + 1;
  }
  return found ? 2 : -1;
}

export function askRow(text) {
  return {
    id: ASK_ID,
    group: "Assistant",
    label: `Ask the assistant about '${text}'`,
    kind: "Assistant",
    action: { type: "ask", text },
  };
}

export function filterRows(query, rows) {
  const text = String(query ?? "").trim();
  if (!text) return rows.slice();
  const q = text.toLowerCase();
  const ranked = [];
  rows.forEach((row, index) => {
    const s = score(row.label.toLowerCase(), q);
    if (s >= 0) ranked.push({ row, s, index });
  });
  ranked.sort((a, b) => a.s - b.s || a.index - b.index);
  const order = [...new Set(ranked.map((r) => r.row.group))];
  const clustered = order.flatMap((group) => ranked.filter((r) => r.row.group === group).map((r) => r.row));
  return [...clustered, askRow(text)];
}
