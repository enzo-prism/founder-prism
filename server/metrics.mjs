import { metric } from "@vercel/functions";

// Low-cardinality Vercel Custom Metrics + lightweight structured logging for
// production observability. metric() is a synchronous no-op outside Vercel.

const KNOWN_CLIENTS = [
  "claude",
  "codex",
  "cursor",
  "vscode",
  "gemini",
  "chatgpt",
  "openai",
  "grok",
  "perplexity",
  "muse",
  "kiro",
  "goose",
  "lmstudio",
  "windsurf",
  "antigravity",
  "founder-prism-site",
  "founder-prism-verifier",
];

export function normalizeClient(name) {
  const raw = String(name ?? "").trim().toLowerCase();
  if (!raw) return "unknown";
  for (const known of KNOWN_CLIENTS) if (raw.includes(known)) return known;
  return "other";
}

export function emitMetric(name, value, tags) {
  try {
    metric(name, value, tags);
  } catch {
    // Never let observability break a user or agent request.
  }
}

export function logWeakQuery(surface, query, extra = {}) {
  if (!process.env.VERCEL) return;
  try {
    console.info(
      JSON.stringify({
        event: "weak_match",
        surface,
        query: String(query).slice(0, 120),
        ...extra,
      }),
    );
  } catch {
    /* ignore */
  }
}
