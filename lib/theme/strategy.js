// Theme switch (D12). With document.startViewTransition (and no reduced motion) the new theme is
// committed synchronously inside the transition callback so the browser snapshots old and new.
// Either way `theme-change` fires after the DOM holds the new theme, so the dither character
// redraws with no mixed frame.
export function createThemeSwitch({ document, flushSync, setTheme, prefersReduced }) {
  const apply = (theme) => {
    flushSync(() => setTheme(theme));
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
