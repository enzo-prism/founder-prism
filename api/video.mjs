import { readFileSync } from "node:fs";
import { catalog } from "../server/catalog.mjs";

const renditions = JSON.parse(
  readFileSync(
    new URL("../public/data/playback-copies.json", import.meta.url),
    "utf8",
  ),
);

// Resolve only files from the public catalog. A client cannot supply an upstream URL.
const videos = new Map(
  catalog.flatMap((clip) =>
    clip.sources.map((source) => [
      (source.platform === "TikTok" ? "tt-" : "ig-") + source.id,
      source,
    ]),
  ),
);
const chunkSize = 2 * 1024 * 1024;
function rangeFor(header, size) {
  if (!header) return [0, size - 1];
  const m = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!m || (!m[1] && !m[2])) return null;
  const first = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const last = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return Number.isSafeInteger(first) &&
    Number.isSafeInteger(last) &&
    first >= 0 &&
    first <= last
    ? [first, last]
    : null;
}
export default {
  async fetch(request) {
    if (!["GET", "HEAD"].includes(request.method))
      return new Response(null, {
        status: 405,
        headers: { Allow: "GET, HEAD" },
      });
    const params = new URL(request.url).searchParams;
    const id = params.get("id");
    const source = videos.get(id);
    if (!source) return new Response("Unknown video", { status: 404 });
    // The original media endpoint retains byte identity for existing clients.
    const copy = params.get("format") === "avc" ? renditions[id] : null;
    const downloadUrl = copy
      ? "https://drive.usercontent.google.com/download?id=" +
        copy.fileId +
        "&export=download&confirm=t"
      : source.downloadUrl;
    const size = copy?.bytes ?? source.bytes;
    const etag = '"' + (copy?.fileId ?? source.sha256) + '"';
    const ifRange = request.headers.get("if-range");
    const requested =
      !ifRange || ifRange === etag ? request.headers.get("range") : null;
    const range = rangeFor(requested, size);
    if (!range)
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": "bytes */" + size },
      });
    const [start, last] = range;
    const end = requested ? Math.min(last, start + chunkSize - 1) : last;
    const headers = {
      ETag: etag,
      Vary: "Range",
      "Accept-Ranges": "bytes",
      "Content-Type": "video/mp4",
      "Content-Length": String(end - start + 1),
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    };
    if (requested)
      headers["Content-Range"] = "bytes " + start + "-" + end + "/" + size;
    const status = requested ? 206 : 200;
    if (request.method === "HEAD")
      return new Response(null, { status, headers });
    let upstream;
    try {
      upstream = await fetch(downloadUrl, {
        headers: requested ? { Range: "bytes=" + start + "-" + end } : {},
        signal: request.signal,
      });
    } catch (error) {
      if (request.signal.aborted) throw error;
      return new Response("Video temporarily unavailable.", { status: 502 });
    }
    const length = upstream.headers.get("content-length");
    if (
      upstream.status !== status ||
      (requested &&
        upstream.headers.get("content-range") !== headers["Content-Range"]) ||
      (length !== null && Number(length) !== end - start + 1) ||
      !upstream.headers
        .get("content-type")
        ?.match(/video\/mp4|application\/octet-stream/)
    ) {
      await upstream.body?.cancel();
      return new Response("Video temporarily unavailable.", { status: 502 });
    }
    return new Response(upstream.body, { status, headers });
  },
};
