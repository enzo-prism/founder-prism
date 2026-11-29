import { readFile } from "node:fs/promises";
import { handler, version } from "../server/mcp.mjs";
import { emitMetric, normalizeClient } from "../server/metrics.mjs";
import { clips, people, snapshot } from "../server/library.mjs";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, MCP-Protocol-Version, MCP-Session-Id, MCP-Method, MCP-Name, Last-Event-ID",
  "Access-Control-Expose-Headers":
    "MCP-Protocol-Version, MCP-Session-Id, MCP-Method, MCP-Name",
};

function mcpMarkdown(origin) {
  return [
    "# Founder Prism MCP Server",
    "",
    `> Free, public, read-only Streamable HTTP MCP server (v${version}, snapshot ${snapshot}) indexing ${clips.length.toLocaleString("en-US")} curated founder clips from ${people.length} speakers with verbatim timestamped transcripts.`,
    "",
    `- **Endpoint:** ${origin}/mcp`,
    "- **Transport:** Streamable HTTP (no API key or sign-in)",
    `- **Server card:** ${origin}/.well-known/mcp/server-card.json`,
    `- **Agent skill:** ${origin}/skills/founder-prism/SKILL.md`,
    `- **llms.txt:** ${origin}/llms.txt`,
    "",
    "## Connect",
    "",
    "- Claude Code: `claude mcp add --transport http --scope user founder-prism " + origin + "/mcp`",
    "- Codex: `codex mcp add founder-prism --url " + origin + "/mcp`",
    "- Gemini CLI: `gemini mcp add --transport http -s user founder-prism " + origin + "/mcp`",
    `- One-click installers (Claude, Cursor, VS Code, Kiro, Goose, LM Studio): ${origin}/mcp#connect`,
    "",
    "## Key Tools",
    "",
    "- `find_advice` — Plain-language hybrid semantic + keyword search across founders with verbatim passages and `watchAt` links.",
    "- `compare_founders` — Contrast 2–5 founders (names or company names like Airbnb) on one subject in a single call.",
    "- `search_passages` — Ranked or exact-phrase (`exact: true`) transcript passage search.",
    "- `get_founder` / `list_founders` — Founder profiles, verified companies, dated Forbes net worth, top topics and clips.",
    "- `get_clip` / `get_transcript` — Full source metadata, SHA-256 checksums, and timestamped transcripts (supports time slicing).",
    "- `show_clip` — Inline MCP App video player starting at the cited second with captions and quote copy.",
    "",
  ].join("\n");
}

export default {
  async fetch(request) {
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: cors });
    const origin = new URL(request.url).origin;
    const accept = request.headers.get("accept")?.trim() || "*/*";
    const isMcpStream =
      accept.includes("text/event-stream") ||
      request.headers.has("mcp-session-id") ||
      request.headers.has("mcp-protocol-version");
    if (["GET", "HEAD"].includes(request.method) && !isMcpStream) {
      if (accept.includes("text/markdown")) {
        return new Response(request.method === "HEAD" ? null : mcpMarkdown(origin), {
          headers: {
            ...cors,
            "content-type": "text/markdown; charset=utf-8",
            "cache-control": "no-store",
            vary: "Accept",
          },
        });
      }
      if (accept === "*/*" || accept.includes("text/html")) {
        try {
          const html = await readFile(new URL("../server/data/mcp-page.html", import.meta.url));
          return new Response(request.method === "HEAD" ? null : html, {
            headers: {
              ...cors,
              "content-type": "text/html; charset=utf-8",
              "cache-control": "no-store",
              vary: "Accept",
            },
          });
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
          return Response.redirect(origin + "/agents", 302);
        }
      }
    }

    const started = performance.now();
    let rpcMethod = request.method.toLowerCase();
    let forward = request;
    if (request.method === "POST") {
      try {
        const raw = await request.text();
        forward = new Request(request.url, {
          method: request.method,
          headers: request.headers,
          body: raw,
        });
        const parsed = JSON.parse(raw);
        if (typeof parsed?.method === "string") rpcMethod = parsed.method;
        if (rpcMethod === "initialize") {
          emitMetric("mcp.initialize", 1, {
            client: normalizeClient(parsed?.params?.clientInfo?.name),
          });
        }
      } catch {
        /* pass through unmodified */
      }
    }
    try {
      const response = await handler(origin).fetch(forward);
      emitMetric("mcp.request", 1, {
        method: rpcMethod,
        outcome: response.ok ? "success" : "http_" + response.status,
      });
      if (rpcMethod !== "tools/call") {
        emitMetric("mcp.duration_ms", Math.round(performance.now() - started), {
          method: rpcMethod,
          tool: "none",
        });
      }
      const headers = new Headers(response.headers);
      for (const [name, value] of Object.entries(cors)) headers.set(name, value);
      headers.set("vary", "Accept");
      return new Response(response.body, { status: response.status, headers });
    } catch (error) {
      emitMetric("mcp.request", 1, { method: rpcMethod, outcome: "exception" });
      throw error;
    }
  },
};
