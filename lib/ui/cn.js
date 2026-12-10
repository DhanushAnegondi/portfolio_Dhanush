// Class joiner for v3 primitives: clsx, then tailwind-merge told about the v3 type scale
// (tailwind.v3.config.js fontSize), so `text-small` is a size and never cancels `text-fg`.
import { clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["display", "h2", "h3", "body", "small", "caption", "mono"] }],
    },
  },
});

export const cn = (...inputs) => twMerge(clsx(inputs));
