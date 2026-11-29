import manifest from "./playback-cdn.json" with { type: "json" };

export const playbackOrigin = manifest.origin;
export function playbackSource(source) {
  const key = (source.platform === "TikTok" ? "tt-" : "ig-") + source.id;
  const hash = manifest.files[key];
  return hash ? playbackOrigin + "/avc/" + hash + ".mp4" : undefined;
}
export function playbackUrls(source, base) {
  const proxy = base + "/api/video?format=avc&id=" + (source.platform === "TikTok" ? "tt-" : "ig-") + source.id;
  return { video: playbackSource(source) ?? proxy, proxy };
}
export function libraryClip({ segments, creditSources: _credits, sources, ...clip }) {
  return {
    ...clip, cues: segments.length,
    sources: sources.map(({sha256: _sha, viewsPostId: _post, ...source}) => ({
      ...source, playbackUrl: playbackSource(source),
    })),
  };
}
