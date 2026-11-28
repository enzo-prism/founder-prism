import { readFileSync } from "node:fs";
import { catalog } from "./catalog.mjs";

import {
  matchesSource,
  mostViewedSource,
  popularThreshold,
} from "../shared/popularity.mjs";

export const clips = [...catalog].sort(
  (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id),
);
const companies = JSON.parse(
  readFileSync(
    new URL("../public/data/founder-companies.json", import.meta.url),
    "utf8",
  ),
);
const estimates = JSON.parse(
  readFileSync(
    new URL("../public/data/net-worth.json", import.meta.url),
    "utf8",
  ),
);
export const byId = new Map(clips.map((c) => [c.id, c]));
export const fold = (text) =>
  text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
const indexed = clips.map((c) => ({
  c,
  head: fold([c.title, ...c.people].join(" ")),
  cues: c.segments.map((s) => fold(s.text)),
}));
const directory = new Map();
for (const c of clips)
  for (const person of new Set(c.people))
    directory.set(person, (directory.get(person) ?? 0) + 1);
const soloPreviews = new Map();
for (const clip of clips) {
  if (
    clip.poster &&
    clip.people.length === 1 &&
    !soloPreviews.has(clip.people[0])
  ) {
    soloPreviews.set(clip.people[0], clip.id);
  }
}
export const people = [...directory]
  .sort((a, b) => a[0].localeCompare(b[0]))
  .map(([name, clips]) => {
    const credit = companies[name];
    return {
      name,
      clips,
      previewClipId: soloPreviews.get(name) ?? null,
      ...(credit && { company: credit.company, source: credit.source }),
      companies: credit
        ? [
            { company: credit.company, source: credit.source },
            ...(credit.additional ?? []),
          ]
        : [],
      netWorth: estimates[name] ?? null,
    };
  });
export function overview(base) {
  return {
    name: "Founder Prism",
    snapshot: "2026-11-27",
    clips: clips.length,
    sourceVideos: clips.reduce((n, c) => n + c.sources.length, 0),
    namedPeople: people.length,
    popularClips: clips.filter((c) => matchesSource(c.sources, "", "popular"))
      .length,
    popularThreshold,
    popularCategory: base + "/?category=popular",
    unattributedClips: clips.filter((c) => !c.people.length).length,
    timedTranscripts: clips.filter((c) => c.segments.length).length,
    catalog: base + "/data/catalog.json",
    previewFrameTimes: base + "/data/preview-frames.json",
    portraitCredits: base + "/data/portraits.json",
    founderDirectory: base + "/data/founders.json",
    founderCompanies: base + "/data/founder-companies.json",
    everyonePicks: base + "/data/everyone.json",
    featuredQuotes: base + "/data/quotes.json",
    agentGuide: base + "/agents",
    mcp: base + "/mcp",
    attribution:
      "Named credits can include guests. An unresolved voice mapping does not identify which participant said a particular line. Check each clip’s credit and review fields.",
  };
}
export function summary(c, base) {
  return {
    id: c.id,
    title: c.title,
    people: c.people,
    tags: c.tags ?? [],
    date: c.date,
    seconds: c.seconds,
    credit: c.credit,
    creditSources: c.creditSources,
    review: c.review,
    platforms: [...new Set(c.sources.map((s) => s.platform))],
    url: base + "/?clip=" + c.id,
  };
}
export function detail(c, base) {
  return {
    ...summary(c, base),
    sources: c.sources.map((source) => ({
      ...source,
      playbackUrl:
        base +
        "/api/video?format=avc&id=" +
        (source.platform === "TikTok" ? "tt-" : "ig-") +
        source.id,
    })),
    transcript: {
      text: base + "/transcripts/" + c.id + ".txt",
      json: base + "/transcripts/" + c.id + ".json",
      webvtt: base + "/transcripts/" + c.id + ".vtt",
      cueCount: c.segments.length,
    },
    poster: c.poster ? base + "/stills/" + c.id + ".webp" : null,
  };
}
export function paginate(arr, offset, limit) {
  return {
    total: arr.length,
    offset,
    nextOffset: offset + limit < arr.length ? offset + limit : null,
    items: arr.slice(offset, offset + limit),
  };
}
function matchesFilters(c, founder, platform, category) {
  return (
    (!founder ||
      (fold(founder) === "unattributed"
        ? c.people.length === 0
        : c.people.some((p) => fold(p) === fold(founder)))) &&
    matchesSource(c.sources, platform, category)
  );
}
function keywords(q) {
  return [
    ...new Set(
      fold(q.trim())
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean),
    ),
  ];
}
export function searchClips(
  { query = "", founder, platform, category, offset, limit },
  base,
) {
  const words = keywords(query),
    phrase = fold(query.trim()),
    hits = [];
  for (const { c, head, cues } of indexed) {
    if (!matchesFilters(c, founder, platform, category)) continue;
    if (!words.length) {
      hits.push({ c, score: 0 });
      continue;
    }
    const text = head + " " + cues.join(" ");
    if (!words.every((w) => text.includes(w))) continue;
    const score =
      words.filter((w) => head.includes(w)).length * 2 +
      Number(head.includes(phrase)) * 4 +
      Number(cues.some((s) => s.includes(phrase)));
    hits.push({ c, score });
  }
  hits.sort(
    (a, b) =>
      b.score - a.score ||
      (category === "popular"
        ? mostViewedSource(b.c.sources, platform).views -
          mostViewedSource(a.c.sources, platform).views
        : 0),
  );
  const page = paginate(hits, offset, limit);
  return { ...page, items: page.items.map(({ c }) => summary(c, base)) };
}
export function searchPassages(
  { query, founder, platform, category, offset, limit },
  base,
) {
  const words = keywords(query),
    phrase = fold(query.trim()),
    hits = [];
  if (words.length)
    for (const { c, cues } of indexed) {
      if (!matchesFilters(c, founder, platform, category)) continue;
      cues.forEach((text, i) => {
        if (words.every((w) => text.includes(w)))
          hits.push({
            c,
            cue: c.segments[i],
            index: i,
            exact: text.includes(phrase),
          });
      });
    }
  hits.sort((a, b) => Number(b.exact) - Number(a.exact));
  const page = paginate(hits, offset, limit);
  return {
    ...page,
    items: page.items.map(({ c, cue, index }) => ({
      ...summary(c, base),
      cueIndex: index,
      secondsIntoClip: cue.t,
      passage: cue.text,
      watchAt: base + "/?clip=" + c.id + "&t=" + cue.t,
    })),
  };
}
