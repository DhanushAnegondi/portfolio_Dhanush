// Theme switch (D12). No forced React flush (V27-C, V25-03): a synchronous React render plus commit inside the
// click frame was most of the theme toggle's INP at 4x CPU. The new theme is written to <html> directly
// (the same `data-theme` and `color-scheme` next-themes writes), so with document.startViewTransition (and
// no reduced motion) the browser snapshots old and new from the callback with no React in the way.
// setTheme then runs batched, for next-themes storage and React state; its later write of the same value
// is a no-op for the page. `theme-change` fires once the DOM holds the new theme, so the dither character
// redraws with no mixed frame.
export function createThemeSwitch({ document, setTheme, prefersReduced }) {
  const apply = (theme) => {
    const root = document.documentElement;
    root.setAttribute("data-theme", theme);
    root.style.colorScheme = theme;
    setTheme(theme);
    document.dispatchEvent(new CustomEvent("theme-change", { detail: { theme }, bubbles: true }));
  };
  return (theme) => {
    if (typeof document.startViewTransition === "function" && !prefersReduced()) {
      document.startViewTransition(() => apply(theme));
    } else {
      apply(theme);
    }
  };
}
