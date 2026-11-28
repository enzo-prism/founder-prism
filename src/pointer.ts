// Feeds the pointer position to hover effects as CSS variables. Any element
// marked `data-glow` receives --mx/--my (percent, for light that follows the
// cursor) and --tx/--ty (-0.5…0.5, for tilt). One delegated listener serves
// the whole page, and nothing runs on touch-only devices.
export function trackPointer() {
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  let target: HTMLElement | null = null;
  let frame = 0;
  let x = 0;
  let y = 0;

  const reset = (element: HTMLElement) => {
    for (const name of ["--mx", "--my", "--tx", "--ty"])
      element.style.removeProperty(name);
  };

  const apply = () => {
    frame = 0;
    if (!target) return;
    const box = target.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const px = Math.min(1, Math.max(0, (x - box.left) / box.width));
    const py = Math.min(1, Math.max(0, (y - box.top) / box.height));
    target.style.setProperty("--mx", (px * 100).toFixed(1) + "%");
    target.style.setProperty("--my", (py * 100).toFixed(1) + "%");
    target.style.setProperty("--tx", (px - 0.5).toFixed(3));
    target.style.setProperty("--ty", (py - 0.5).toFixed(3));
  };

  document.addEventListener(
    "pointermove",
    (event) => {
      const element =
        (event.target as Element | null)?.closest<HTMLElement>("[data-glow]") ??
        null;
      if (target && target !== element) reset(target);
      target = element;
      x = event.clientX;
      y = event.clientY;
      if (target && !frame) frame = requestAnimationFrame(apply);
    },
    { passive: true },
  );
  document.documentElement.addEventListener("pointerleave", () => {
    if (target) reset(target);
    target = null;
  });
}
