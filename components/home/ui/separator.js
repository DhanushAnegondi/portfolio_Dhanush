// v3 separator: a 1px hairline (--border). `decorative` (default) hides it from assistive tech;
// a meaningful one is role="separator" with its orientation. Server-safe.
import { cn } from "@/lib/ui/cn";

export function Separator({ orientation = "horizontal", decorative = true, className, ...props }) {
  const a11y = decorative
    ? { role: "none", "data-separator-decorative": "" }
    : { role: "separator", "aria-orientation": orientation };
  return (
    <div
      data-separator=""
      data-orientation={orientation}
      {...a11y}
      className={cn("shrink-0 bg-border", orientation === "vertical" ? "h-full w-px" : "h-px w-full", className)}
      {...props}
    />
  );
}
