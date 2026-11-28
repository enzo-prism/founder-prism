import { useEffect, useRef } from "react";

// Shared between the quote decoder and the waveform: how hard the founder is
// "speaking" right now.
export type Voice = {
  level: number; // 0 silent … 1 speaking
  impulse: number; // decaying kick added on each word
  seed: number; // changes per quote so each voice has its own shape
};

const GLYPHS = " .:-=+*o#%@";
const STRANDS = [
  [87, 220, 255],
  [120, 182, 255],
  [176, 150, 255],
  [232, 110, 240],
  [255, 79, 216],
];

// A dispersed voiceprint: five spectral strands that swell as the quote is
// spoken and overlap to white, like light recombining after a prism.
export function VoiceSignal({ voice }: { voice: React.RefObject<Voice> }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const context = element.getContext("2d");
    if (!context) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let visible = true;
    let running = false;
    let last = performance.now();
    let phase = 0;
    let amplitude = reduced ? 0.6 : 0;
    let seed = voice.current.seed;
    let shown = seed;
    let cols = 0;
    let rows = 0;
    let cellW = 6;
    let cellH = 9;
    let dpr = 1;

    function measure() {
      const box = element!.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const compact = box.height < 60;
      cellH = compact ? 4.4 : Math.max(6, Math.min(10, box.height / 15));
      cellW = cellH * 0.62;
      cols = Math.max(8, Math.floor(box.width / cellW));
      rows = Math.max(3, Math.floor(box.height / cellH));
      element!.width = Math.round(box.width * dpr);
      element!.height = Math.round(box.height * dpr);
      context!.setTransform(dpr, 0, 0, dpr, 0, 0);
      context!.font = `500 ${cellH * 1.05}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      context!.textAlign = "center";
      context!.textBaseline = "middle";
    }

    function draw(time: number) {
      const v = voice.current;
      context!.clearRect(0, 0, element!.width, element!.height);
      const mid = (rows - 1) / 2;
      const swing = rows * 0.3;
      const glyphs = GLYPHS.length - 1;
      for (let x = 0; x < cols; x++) {
        const t = x / (cols - 1);
        const envelope = Math.pow(Math.sin(Math.PI * t), 0.85);
        const heights = STRANDS.map((_, k) => {
          const wave =
            Math.sin(t * 8 + phase + k * 0.5 + shown) * 0.72 +
            Math.sin(t * 13.3 - phase * 1.35 + shown * 0.7 + k * 0.2) * 0.28 +
            Math.sin(t * 27 + phase * 2.2 + k) * 0.08 * v.impulse;
          // The strands fan apart mid-signal and recombine at the ends.
          const fan = (k - 2) * (0.7 + 0.5 * (1 - amplitude)) * Math.pow(envelope, 1.4);
          return mid + envelope * amplitude * swing * wave + fan;
        });
        for (let y = 0; y < rows; y++) {
          let r = 0;
          let g = 0;
          let b = 0;
          let light = 0;
          for (let k = 0; k < STRANDS.length; k++) {
            const d = Math.abs(y - heights[k]);
            const l = Math.max(0, 1 - d / 1.25) * (0.12 + 0.88 * envelope) / (1 + (1 - envelope) * 1.6);
            if (l <= 0) continue;
            r += STRANDS[k][0] * l;
            g += STRANDS[k][1] * l;
            b += STRANDS[k][2] * l;
            light += l;
          }
          if (light < 0.08) continue;
          // Overlapping strands recombine toward white.
          const white = Math.min(1, Math.max(0, light - 1) * 0.7);
          const scale = 1 / light;
          const brightness = Math.min(1, 0.35 + light * 0.55);
          const cr = (r * scale * (1 - white) + 245 * white) * brightness;
          const cg = (g * scale * (1 - white) + 245 * white) * brightness;
          const cb = (b * scale * (1 - white) + 250 * white) * brightness;
          const index = Math.min(glyphs, Math.max(1, Math.round(Math.min(1, light / 2.4) * glyphs)));
          const flicker =
            !reduced && Math.sin(x * 12.9898 + y * 78.233 + Math.floor(time * 9)) > 0.985;
          context!.fillStyle = `rgb(${cr | 0},${cg | 0},${cb | 0})`;
          context!.fillText(
            flicker ? GLYPHS[1 + ((x + y) % glyphs)] : GLYPHS[index],
            x * cellW + cellW / 2,
            y * cellH + cellH / 2,
          );
        }
      }
    }

    function tick(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const v = voice.current;
      if (v.seed !== seed) seed = v.seed;
      // Collapse to a line, swap the voice, then swell again.
      const target = seed !== shown ? 0 : 0.34 + v.level * 0.56 + v.impulse * 0.22;
      amplitude += (target - amplitude) * Math.min(1, dt * (target < amplitude ? 9 : 4));
      if (seed !== shown && amplitude < 0.04) shown = seed;
      v.impulse *= Math.exp(-dt * 6);
      phase += dt * (1.1 + v.level * 3.2);
      draw(now / 1000);
      if (running) frame = requestAnimationFrame(tick);
    }

    function sync() {
      const should = visible && !document.hidden && !reduced;
      if (should && !running) {
        running = true;
        last = performance.now();
        frame = requestAnimationFrame(tick);
      } else if (!should && running) {
        running = false;
        cancelAnimationFrame(frame);
      }
    }

    measure();
    draw(0);
    const resize = new ResizeObserver(() => {
      measure();
      draw(performance.now() / 1000);
    });
    resize.observe(element);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(element);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      running = false;
      cancelAnimationFrame(frame);
      resize.disconnect();
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [voice]);

  return <canvas ref={canvas} className="quote-signal" aria-hidden="true" />;
}
