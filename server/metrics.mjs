import { metric } from "@vercel/functions";

// Low-cardinality Vercel Custom Metrics for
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
  // Directories, uptime checks and audits connect far more often than people do.
  if (/index|scan|audit|crawl|registry|directory|monitor|probe|health|bot\b|check|verif|inspect|test/.test(raw)) return "directory";
  return "other";
}

export function emitMetric(name, value, tags) {
  try {
    metric(name, value, tags);
  } catch {
    // Never let observability break a user or agent request.
  }
}
