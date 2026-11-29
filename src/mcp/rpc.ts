// A minimal browser MCP client for the /mcp page. The server serves legacy
// stateless HTTP, so each JSON-RPC request stands on its own.
let next = 0;

export type RpcExchange = { request: unknown; response: unknown };

export async function rpc<T>(method: string, params?: unknown, signal?: AbortSignal) {
  const request = { jsonrpc: "2.0", id: ++next, method, ...(params ? { params } : {}) };
  const response = await fetch("/mcp", {
    method: "POST",
    signal,
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-06-18",
    },
    body: JSON.stringify(request),
  });
  if (!response.ok) throw Error("The MCP server answered " + response.status);
  const text = await response.text();
  // Streamable HTTP may answer as server-sent events: take the last message.
  const body = response.headers.get("content-type")?.includes("text/event-stream")
    ? JSON.parse(
        text
          .split("\n")
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trim())
          .at(-1) ?? "{}",
      )
    : JSON.parse(text);
  if (body.error) throw Error(body.error.message);
  return { result: body.result as T, exchange: { request, response: body } as RpcExchange };
}

export type ToolInfo = {
  name: string;
  title?: string;
  description?: string;
  inputSchema?: {
    properties?: Record<string, { type?: string; description?: string; default?: unknown; enum?: string[] }>;
    required?: string[];
  };
};
export type PromptInfo = {
  name: string;
  title?: string;
  description?: string;
  arguments?: { name: string; required?: boolean; description?: string }[];
};
export type Advice = {
  rank: number;
  id: string;
  lesson: string;
  people: string[];
  company: string | null;
  relevance?: "strong" | "related" | "weak";
  similarity?: number;
  secondsIntoClip?: number;
  passage?: string;
  at?: string;
  watchAt?: string;
};
export type ComparedFounder = {
  founder: string;
  company: string | null;
  match: "strong" | "partial" | "weak" | "unrated";
  clips: Advice[];
};
export type ShownClip = {
  id: string;
  title: string;
  people: string;
  at: number;
  url: string;
  watchAt: string;
  video: string;
  captions: string | null;
  poster: string | null;
  cues: { t: number; text: string; label?: string }[];
};
