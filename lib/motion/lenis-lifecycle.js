// Lenis driven by gsap.ticker (D11), one instance, StrictMode-safe. Dependencies are injected so
// the lifecycle runs under node --test with fakes. No pinning; ScrollTrigger only reads scroll.
export function createLenisController({ Lenis, gsap, ScrollTrigger, ResizeObserver, getMain, options }) {
  let lenis = null;
  let tick = null;
  let offScroll = null;
  let observer = null;

  function mount() {
    if (lenis) return lenis;
    lenis = new Lenis({ ...options, autoRaf: false });
    offScroll = lenis.on("scroll", ScrollTrigger.update);
    const instance = lenis;
    tick = (time) => instance.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    const main = getMain();
    if (main && ResizeObserver) {
      observer = new ResizeObserver(() => {
        instance.resize();
        ScrollTrigger.refresh();
      });
      observer.observe(main);
    }
    return lenis;
  }

  function cleanup() {
    if (!lenis) return;
    observer?.disconnect();
    offScroll?.();
    gsap.ticker.remove(tick);
    lenis.destroy();
    lenis = tick = offScroll = observer = null;
  }

  return { mount, cleanup, get: () => lenis };
}
