import { readFile } from "node:fs/promises";
import { handler } from "../server/mcp.mjs";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, MCP-Protocol-Version, MCP-Session-Id, MCP-Method, MCP-Name, Last-Event-ID",
  "Access-Control-Expose-Headers":
    "MCP-Protocol-Version, MCP-Session-Id, MCP-Method, MCP-Name",
};
export default {
  async fetch(request) {
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: cors });
    const origin = new URL(request.url).origin;
    const accept = request.headers.get("accept")?.trim() || "*/*";
    if (["GET", "HEAD"].includes(request.method) &&
        (accept === "*/*" || accept.includes("text/html")) &&
        !accept.includes("text/event-stream") &&
        !request.headers.has("mcp-session-id") && !request.headers.has("mcp-protocol-version")) {
      // Generic document readers often request */*. MCP streams explicitly
      // request text/event-stream. Keep their responses out of the document cache.
      try {
        const html = await readFile(new URL("../server/data/mcp-page.html", import.meta.url));
        return new Response(request.method === "HEAD" ? null : html, { headers: {
          ...cors, "content-type": "text/html; charset=utf-8", "cache-control": "no-store", vary: "Accept",
        } });
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
        return Response.redirect(origin + "/agents", 302);
      }
    }
    const response = await handler(origin).fetch(request);
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(cors)) headers.set(name, value);
    return new Response(response.body, { status: response.status, headers });
  },
};
