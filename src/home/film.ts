import { useEffect, type RefObject } from "react";
import { SHAPE, type CortexRenderer, type Face, type Scene } from "../cortex/renderer";
import { FACE, rowAspect } from "../cortex/pictures";
import { faces, room } from "./content";

export const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));
/** How far y has moved from a to b, from 0 to 1. */
export const between = (y: number, a: number, b: number) => clamp((y - a) / (b - a));
export const smooth = (x: number) => x * x * (3 - 2 * x);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export type Section = { top: number; height: number; left: number; width: number };
export type Marks = Record<
  "voices" | "faces" | "light" | "ask" | "orbit" | "connect" | "work" | "library" | "final",
  Section
> & { people: Section; reply?: Section };
/** The founder answering in the ask scene. */
export type Guest = { key: string; before?: string; at: number };
export type Frame = {
  /** Eased scroll position in pixels. */
  y: number;
  width: number;
  height: number;
  time: number;
  /** Scroll speed from 0 to 1. */
  rush: number;
  marks: Marks;
};
/** What the page tells the film besides the scroll position. */
export type Cues = { guest?: Guest; voice: number; satellites: number };

/** Progress through a pinned section, from 0 when it sticks to 1 when it lets go. */
export const pinned = (frame: Frame, name: keyof Marks) => {
  const { top, height } = frame.marks[name]!;
  return between(frame.y, top, top + height - frame.height);
};

/** Position in the faces scene: 1.5 is halfway through the second founder. */
export const faceTime = (frame: Frame) => pinned(frame, "faces") * faces.length;
// Where in a founder's turn the next one starts to form.
const TURN = 0.76;

/** The orbit's angle, shared by the app names and the lines that reach them. */
export const orbitAngle = (frame: Frame) => frame.time * 0.05 + (frame.y / frame.height) * 0.5;

/** Where the brain rests on the first screen: beside the words, or above them. */
export function brainHome(width: number, height: number): [number, number] {
  if (width < 760) return [0.08, height < 720 ? 0.62 : 0.4];
  return height > width ? [0.06, 0.36] : [0.55, -0.02];
}

export const roomKey = (width: number) => (width < 760 ? "room-narrow" : "room-wide");

// Beside the quote on wide screens, sides alternating; above it on upright ones.
function speaker(index: number, width: number, height: number): Face {
  const { image: key } = faces[index];
  if (width / height < 1.05) {
    const half = Math.min(0.56, (width / height) * 1.02);
    return { key, box: [0, 0.87 - half, (half * height * FACE) / width, half] };
  }
  const half = 0.95;
  const across = Math.min(0.78, (half * height * FACE) / width);
  return { key, box: [index % 2 ? -0.46 : 0.46, -1 + half, across, (across * width) / FACE / height] };
}

