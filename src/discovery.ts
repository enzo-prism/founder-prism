import type { Clip } from "./types";

// Input is newest first. Each pass features each credited person at most once.
export function mixFounders(clips: Clip[]): Clip[] {
  const result: Clip[] = [];
  let remaining = clips;
  while (remaining.length) {
    const shown = new Set<string>();
    const next: Clip[] = [];
    for (const clip of remaining) {
      const names = clip.people.length ? clip.people : ["Unattributed"];
      if (names.some((name) => shown.has(name))) {
        next.push(clip);
      } else {
        result.push(clip);
        for (const name of names) shown.add(name);
      }
    }
    remaining = next;
  }
  return result;
}
