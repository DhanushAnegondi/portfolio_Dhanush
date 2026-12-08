import * as React from "react"
import { cva } from "class-variance-authority";

import { cn } from "@/lib/utils"

// Restyled to DESIGN.md "Controls": a chip carries state or a plain fact, in the label face
// (Host Grotesk 500, 14px, sentence case), 4px radius, 1px rule. `outline` is the edge-token
// chip used for stack tags; `chip` is the blue skills chip, `person` is accent-soft, `instrument` is cool-soft.
const badgeVariants = cva(
  "inline-flex items-center rounded-chip border px-2 py-0.5 text-sm font-medium",
  {
    variants: {
      variant: {
        default: "border-rule bg-paper-3 text-ink-2",
        outline: "border-edge text-ink-2",
        chip: "border-rule-2 bg-accent-soft text-ink",
        person: "border-rule bg-signal-soft text-signal",
        instrument: "border-rule bg-cool-soft text-cool",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant,
  ...props
}) {
  return (<div className={cn(badgeVariants({ variant }), className)} {...props} />);
}

export { Badge, badgeVariants }
