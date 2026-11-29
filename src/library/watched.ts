// Recently opened clips and playback progress, kept only in this browser for
// the Keep watching row. Backward-compatible with legacy string[] entries.
const KEY = "founder-prism:watched";
const EVENT = "fp-watched-change";

export type WatchedEntry = {
  id: string;
  t: number;
  duration: number;
  updatedAt: number;
};

function parseRaw(): WatchedEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    const out: WatchedEntry[] = [];
    const seen = new Set<string>();
    for (const item of raw) {
      if (typeof item === "string" && !seen.has(item)) {
        seen.add(item);
        out.push({ id: item, t: 0, duration: 0, updatedAt: 0 });
      } else if (
        item &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        !seen.has(item.id)
      ) {
        seen.add(item.id);
        out.push({
          id: item.id,
          t: Number.isFinite(item.t) ? Math.max(0, item.t) : 0,
          duration: Number.isFinite(item.duration) ? Math.max(0, item.duration) : 0,
          updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : 0,
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function readWatched(): string[] {
  return parseRaw().map((entry) => entry.id);
}

export function readWatchedMap(): Map<string, WatchedEntry> {
  return new Map(parseRaw().map((entry) => [entry.id, entry]));
}

export function resumeSecondFor(id: string): number | undefined {
  const entry = readWatchedMap().get(id);
  if (!entry || entry.t < 3) return undefined;
  if (entry.duration > 0 && entry.t >= entry.duration - 4) return undefined;
  return Math.floor(entry.t);
}

export function rememberWatched(id: string, t?: number, duration?: number) {
  try {
    const list = parseRaw();
    const prev = list.find((entry) => entry.id === id);
    const entry: WatchedEntry = {
      id,
      t: t !== undefined && Number.isFinite(t) ? Math.max(0, Math.round(t)) : prev?.t ?? 0,
      duration:
        duration !== undefined && Number.isFinite(duration) && duration > 0
          ? Math.round(duration)
          : prev?.duration ?? 0,
      updatedAt: Date.now(),
    };
    const next = [entry, ...list.filter((item) => item.id !== id)].slice(0, 24);
    localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // Storage can be unavailable (private mode, blocked site data).
  }
}

export function onWatchedChange(listener: () => void) {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
