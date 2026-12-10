// v3 button (DESIGN.md "Controls"). Server-safe: no hooks, no "use client". Roles only.
// Primary: --fg fill, --bg text, one per page. Secondary: --border-strong edge. Icon: 40px square
// (44 coarse) with the label in aria-label. States: hover under (hover:hover) and (pointer:fine),
// :focus-visible from v3.css (2px --focus, instant), active scale 0.97, disabled, loading.
import { Children, cloneElement, isValidElement } from "react";
import { cva } from "class-variance-authority";
import { cn } from "@/lib/ui/cn";

// Class names are written out whole: Tailwind scans source text, so a name built with a template is never generated.
export const buttonVariants = cva(
  [
    "inline-flex shrink-0 items-center justify-center gap-2 rounded-2 text-small font-medium",
    "transition-[color,background-color,border-color,transform] duration-1 ease-out",
    "active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 aria-busy:pointer-events-none aria-busy:cursor-progress",
  ],
  {
    variants: {
      variant: {
        primary: "bg-fg text-bg [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[color-mix(in_oklab,var(--fg),var(--bg)_12%)]",
        secondary: "border border-border-strong bg-transparent text-fg [@media(hover:hover)_and_(pointer:fine)]:hover:bg-surface",
        icon: "bg-transparent text-fg-muted [@media(hover:hover)_and_(pointer:fine)]:hover:bg-surface [@media(hover:hover)_and_(pointer:fine)]:hover:text-fg",
      },
      size: {
        default: "h-10 px-4 [@media(pointer:coarse)]:h-11",
        icon: "size-10 [@media(pointer:coarse)]:size-11",
      },
    },
    defaultVariants: { variant: "primary", size: "default" },
  },
);

// `asChild` styles the one child element (a link, say) instead of rendering a <button>.
// `loading`: aria-busy and aria-disabled, pointer clicks off, focus kept. A server component cannot pass
// a click guard, so the caller ignores the action while loading and changes the label to a word ("Sending").
export function Button({ variant = "primary", size, asChild = false, loading = false, className, children, ...props }) {
  const resolvedSize = size || (variant === "icon" ? "icon" : "default");
  const shared = {
    "data-variant": variant,
    "aria-busy": loading || undefined,
    "aria-disabled": loading || undefined,
    className: cn(buttonVariants({ variant, size: resolvedSize }), className),
    ...props,
  };
  if (asChild && isValidElement(Children.only(children))) {
    return cloneElement(children, {
      ...shared,
      className: cn(shared.className, children.props.className),
    });
  }
  return <button type="button" {...shared}>{children}</button>;
}
