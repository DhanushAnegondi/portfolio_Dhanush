import * as React from "react"

import { cn } from "@/lib/utils"

// DESIGN.md "Controls": paper-3 well, 1px edge (3:1), 6px radius, 44px, 16px text (no iOS zoom).
// Focus restates the global 2px focus outline. Error = aria-invalid plus a written message below the field.
const Input = React.forwardRef(({ className, type, ...props }, ref) => {
  return (
    <input
      type={type}
      className={cn(
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus flex h-11 w-full rounded-control border border-edge bg-paper-3 px-3 text-base text-ink transition-colors duration-micro ease-out placeholder:text-muted-foreground hover:border-muted-foreground aria-[invalid=true]:border-bad disabled:cursor-not-allowed disabled:opacity-50 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-ink",
        className
      )}
      ref={ref}
      {...props} />
  );
})
Input.displayName = "Input"

export { Input }
