import assert from "node:assert/strict";
import { matchesSource, mostViewedSource } from "../shared/popularity.mjs";

const sources = [
  { platform: "Instagram", views: 49_999 },
  { platform: "TikTok", views: 1 },
];
assert(!matchesSource(sources, "", "popular"));
sources[1].views = 50_000;
assert(matchesSource(sources, "", "popular"));
assert(matchesSource(sources, "TikTok", "popular"));
assert(!matchesSource(sources, "Instagram", "popular"));
assert(matchesSource(sources, "Instagram"));
assert.equal(mostViewedSource(sources, "").platform, "TikTok");
assert(!matchesSource([{ platform: "TikTok" }], "", "popular"));
console.log(
  "Popular threshold, cross-posts, platform filtering and missing metrics passed.",
);
