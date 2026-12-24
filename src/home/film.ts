import { useEffect, type RefObject } from "react";
import { SHAPE, type CortexRenderer, type Scene } from "../cortex/renderer";

export const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));
/** How far y has moved from a to b, from 0 to 1. */
export const between = (y: number, a: number, b: number) => clamp((y - a) / (b - a));
export const smooth = (x: number) => x * x * (3 - 2 * x);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export type Section = { top: number; height: number };
export type Marks = Record<"voices" | "light" | "ask" | "orbit" | "connect" | "library" | "final", Section>;
export type Frame = {
  /** Eased scroll position in pixels. */
  y: number;
  width: number;
  height: number;
  time: number;
  marks: Marks;
};

/** Progress through a pinned section, from 0 when it sticks to 1 when it lets go. */
export const pinned = (frame: Frame, name: keyof Marks) => {
  const { top, height } = frame.marks[name];
  return between(frame.y, top, top + height - frame.height);
};

/** Where the brain rests on the first screen: beside the words, or above them. */
export function brainHome(width: number, height: number): [number, number] {
  if (width < 760) return [0.08, height < 720 ? 0.62 : 0.4];
  return height > width ? [0.06, 0.36] : [0.55, -0.02];
}

// Where the camera and the points are at any scroll position.
export function direct(frame: Frame): Scene {
  const { y, width, height: h, marks } = frame;
  const phone = width < 760;
  const { voices, light, ask, orbit, connect, final } = marks;
  const voicesEnd = voices.top + voices.height - h;
  const lightEnd = light.top + light.height - h;

  const home = brainHome(width, h);
  const scene: Scene = {
    from: SHAPE.brain,
    to: SHAPE.brain,
    mix: 0,
    fly: y / h * 0.13,
    spin: y / h * 0.5,
    scale: phone && h < 720 ? 0.8 : 1,
    center: home,
    prism: phone ? [-0.74, 0.74] : [-0.71, 0.63],
    prismScale: phone ? 0.6 : 0.5,
    prismGlow: 0.45,
    orbit: phone ? [0, 0, 0.98, 0.66] : [0, 0, 0.74, 0.68],
    level: 1,
  };

  // The brain grows until we are inside it.
  const inside = smooth(between(y, h * 0.05, voices.top));
  scene.scale *= 1 + inside * 1.9;
  scene.center = [mix(home[0], 0, inside), mix(home[1], 0, inside)];
  scene.prismScale *= 1 - between(y, 0, h * 0.3);

  if (y > voices.top - h * 0.45) {
    scene.to = SHAPE.tunnel;
    scene.mix = between(y, voices.top - h * 0.45, voices.top + h * 0.25);
  }
  if (y > voicesEnd - h * 0.05) {
    scene.from = SHAPE.tunnel;
    scene.to = SHAPE.light;
    scene.mix = between(y, voicesEnd - h * 0.05, light.top);
    scene.prism = phone ? [-0.02, 0.06] : [-0.08, -0.02];
    scene.prismScale = scene.mix * (phone ? 0.62 : 0.95);
    scene.prismGlow = scene.mix;
  }
  if (y > lightEnd) {
    scene.from = SHAPE.light;
    scene.to = SHAPE.tunnel;
    scene.mix = between(y, lightEnd, ask.top - h * 0.1);
    scene.prismScale *= 1 - between(y, lightEnd, lightEnd + h * 0.5);
    scene.prismGlow = 1 - scene.mix;
    scene.level = mix(1, 0.34, scene.mix);
  }
  if (y > orbit.top - h * 0.8) {
    scene.from = SHAPE.tunnel;
    scene.to = SHAPE.orbit;
    scene.mix = between(y, orbit.top - h * 0.8, orbit.top + h * 0.1);
    scene.level = mix(0.34, 1, scene.mix);
    scene.prismScale = 0;
    // The ring opens up around the setup panel, then fades behind it.
    const open = smooth(between(y, orbit.top + orbit.height - h, connect.top + h * 0.2));
    scene.orbit = [0, 0, scene.orbit[2] * (1 + open * 0.7), scene.orbit[3] * (1 + open * 0.7)];
    scene.level *= 1 - open * 0.86;
  }
  if (y > final.top - h * 1.1) {
    scene.from = SHAPE.orbit;
    scene.to = SHAPE.brain;
    scene.mix = between(y, final.top - h * 1.1, final.top - h * 0.1);
    scene.scale = phone ? 0.92 : 0.74;
    scene.center = phone ? [0.06, 0.6] : [0, 0.32];
    scene.level = mix(0.14, 1, scene.mix);
    scene.prismScale = 0;
  }
  return scene;
}

// One loop drives everything that follows the scroll. Positions ease toward
// the real scroll offset, so wheels and trackpads both feel fluid.
export function useFilm(
  root: RefObject<HTMLElement | null>,
  renderer: RefObject<CortexRenderer | null>,
  draw: (frame: Frame) => void,
  still: boolean,
) {
  useEffect(() => {
    const element = root.current;
    if (!element || still) return;
    let frame = 0;
    let last = performance.now();
    let y = window.scrollY;
    let marks: Marks | undefined;

    const measure = () => {
      const next: Partial<Marks> = {};
      for (const section of element.querySelectorAll<HTMLElement>("[data-mark]")) {
        const box = section.getBoundingClientRect();
        next[section.dataset.mark as keyof Marks] = { top: box.top + window.scrollY, height: box.height };
      }
      marks = next as Marks;
    };
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const goal = window.scrollY;
      // A jump (an anchor or the Back button) lands at once.
      y = Math.abs(goal - y) > window.innerHeight * 3 ? goal : y + (goal - y) * (1 - Math.exp(-dt * 11));
      if (Math.abs(goal - y) < 0.3) y = goal;
      if (!marks) return;
      const state: Frame = {
        y,
        width: document.documentElement.clientWidth,
        height: window.innerHeight,
        time: now / 1000,
        marks,
      };
      renderer.current?.setScene(direct(state));
      draw(state);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener("resize", measure);
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [root, renderer, draw, still]);
}
