import { createServer } from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import api from "../api/mcp.mjs";
import video from "../api/video.mjs";
import search from "../api/search.mjs";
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
    const route = new URL(input.url).pathname;
    const out = await (
      route === "/api/video" ? video : route === "/api/search" ? search : api
    ).fetch(input);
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
