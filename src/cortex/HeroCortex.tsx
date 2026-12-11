import { useEffect, useRef, useState } from "react";
import { CortexRenderer } from "./renderer";

const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Live ASCII cortex. Falls back to the poster when WebGL2 or the mesh is
// unavailable.
export default function HeroCortex() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"loading" | "live" | "fallback">("loading");

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const hero = element.closest("section") ?? element.parentElement!;
    let renderer: CortexRenderer | undefined;
    let cancelled = false;
    let visible = true;
    const cleanups: (() => void)[] = [];

    const sync = () => {
      if (!renderer) return;
      if (visible && !document.hidden) renderer.start();
      else renderer.stop();
    };

    let started = false;
    const boot = () => {
      if (started || cancelled) return;
      started = true;
      fetch("/art/cortex.bin")
        .then((response) => {
          if (!response.ok) throw new Error(String(response.status));
          return response.arrayBuffer();
        })
        .then((data) => {
          if (cancelled) return;
          renderer = new CortexRenderer(element, data, {
            reducedMotion: reducedMotion(),
          });
          setState("live");
          if (import.meta.env.DEV)
            (window as unknown as { __cortex?: CortexRenderer }).__cortex = renderer;

          const resize = new ResizeObserver(() => renderer?.resize());
          resize.observe(element);
          cleanups.push(() => resize.disconnect());

          const observer = new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            sync();
          });
          observer.observe(element);
          cleanups.push(() => observer.disconnect());

          document.addEventListener("visibilitychange", sync);
          window.addEventListener("pageshow", sync);
          cleanups.push(() => {
            document.removeEventListener("visibilitychange", sync);
            window.removeEventListener("pageshow", sync);
          });

          const move = (event: PointerEvent) => {
            if (event.pointerType === "touch") return;
            const box = element.getBoundingClientRect();
            const area = hero.getBoundingClientRect();
            const x = event.clientX - box.left;
            const y = event.clientY - box.top;
            const inside = x >= 0 && y >= 0 && x <= box.width && y <= box.height;
            const tiltX = ((event.clientX - area.left) / area.width) * 2 - 1;
            const tiltY = ((event.clientY - area.top) / area.height) * 2 - 1;
            renderer?.setPointer(x, y, inside, tiltX, tiltY);
          };
          const leave = () => renderer?.leave();
          const press = (event: PointerEvent) => {
            const box = element.getBoundingClientRect();
            const x = event.clientX - box.left;
            const y = event.clientY - box.top;
            if (x < 0 || y < 0 || x > box.width || y > box.height) return;
            if ((event.target as HTMLElement).closest("a, button, input, label")) return;
            renderer?.fire(x, y);
          };
          hero.addEventListener("pointermove", move);
          hero.addEventListener("pointerleave", leave);
          hero.addEventListener("pointerdown", press);
          cleanups.push(() => {
            hero.removeEventListener("pointermove", move);
            hero.removeEventListener("pointerleave", leave);
            hero.removeEventListener("pointerdown", press);
          });

          element.addEventListener("webglcontextlost", (event) => {
            event.preventDefault();
            renderer?.stop();
            setState("fallback");
          });
          sync();
        })
        .catch(() => {
          if (!cancelled) setState("fallback");
        });
    };

    // Defer the 245 KB mesh fetch when landing directly on #library or a clip deep link.
    const gate = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        gate.disconnect();
        boot();
      },
      { rootMargin: "200px 0px" },
    );
    gate.observe(element);
    cleanups.push(() => gate.disconnect());

    return () => {
      cancelled = true;
      cleanups.forEach((cleanup) => cleanup());
      renderer?.destroy();
    };
  }, []);

  return (
    <>
      <canvas
        ref={canvas}
        className="cortex-canvas"
        data-state={state}
        aria-hidden="true"
      />
      {state !== "live" && (
        <img
          className="memory-loop"
          src="/art/founder-memory.webp"
          loading="lazy"
          alt=""
          width="920"
          height="610"
        />
      )}
    </>
  );
}
