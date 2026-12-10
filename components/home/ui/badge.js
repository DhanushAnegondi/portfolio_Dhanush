// v3 badge: an inline status or label chip. Hairline edge, no fill, `--r-1`. ok and bad are status
// only and always carry a word (DESIGN.md Colour); colour never carries the meaning alone. Server-safe.
import { cva } from "class-variance-authority";
import { cn } from "@/lib/ui/cn";

export const badgeVariants = cva(
  "inline-flex items-center rounded-1 border px-2 py-1 text-caption font-medium",
  {
    variants: {
      tone: {
        neutral: "border-border text-fg-muted",
        ok: "border-border text-ok",
        bad: "border-border text-bad",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export function Badge({ tone, className, ...props }) {
  return <span data-badge="" data-tone={tone || "neutral"} className={cn(badgeVariants({ tone }), className)} {...props} />;
}
