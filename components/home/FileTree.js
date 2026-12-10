// V15a: the paper sheet behind a project card's flap (DESIGN.md "Project card: the folder card"). Rows are
// plain text, never focusable. Server-safe: no hooks. The card passes `className` for the open and closed
// states and `hidden` for aria-hidden; `rows` come from lib/home/tree.js treeRows().
import { cn } from "@/lib/ui/cn";

// Indent per depth, written out whole so Tailwind generates each class.
const INDENT = ["pl-0", "pl-0", "pl-4", "pl-8", "pl-12"];

export default function FileTree({ id, rows, hidden = true, className }) {
  return (
    <div
      id={id}
      data-tree=""
      aria-hidden={hidden ? "true" : undefined}
      className={cn("pointer-events-none rounded-2 bg-bg p-4 font-mono text-mono text-fg", className)}
    >
      {rows.map((r, i) =>
        r.type === "more" ? (
          <div key={`more${i}`} data-tree-row="" data-tree-more="" className="truncate text-fg-muted">
            {r.label}
          </div>
        ) : (
          <div key={`${r.label}${i}`} data-tree-row="" data-depth={r.depth} className={cn("truncate", INDENT[Math.min(r.depth, 4)])}>
            {r.label}
          </div>
        ),
      )}
    </div>
  );
}
