import { preconnect } from "react-dom";
import type { Source } from "./types";

// Keep one candidate. Only verified small renditions qualify for a full read.
let candidate: {
  url: string;
  timer: ReturnType<typeof setTimeout>;
  controller: AbortController;
  blob?: Blob;
} | undefined;

export function cancelPreparation(url?: string) {
  if (!candidate || (url && candidate.url !== url)) return;
  clearTimeout(candidate.timer);
  candidate.controller.abort();
  candidate = undefined;
}

export function preparePlayback(source: Source) {
  const url = source.playbackUrl;
  if (!url || document.hidden || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (connection?.saveData || ["slow-2g", "2g", "3g"].includes(connection?.effectiveType ?? "")) return;
  preconnect(new URL(url).origin);
  if (candidate?.url === url) return;
  cancelPreparation();
  if (!source.preloadBytes) return;
  const controller = new AbortController();
  const timer = setTimeout(async () => {
    try {
      const response = await fetch(url, { signal: controller.signal, credentials: "omit", priority: "low" });
      if (!response.ok || Number(response.headers.get("content-length")) !== source.preloadBytes) {
        await response.body?.cancel();
        return;
      }
      const blob = await response.blob();
      if (candidate?.controller === controller && blob.size === source.preloadBytes) candidate.blob = blob;
    } catch { /* An ordinary click always has the CDN path available. */ }
  }, 350);
  candidate = { url, controller, timer };
}

// Claim synchronously inside the click so audible playback retains its user gesture.
export function claimPrepared(url?: string) {
  const blob = candidate && candidate.url === url ? candidate.blob : undefined;
  cancelPreparation();
  return blob ? URL.createObjectURL(blob) : undefined;
}
