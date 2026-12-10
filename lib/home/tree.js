// V15a: pure logic for the project card (DESIGN.md "Project card: the folder card"). No JSX, no Node
// imports, safe in a client component. Rows come from content/trees/<slug>.json via getProjects().

export const TREE_CAP = 12;
export const STACK_CAP = 4;

// Depth-first rows of a tree: { type, label, depth }, directories labelled with a trailing slash. Rows may
// nest through `children`. A row already in the JSON that reads "+N more" (type "more", `hidden` N) is not
// shown as it is; N is added to whatever the cap hides, and one "and N more" row ends the list. The input
// is never mutated.
export function treeRows(tree, cap = TREE_CAP) {
  const flat = [];
  let hidden = 0;
  const walk = (rows, base) => {
    for (const r of rows || []) {
      if (r.type === "more") {
        hidden += Number(r.hidden) || 0;
        continue;
      }
      flat.push({ type: r.type, label: r.type === "dir" ? `${r.name}/` : r.name, depth: base || r.depth || 1 });
      if (Array.isArray(r.children)) walk(r.children, (base || r.depth || 1) + 1);
    }
  };
  walk(tree && tree.rows);
  const shown = flat.slice(0, cap);
  const total = hidden + (flat.length - shown.length);
  if (total > 0) shown.push({ type: "more", label: `and ${total} more`, depth: 1, hidden: total });
  return shown;
}

// A repo URL is a GitHub link; a project with none is private (the work files say so).
export const repoAction = (project) => (project && project.repo ? { kind: "github", href: project.repo } : { kind: "private" });

// Up to four stack names, in the order the work file gives them.
export const cardStack = (stack) => (Array.isArray(stack) ? stack.slice(0, STACK_CAP) : []);
