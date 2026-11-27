export const popularThreshold = 50_000;

// Platform and category must match the same source of a cross-posted clip.
export function matchesSource(sources, platform, category) {
  return sources.some(
    (source) =>
      (!platform || source.platform === platform) &&
      (category !== "popular" || source.views >= popularThreshold),
  );
}

export function mostViewedSource(sources, platform) {
  let top;
  for (const source of sources) {
    if (
      (!platform || source.platform === platform) &&
      Number.isFinite(source.views) &&
      (!top || source.views > top.views)
    )
      top = source;
  }
  return top;
}
