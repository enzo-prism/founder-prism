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
    if (
      request.method === "GET" &&
      request.headers.get("accept")?.includes("text/html")
    )
      return Response.redirect(origin + "/agents", 302);
    const response = await handler(origin).fetch(request);
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(cors)) headers.set(name, value);
    return new Response(response.body, { status: response.status, headers });
  },
};
