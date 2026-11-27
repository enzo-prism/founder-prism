import assert from "node:assert/strict";
import { readFile, rename, writeFile } from "node:fs/promises";
import { matchesSource } from "../shared/popularity.mjs";

const input = process.argv[2];
if (!input)
  throw new Error("Usage: node scripts/import-views.mjs <metrics.json>");
const file = new URL("../public/data/catalog.json", import.meta.url);
const catalog = JSON.parse(await readFile(file, "utf8"));
const records = JSON.parse(await readFile(input, "utf8"));
assert(Array.isArray(records), "Expected an array of source metrics");
const key = (s) => s.platform + ":" + s.id;
const sources = new Map(
  catalog.flatMap((clip) =>
    clip.sources.map((source) => [key(source), source]),
  ),
);
const seen = new Set();
for (const row of records) {
  const id = key(row);
  const source = sources.get(id);
  assert(source && !seen.has(id), "Unknown or duplicate source: " + id);
  seen.add(id);
  assert(Number.isSafeInteger(row.views) && row.views >= 0, id);
  assert(/^\d{4}-\d{2}-\d{2}$/.test(row.asOf), id);
  assert.equal(new Date(row.asOf).toISOString().slice(0, 10), row.asOf);
  if (source.viewsAsOf && row.asOf < source.viewsAsOf) continue;
  if (source.carousel) {
    assert(typeof row.parentId === "string" && row.parentId.length, id);
    source.viewsPostId = row.parentId;
  }
  source.views = row.views;
  source.viewsAsOf = row.asOf;
}
for (const clip of catalog) {
  const tags = (clip.tags ?? []).filter((tag) => tag !== "Popular");
  if (matchesSource(clip.sources, "", "popular")) tags.push("Popular");
  clip.tags = tags;
}
const temp = new URL("catalog." + process.pid + ".tmp", file);
await writeFile(temp, JSON.stringify(catalog) + "\n");
await rename(temp, file);
console.log("Imported", seen.size, "source measurements.");
