import manifest from "./playback-cdn.json" with { type: "json" };

import copies from "../public/data/playback-copies.json" with { type: "json" };

export const playbackOrigin = manifest.origin;
function sourceKey(source) {
  return (source.platform === "TikTok" ? "tt-" : "ig-") + source.id;
}
export function playbackSource(source) {
  const hash = manifest.files[sourceKey(source)];
  return hash ? playbackOrigin + "/avc/" + hash + ".mp4" : undefined;
}
export function playbackUrls(source, base) {
  const proxy = base + "/api/video?format=avc&id=" + sourceKey(source);
  return { video: playbackSource(source) ?? proxy, proxy };
}
export function libraryClip({ segments, creditSources: _credits, sources, ...clip }) {
  return {
    ...clip, cues: segments.length,
    sources: sources.map(({ sha256: _sha, viewsPostId: _post, ...source }) => {
      const playbackUrl = playbackSource(source);
      const bytes = copies[sourceKey(source)]?.bytes ?? source.bytes;
      return {
        ...source, playbackUrl,
        standbyBytes: playbackUrl && bytes <= 2 * 1024 * 1024 ? bytes : undefined,
        preloadBytes: playbackUrl && bytes <= 512 * 1024 ? bytes : undefined,
      };
    }),
  };
}
