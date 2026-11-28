import picks from "../public/data/everyone.json";
import type { Clip } from "./types";
import { hookFor } from "./library/topics";

const headlines = new Map(picks.map((pick) => [pick.clipId, pick.title]));

export function displayTitle(clip: Clip) {
  return headlines.get(clip.id) ?? hookFor(clip.id) ?? clip.title;
}

export function everyoneClips(catalog: Clip[]) {
  const byId = new Map(catalog.map((clip) => [clip.id, clip]));
  return picks.flatMap(({ clipId }) => {
    const clip = byId.get(clipId);
    return clip ? [clip] : [];
  });
}
