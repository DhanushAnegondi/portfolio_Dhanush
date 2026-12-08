import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva } from "class-variance-authority";

import { cn } from "@/lib/utils"

// Restyled to DESIGN.md "Controls": 44px, 6px radius, Host Grotesk 500, no shadow. Focus and the
// 1px press restate the globals.css rules so the file stands alone. Loading = aria-busy;
// error and success are written beside the control, never shown by colour alone.
const buttonVariants = cva(
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-control border font-medium active:translate-y-px transition-colors duration-micro ease-out disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-progress aria-busy:opacity-80 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // The one filled accent-blue control: the assistant's launcher and submit.
        default: "border-signal bg-signal text-signal-ink hover:bg-signal/90",
        destructive: "border-bad bg-bad-soft text-bad hover:bg-bad-soft/80",
        outline: "border-edge bg-paper-2 text-ink hover:bg-paper-3",
        secondary: "border-rule bg-paper-3 text-ink-2 hover:text-ink",
        ghost: "border-transparent text-ink-2 hover:bg-paper-3 hover:text-ink",
        link: "border-transparent text-ink underline decoration-rule-2 underline-offset-4 hover:text-signal hover:decoration-current",
      },
      size: {
        default: "h-11 px-4 text-base",
        lg: "h-11 px-6 text-base",
        icon: "h-11 w-11",
      },
    },
    // cva emits size classes after variant classes; this lands last, so twMerge keeps it.
    compoundVariants: [{ variant: "link", class: "h-auto px-0" }],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

const Button = React.forwardRef(({ className, variant, size, asChild = false, ...props }, ref) => {
  const Comp = asChild ? Slot : "button"
  return (
    <Comp
      className={cn(buttonVariants({ variant, size, className }))}
      ref={ref}
      {...props} />
  );
})
Button.displayName = "Button"

export { Button, buttonVariants }