// Where the camera and the points are at any scroll position.
export function direct(frame: Frame, cues: Cues): Scene {
  const { y, width, height: h, marks, time } = frame;
  const phone = width < 760;
  const { voices, faces: cast, light, ask, orbit, connect, library, final, reply } = marks;
  const voicesEnd = voices.top + voices.height - h;
  const castEnd = cast.top + cast.height - h;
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
    spokes: [cues.satellites, -orbitAngle(frame)],
    rush: frame.rush,
    voice: cues.voice,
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
  // The voices gather into one face, then the next.
  if (y > voicesEnd) {
    scene.from = SHAPE.tunnel;
    scene.to = SHAPE.face;
    scene.toFace = speaker(0, width, h);
    scene.mix = between(y, voicesEnd, cast.top + h * 0.12);
    scene.prismScale = 0;
  }
  if (y > cast.top + h * 0.12) {
    const at = Math.min(faceTime(frame), faces.length - 0.001);
    const index = Math.floor(at);
    scene.from = scene.to = SHAPE.face;
    scene.fromFace = speaker(index, width, h);
    scene.toFace = scene.fromFace;
    scene.mix = 0;
    if (index < faces.length - 1 && at - index > TURN) {
      scene.toFace = speaker(index + 1, width, h);
      scene.mix = (at - index - TURN) / (1 - TURN);
    }
  }
  if (y > castEnd) {
    scene.from = SHAPE.face;
    scene.fromFace = speaker(faces.length - 1, width, h);
    scene.to = SHAPE.light;
    scene.mix = between(y, castEnd, light.top);
    scene.prism = phone ? [-0.02, 0.06] : [-0.08, -0.02];
    scene.prismScale = scene.mix * (phone ? 0.62 : 0.95);
    scene.prismGlow = scene.mix;
  }

  // Behind the questions: a quiet tunnel, or the founder who answered.
  const { guest } = cues;
  const answered = guest && reply;
  // A picture that fills an empty element on the page and scrolls with it.
  const fill = (key: string, spot: Section, aspect: number, spill = 1): Face => {
    const middle = spot.top + spot.height / 2 - y;
    const half = Math.min(spot.height, (spot.width * spill) / aspect) / 2;
    return {
      key,
      box: [((spot.left + spot.width / 2) / width) * 2 - 1, 1 - (middle / h) * 2, (half * aspect * 2) / width, (half * 2) / h],
    };
  };
  const seat = (key: string) => fill(key, reply!, FACE, 1.25);
  const idle = answered ? SHAPE.face : SHAPE.tunnel;
  const quiet = answered ? 1 : 0.34;
  if (y > lightEnd) {
    scene.from = SHAPE.light;
    scene.to = idle;
    scene.toFace = answered ? seat(guest.key) : undefined;
    scene.mix = between(y, lightEnd, ask.top - h * 0.1);
    scene.prismScale *= 1 - between(y, lightEnd, lightEnd + h * 0.5);
    scene.prismGlow = 1 - scene.mix;
    scene.level = mix(1, quiet, scene.mix);
  }
  if (answered && y > ask.top - h * 0.1) {
    scene.from = guest.before ? SHAPE.face : SHAPE.tunnel;
    scene.fromFace = guest.before ? seat(guest.before) : undefined;
    scene.mix = between(time, guest.at, guest.at + 1.5);
    scene.level = guest.before ? 1 : mix(0.34, 1, scene.mix);
  }
  // On phones the answer's words sit over the film, so wait until they are read.
  const gather = orbit.top - h * (answered && phone ? 0.45 : 0.8);
  if (y > gather) {
    scene.from = idle;
    scene.fromFace = answered ? seat(guest.key) : undefined;
    scene.to = SHAPE.orbit;
    scene.mix = between(y, gather, orbit.top + h * 0.1);
    scene.level = mix(quiet, 1, scene.mix);
    scene.prismScale = 0;
    // The ring opens up around the setup panel, then fades behind it.
    const open = smooth(between(y, orbit.top + orbit.height - h, connect.top + h * 0.2));
    scene.orbit = [0, 0, scene.orbit[2] * (1 + open * 0.7), scene.orbit[3] * (1 + open * 0.7)];
    scene.level *= 1 - open * 0.86;
    // The wall of clips has the screen to itself.
    scene.level *= 1 - between(y, library.top - h * 0.9, library.top - h * 0.3);
  }
  // Everyone in one room.
  if (y > final.top - h * 0.9) {
    const people = phone ? room.narrow.length : room.wide.length;
    scene.from = SHAPE.orbit;
    scene.to = SHAPE.face;
    scene.toFace = fill(roomKey(width), marks.people, rowAspect(people), phone ? 1.1 : 1);
    scene.mix = between(y, final.top - h * 0.9, final.top - h * 0.1);
    scene.level = scene.mix;
    scene.prismScale = 0;
  }
  return scene;
}

// One loop drives everything that follows the scroll. Positions ease toward
// the real scroll offset, so wheels and trackpads both feel fluid.
export function useFilm(
  root: RefObject<HTMLElement | null>,
  renderer: RefObject<CortexRenderer | null>,
  cues: RefObject<Cues>,
  draw: (frame: Frame) => void,
  still: boolean,
) {
  useEffect(() => {
    const element = root.current;
    if (!element || still) return;
    let frame = 0;
    let last = performance.now();
    let y = window.scrollY;
    let rush = 0;
    let marks: Marks | undefined;

    const measure = () => {
      const next: Partial<Marks> = {};
      for (const section of element.querySelectorAll<HTMLElement>("[data-mark]")) {
        const { top, height, left, width } = section.getBoundingClientRect();
        next[section.dataset.mark as keyof Marks] = { top: top + window.scrollY, height, left, width };
      }
      marks = next as Marks;
    };
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const goal = window.scrollY;
      const before = y;
      // A jump (an anchor or the Back button) lands at once.
      const jump = Math.abs(goal - y) > window.innerHeight * 3;
      y = jump ? goal : y + (goal - y) * (1 - Math.exp(-dt * 11));
      if (Math.abs(goal - y) < 0.3) y = goal;
      const speed = jump || !dt ? 0 : Math.abs(y - before) / dt / window.innerHeight;
      rush += (clamp((speed - 0.4) / 5) - rush) * (1 - Math.exp(-dt * 7));
      if (!marks) return;
      const state: Frame = {
        y,
        width: document.documentElement.clientWidth,
        height: window.innerHeight,
        time: now / 1000,
        rush,
        marks,
      };
      renderer.current?.setScene(direct(state, cues.current));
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
  }, [root, renderer, cues, draw, still]);
}
