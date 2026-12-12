import decision from "../api/decision.mjs";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import api from "../api/mcp.mjs";
import video from "../api/video.mjs";
import search from "../api/search.mjs";
import clip from "../api/clip.mjs";
import page from "../api/page.mjs";
const port = Number(process.env.PORT || 4398);
const siteOrigin = process.env.PUBLIC_BASE_URL || "http://localhost:5173";
createServer(async (req, res) => {
  const controller = new AbortController();
  res.once("close", () => controller.abort());
  try {
    const input = new Request(new URL(req.url || "/mcp", siteOrigin), {
      method: req.method,
      headers: req.headers,
      signal: controller.signal,
      ...(["GET", "HEAD"].includes(req.method)
        ? {}
        : { body: req, duplex: "half" }),
    });
    const url = new URL(input.url);
    const route = url.pathname;
    // As in vercel.json: /clips/<file> reaches api/clip.
    if (route.startsWith("/clips/")) url.searchParams.set("file", route.slice(7));
    const out = await (
      route === "/api/decision" ? decision : route === "/api/video"
        ? video
        : route === "/api/search"
          ? search
          : route === "/api/page"
            ? page
            : route === "/api/clip" || route.startsWith("/clips/")
              ? clip
              : api
    ).fetch(route.startsWith("/clips/") ? new Request(url, input) : input);
    res.writeHead(out.status, Object.fromEntries(out.headers));
    if (out.body) await pipeline(Readable.fromWeb(out.body), res);
    else res.end();
  } catch (err) {
    if (controller.signal.aborted) return;
    console.error(err);
    if (res.headersSent) res.destroy();
    else res.writeHead(500).end();
  }
}).listen(port, "127.0.0.1", () =>
  console.log(
    "Founder Prism MCP listening at http://127.0.0.1:" + port + "/mcp",
  ),
);
