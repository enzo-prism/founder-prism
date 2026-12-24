import { useEffect, useRef, useState, type RefObject } from "react";
import { CortexRenderer } from "../cortex/renderer";
import { portrait, row } from "../cortex/pictures";
import { faces, room } from "./content";
import { brainHome, roomKey } from "./film";

// Pictures of everyone the story shows, by the key the film asks for.
function* cast(): Generator<[string, Promise<ImageData>]> {
  for (const { image } of faces) yield [image, portrait(image)];
  yield [roomKey(1440), row(room.wide)];
  yield [roomKey(390), row(room.narrow)];
}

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
        for (const [key, picture] of cast())
          picture.then((ink) => !signal.aborted && live?.addPicture(key, ink)).catch(() => undefined);

        // The pointer or a finger lights the points and tilts the view.
        const look = (x: number, y: number) =>
          live?.setPointer(x, y, true, (x / innerWidth) * 2 - 1, (y / innerHeight) * 2 - 1);
        const options = { signal, passive: true };
        const leave = () => live?.leave();
        // Grab the brain on the first screen and spin it.
        let grab: number | null = null;
        window.addEventListener("pointerdown", (event) => {
          const target = event.target as HTMLElement;
          if (target.closest(".hero") && !target.closest(".hero-copy")) grab = event.clientX;
        }, options);
        window.addEventListener("pointermove", (event) => {
          if (grab !== null && (event.pointerType === "touch" || event.buttons)) {
            live?.turn((event.clientX - grab) * 0.0075);
            grab = event.clientX;
          }
          if (event.pointerType !== "touch") look(event.clientX, event.clientY);
        }, options);
        for (const type of ["pointerup", "pointercancel"] as const)
          window.addEventListener(type, () => { grab = null; }, options);
        window.addEventListener("touchmove", ({ touches: [touch] }) => look(touch.clientX, touch.clientY), options);
        window.addEventListener("touchend", leave, options);
        document.documentElement.addEventListener("pointerleave", leave, { signal });
        // Tilting a phone turns the scene, where the browser allows it unasked.
        if (window.DeviceOrientationEvent && !("requestPermission" in DeviceOrientationEvent))
          window.addEventListener("deviceorientation", ({ beta, gamma }) => {
            if (beta === null || gamma === null) return;
            live?.lean(Math.max(-1, Math.min(1, gamma / 28)), Math.max(-1, Math.min(1, (beta - 45) / 28)));
          }, options);
        window.addEventListener("click", (event) => {
          // Keyboard clicks have no position.
          if (!event.clientX && !event.clientY) return;
          live?.shock(event.clientX, event.clientY);
          if (!(event.target as HTMLElement).closest("a, button, input, label")) live?.fire(event.clientX, event.clientY);
        }, { signal });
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
      .catch((error) => {
        if (signal.aborted) return;
        if (import.meta.env.DEV) console.error(error);
        setState("fallback");
      });
    return () => {
      controller.abort();
      renderer.current = null;
      live?.destroy();
    };
  }, [renderer, still]);
  useEffect(() => {
    document.documentElement.dataset.film = state;
    return () => void delete document.documentElement.dataset.film;
  }, [state]);

  return (
    <div className="stage" data-still={still || undefined} aria-hidden="true">
      <canvas ref={canvas} data-state={state} />
      {state === "fallback" && <img src="/art/founder-memory.webp" alt="" width="920" height="610" />}
    </div>
  );
}
