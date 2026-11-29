// Publish only verified, immutable files. The application manifest changes atomically
// after every object in the requested cohort has passed a public CDN readback.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { put, head, BlobNotFoundError } from "@vercel/blob";
import { catalog } from "../server/catalog.mjs";

const cohort = process.argv[2];
const stateDir = process.env.PLAYBACK_PUBLISH_STATE;
if (!["pilot", "all"].includes(cohort) || !stateDir || !process.env.BLOB_READ_WRITE_TOKEN)
  throw Error("Supply pilot or all, PLAYBACK_PUBLISH_STATE, and the playback store's BLOB_READ_WRITE_TOKEN.");
mkdirSync(stateDir, { recursive: true });
const read = path => JSON.parse(readFileSync(path, "utf8"));
const root = new URL("../", import.meta.url);
const manifest = new URL("server/playback-cdn.json", root);
const copies = read(new URL("public/data/playback-copies.json", root));
const picks = read(new URL("public/data/everyone.json", root)).slice(0, 20);
const clips = new Map(catalog.map(c => [c.id, c]));
const sources = cohort === "all" ? catalog.flatMap(c => c.sources) : picks.map(p => clips.get(p.clipId).sources[0]);
const origin = "https://mntmhafhrncvdqjw.public.blob.vercel-storage.com";
const previous = existsSync(manifest) ? read(manifest) : null;
if (previous && previous.origin !== origin) throw Error("Manifest belongs to another store");
const files = cohort === "pilot" && previous ? { ...previous.files } : {};
let next = 0, done = 0;
const failures = [];
const digest = b => createHash("sha256").update(b).digest("hex");

async function bytes(url, expected) {
  const response = await fetch(url, {signal: AbortSignal.timeout(120000)});
  if (response.status !== 200) throw Error("GET " + new URL(url).hostname + " returned " + response.status);
  const data = Buffer.from(await response.arrayBuffer());
  if (data.length !== expected || data.toString("ascii", 4, 8) !== "ftyp") throw Error("Unexpected MP4 bytes");
  return data;
}
async function publish(source) {
  const key = (source.platform === "TikTok" ? "tt-" : "ig-") + source.id;
  const copy = copies[key];
  const size = copy?.bytes ?? source.bytes;
  const version = copy?.fileId ?? source.sha256;
  const checkpoint = join(stateDir, key + ".json");
  if (existsSync(checkpoint)) {
    const saved = read(checkpoint);
    if (saved.version === version && saved.origin === origin && /^[a-f0-9]{64}$/.test(saved.hash)) {
      files[key] = saved.hash;
      return;
    }
  }
  const url = copy ? "https://drive.usercontent.google.com/download?id=" + copy.fileId + "&export=download&confirm=t" : source.downloadUrl;
  const data = await bytes(url, size);
  const hash = digest(data);
  if (!copy && hash !== source.sha256) throw Error("Original SHA-256 mismatch");
  const pathname = "avc/" + hash + ".mp4";
  const publicUrl = origin + "/" + pathname;
  try {
    await head(publicUrl);
  } catch (error) {
    if (!(error instanceof BlobNotFoundError)) throw error;
    const blob = await put(pathname, data, { access: "public", contentType: "video/mp4", cacheControlMaxAge: 31536000, addRandomSuffix: false });
    if (blob.url !== publicUrl) throw Error("Unexpected playback store URL");
  }
  if (digest(await bytes(publicUrl, size)) !== hash) throw Error("CDN SHA-256 mismatch");
  writeFileSync(checkpoint + ".tmp", JSON.stringify({ origin, version, hash }));
  renameSync(checkpoint + ".tmp", checkpoint);
  files[key] = hash;
}
async function worker() {
  while (next < sources.length) {
    const s = sources[next++];
    for (let attempt = 0; attempt < 5; attempt++) {
      try { await publish(s); break; }
      catch (e) {
        if (attempt === 4) failures.push(s.id + " " + e.message);
        else await delay(1000 * 2 ** attempt + Math.random() * 500);
      }
    }
    done++;
    if (done % 25 === 0 || done === sources.length) console.log(done + "/" + sources.length + ", failures " + failures.length);
  }
}
await Promise.all(Array.from({length:12}, worker));
if (failures.length) throw Error(failures.join("\n"));
const entries = Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b)));
const temp = new URL(manifest.href + ".tmp");
writeFileSync(temp, JSON.stringify({origin, files:entries}, null, 2) + "\n");
renameSync(temp, manifest);
