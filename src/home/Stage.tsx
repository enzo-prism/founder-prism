import { useEffect, useRef, useState, type RefObject } from "react";
import { CortexRenderer } from "../cortex/renderer";
import { brainHome } from "./film";

// The full-window canvas behind the homepage. Without WebGL2 the poster stands
// in for the brain and the page reads on black.
export function Stage({ renderer, still }: { renderer: RefObject<CortexRenderer | null>; still: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"loading" | "live" | "fallback">("loading");

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const controller = new AbortController();
    const { signal } = controller;
    let live: CortexRenderer | undefined;

    const sync = () => {
      if (document.hidden) live?.stop();
      else live?.start();
    };
    fetch("/art/cortex.bin", { signal })
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.arrayBuffer();
      })
      .then((data) => {
        if (signal.aborted) return;
        live = new CortexRenderer(element, data, { reducedMotion: still });
        renderer.current = live;
        if (still) {
          live.setScene({
            from: 0, to: 0, mix: 0, fly: 0, spin: 0, scale: 1,
            center: brainHome(window.innerWidth, window.innerHeight), prism: [0, 0], prismScale: 0, prismGlow: 0,
            orbit: [0, 0, 1, 1], level: 1,
          });
        }
        if (import.meta.env.DEV)
          (window as unknown as { __cortex?: CortexRenderer }).__cortex = live;
        const resize = new ResizeObserver(() => live?.resize());
        resize.observe(element);
        signal.addEventListener("abort", () => resize.disconnect());
        document.addEventListener("visibilitychange", sync, { signal });
        window.addEventListener("pageshow", sync, { signal });
        window.addEventListener(
          "pointermove",
          (event) => {
            if (event.pointerType === "touch") return;
            const { clientX: x, clientY: y } = event;
            live?.setPointer(x, y, true, (x / innerWidth) * 2 - 1, (y / innerHeight) * 2 - 1);
          },
          { signal, passive: true },
        );
        document.documentElement.addEventListener("pointerleave", () => live?.leave(), { signal });
        window.addEventListener(
          "click",
          (event) => {
            if ((event.target as HTMLElement).closest("a, button, input, label")) return;
            live?.fire(event.clientX, event.clientY);
          },
          { signal },
        );
        element.addEventListener(
          "webglcontextlost",
          (event) => {
            event.preventDefault();
            live?.stop();
            setState("fallback");
          },
          { signal },
        );
        setState("live");
        sync();
      })
      .catch(() => {
        if (!signal.aborted) setState("fallback");
      });
    return () => {
      controller.abort();
      renderer.current = null;
      live?.destroy();
    };
  }, [renderer, still]);

  return (
    <div className="stage" data-still={still || undefined} aria-hidden="true">
      <canvas ref={canvas} data-state={state} />
      {state === "fallback" && <img src="/art/founder-memory.webp" alt="" width="920" height="610" />}
    </div>
  );
}
