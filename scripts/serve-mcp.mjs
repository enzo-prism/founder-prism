import { createServer } from "node:http";
import api from "../api/mcp.mjs";
import video from "../api/video.mjs";
const port = Number(process.env.PORT || 4398);
const siteOrigin = process.env.PUBLIC_BASE_URL || "http://localhost:5173";
createServer(async (req, res) => {
  try {
    const input = new Request(new URL(req.url || "/mcp", siteOrigin), {
      method: req.method,
      headers: req.headers,
      ...(["GET", "HEAD"].includes(req.method)
        ? {}
        : { body: req, duplex: "half" }),
    });
    const out = await (
      new URL(input.url).pathname === "/api/video" ? video : api
    ).fetch(input);
    res.writeHead(out.status, Object.fromEntries(out.headers));
    res.end(Buffer.from(await out.arrayBuffer()));
  } catch (err) {
    console.error(err);
    res.writeHead(500);
    res.end();
  }
}).listen(port, "127.0.0.1", () =>
  console.log(
    "Founder Prism MCP listening at http://127.0.0.1:" + port + "/mcp",
  ),
);
