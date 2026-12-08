"use client";

import { useEffect, useState } from "react";

// Canvas and WebGL components (GradientASCII, TechText, PaperCrumple) cannot read CSS variables,
// so this hook resolves token names to hex strings and re-reads them whenever <html data-theme>
// flips. It returns null on the server and on the first client render.
function toHex(value) {
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = value;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

export function useTokens(names) {
  const [state, setState] = useState(null);
  const key = names.join(",");

  useEffect(() => {
    const read = () => {
      const style = getComputedStyle(document.documentElement);
      const hex = {};
      for (const n of key.split(",")) hex[n] = toHex(style.getPropertyValue(n).trim());
      setState({ hex, light: document.documentElement.dataset.theme === "light" });
    };
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, [key]);

  return state;
}

// True when the visitor asks for reduced motion; false on the server.
export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(prefers-reduced-motion: reduce)");
    const read = () => setReduced(q.matches);
    read();
    q.addEventListener("change", read);
    return () => q.removeEventListener("change", read);
  }, []);
  return reduced;
}
