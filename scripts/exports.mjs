import { people as founderDirectory } from "../server/library.mjs";
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { matchesSource } from "../shared/popularity.mjs";

const root = fileURLToPath(new URL("../public/", import.meta.url));
const catalog = JSON.parse(
  await readFile(path.join(root, "data/catalog.json"), "utf8"),
);
const ids = new Set(),
  sources = new Set();
const playbackCopies = JSON.parse(
  await readFile(path.join(root, "data/playback-copies.json"), "utf8"),
);
const archivedSources = new Set(catalog.flatMap((clip) => clip.sources.map((s) =>
  (s.platform === "TikTok" ? "tt-" : "ig-") + s.id,
)));
for (const [id, copy] of Object.entries(playbackCopies)) {
  assert(archivedSources.has(id), id);
  assert.match(copy.fileId, /^[a-zA-Z0-9_-]+$/);
  assert(Number.isSafeInteger(copy.bytes) && copy.bytes > 0, id);
}
const out = path.join(root, "transcripts");
await mkdir(out, { recursive: true });
const timestamp = (seconds) =>
  new Date(Math.max(0, Math.round(seconds * 1000))).toISOString().slice(11, 23);
const safe = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/\s+/g, " ")
    .trim();
const portraitCredits = JSON.parse(
  await readFile(path.join(root, "data/portraits.json"), "utf8"),
);
const people = new Set(catalog.flatMap((clip) => clip.people));
for (const [name, portrait] of Object.entries(portraitCredits)) {
  assert(people.has(name) && portrait.credit && portrait.source, name);
  assert.match(portrait.image, /^\/portraits\/[a-z0-9-]+\.webp$/);
  await access(path.join(root, portrait.image.slice(1)));
}
const picks = JSON.parse(await readFile(path.join(root, "data/everyone.json"), "utf8"));
assert(picks.length && new Set(picks.map((pick) => pick.founder)).size === picks.length);
for (const { clipId, founder, title } of picks) {
  const clip = catalog.find((entry) => entry.id === clipId);
  assert(clip && clip.segments.length && title.trim(), clipId);
  assert.deepEqual(clip.people, [founder], clipId);
}
const quotes = JSON.parse(
  await readFile(path.join(root, "data/quotes.json"), "utf8"),
);
assert(
  quotes.length > 1 &&
    new Set(quotes.map((q) => q.founder)).size === quotes.length,
);
for (const quote of quotes) {
  const clip = catalog.find((c) => c.id === quote.clipId);
  assert(clip?.people.includes(quote.founder), quote.clipId);
  assert(
    Number.isFinite(quote.at) &&
      Number.isFinite(quote.end) &&
      quote.at >= 0 &&
      quote.at < quote.end &&
      quote.end <= clip.seconds,
    quote.clipId,
  );
  assert.equal(quote.url, "/?clip=" + quote.clipId + "&t=" + quote.at);
  const first = clip.segments.findIndex((cue) => cue.t === quote.cueAt);
  assert(first >= 0, "Missing transcript cue: " + quote.clipId);
  const prefix = quote.founder + ": ";
  const spoken = (cue) =>
    cue.text.startsWith(prefix) ? cue.text.slice(prefix.length) : cue.text;
  const passage = clip.segments
    .slice(first)
    .filter((cue) => cue.t < quote.end)
    .map(spoken)
    .join(" ");
  const offset = passage.indexOf(quote.text);
  assert(
    offset >= 0 && offset < spoken(clip.segments[first]).length,
    "Featured quote must be verbatim and begin in its cited cue: " +
      quote.clipId,
  );
}
for (const clip of catalog) {
  assert.match(clip.id, /^(tt|ig)-[a-zA-Z0-9_-]+$/);
  assert(!ids.has(clip.id) && clip.sources.length > 0, clip.id);
  ids.add(clip.id);
  assert(
    Array.isArray(clip.people) && clip.review && clip.title && clip.seconds > 0,
    clip.id,
  );
  for (const source of clip.sources) {
    const key = source.platform + ":" + source.id;
    assert(!sources.has(key), key);
    sources.add(key);
    assert.equal(
      new URL(source.downloadUrl).hostname,
      "drive.usercontent.google.com",
    );
    assert.equal(new URL(source.archiveUrl).hostname, "drive.google.com");
    assert(source.bytes > 0 && /^[0-9a-f]{64}$/.test(source.sha256), key);
    if (source.url)
      assert(
        ["www.tiktok.com", "www.instagram.com"].includes(
          new URL(source.url).hostname,
        ),
        key,
      );
  }
  if (clip.poster) await access(path.join(root, "stills", clip.id + ".webp"));
  assert.equal(
    clip.tags?.includes("Popular") ?? false,
    matchesSource(clip.sources, "", "popular"),
    "Popular tag disagrees with source views: " + clip.id,
  );
  const cues = clip.segments;
  const header = [
    clip.title,
    clip.people.join(", ") || "Unattributed",
    clip.credit,
    ...(clip.creditSources ?? []).map((url) => "Attribution source: " + url),
    clip.review,
    clip.date,
    ...clip.sources.map((s) => s.url || s.archiveUrl),
  ]
    .filter(Boolean)
    .join("\n");
  const body =
    cues.map((s) => "[" + timestamp(s.t) + "] " + s.text).join("\n\n") ||
    clip.review;
  const subtitles = [];
  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    assert(
      Number.isFinite(cue.t) && cue.t >= 0 && typeof cue.text === "string",
      clip.id,
    );
    const end = Math.max(cue.t + 0.15, cues[i + 1]?.t ?? clip.seconds);
    subtitles.push(
      timestamp(cue.t) + " --> " + timestamp(end) + "\n" + safe(cue.text),
    );
  }
  await Promise.all([
    writeFile(path.join(out, clip.id + ".txt"), header + "\n\n" + body + "\n"),
    writeFile(
      path.join(out, clip.id + ".vtt"),
      "WEBVTT\n\n" + subtitles.join("\n\n") + "\n",
    ),
    writeFile(
      path.join(out, clip.id + ".json"),
      JSON.stringify({
        id: clip.id,
        title: clip.title,
        people: clip.people,
        credit: clip.credit,
        creditSources: clip.creditSources,
        review: clip.review,
        segments: cues,
      }) + "\n",
    ),
  ]);
}
console.log(
  "Validated " +
    ids.size +
    " clips and " +
    sources.size +
    " video files. Wrote text, WebVTT, and JSON transcripts.",
);

await writeFile(path.join(root, "data/founders.json"), JSON.stringify(founderDirectory) + "\n");
