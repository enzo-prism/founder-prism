import { clips } from "../server/library.mjs";

// Resolve only files from the public catalog. A client cannot supply an upstream URL.
const videos = new Map(
  clips.flatMap((clip) =>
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
    const source = videos.get(new URL(request.url).searchParams.get("id"));
    if (!source) return new Response("Unknown video", { status: 404 });
    const requested = request.headers.get("range");
    const range = rangeFor(requested, source.bytes);
    if (!range)
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": "bytes */" + source.bytes },
      });
    const [start, last] = range;
    const end = requested ? Math.min(last, start + chunkSize - 1) : last;
    const headers = {
      "Accept-Ranges": "bytes",
      "Content-Type": "video/mp4",
      "Content-Length": String(end - start + 1),
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    };
    if (requested)
      headers["Content-Range"] =
        "bytes " + start + "-" + end + "/" + source.bytes;
    const status = requested ? 206 : 200;
    if (request.method === "HEAD")
      return new Response(null, { status, headers });
    const upstream = await fetch(source.downloadUrl, {
      headers: requested ? { Range: "bytes=" + start + "-" + end } : {},
      signal: request.signal,
    });
    if (
      upstream.status !== status ||
      !upstream.headers
        .get("content-type")
        ?.match(/video\/mp4|application\/octet-stream/)
    ) {
      await upstream.body?.cancel();
      return new Response(
        "Archive player temporarily unavailable. Use the alternate player.",
        { status: 502 },
      );
    }
    return new Response(upstream.body, { status, headers });
  },
};
