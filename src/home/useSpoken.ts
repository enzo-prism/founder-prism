import { useCallback, useEffect, useRef, useState } from "react";
import { track } from "../analytics";

type Line = { name: string; video?: string; at: number; end: number };

function cue(
  player: HTMLAudioElement,
  video: string,
  from: number,
  on: Record<"playing" | "moved" | "ended" | "failed", () => void>,
) {
  player.preload = "auto";
  player.src = video + "#t=" + from.toFixed(2);
  player.onloadedmetadata = () => {
    if (Math.abs(player.currentTime - from) > 0.3) player.currentTime = from;
  };
  player.onplaying = on.playing;
  player.ontimeupdate = on.moved;
  player.onended = on.ended;
  player.onerror = on.failed;
}

/** Plays one founder's line from their own video, sound only. */
export function useSpoken() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const line = useRef<Line | null>(null);
  const [state, setState] = useState<{ name: string; status: "loading" | "playing" | "failed" } | null>(null);

  const stop = useCallback(() => {
    audio.current?.pause();
    if (!line.current) return;
    line.current = null;
    setState(null);
  }, []);
  useEffect(() => stop, [stop]);

  const play = useCallback((next: Line) => {
    if (!next.video) return;
    if (line.current?.name === next.name) return stop();
    const player = (audio.current ??= new Audio());
    line.current = next;
    setState({ name: next.name, status: "loading" });
    const mine = () => line.current === next;
    const from = Math.max(0, next.at - 0.08);
    const failed = () => {
      if (!mine()) return;
      line.current = null;
      setState({ name: next.name, status: "failed" });
    };
    cue(player, next.video, from, {
      playing: () => mine() && setState({ name: next.name, status: "playing" }),
      moved: () => mine() && player.currentTime > next.end + 0.12 && stop(),
      ended: () => mine() && stop(),
      failed,
    });
    player.play().catch((error: DOMException) => {
      if (error.name !== "AbortError") failed();
    });
    track("home_hear", { founder: next.name });
  }, [stop]);

  /** How much of the line has been said, or null when nobody is speaking. */
  const progress = useCallback(() => {
    const current = line.current;
    const player = audio.current;
    if (!current || !player || player.paused || player.readyState < 3) return null;
    if (player.currentTime >= current.end + 0.12) {
      stop();
      return null;
    }
    if (player.currentTime < current.at - 0.5) return 0;
    return Math.min(1, (player.currentTime - current.at) / (current.end - current.at));
  }, [stop]);

  return { state, play, stop, progress, speaking: line };
}
