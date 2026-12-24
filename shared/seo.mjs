import decisionIndex from "./decision-index.json" with { type: "json" };
export const SITE_ORIGIN = "https://founderprism.app";

const agentClients = {
  grok: "Grok Bot",
  muse: "Muse",
  claude: "Claude",
  codex: "Codex",
};

/** @type {Record<string, { path: string; output?: string; title: string; description: string; ogTitle: string; ogDescription: string; canonical: string }>} */
export const ROUTE_META = {
  "/": {
    path: "/",
    title: "Founder Prism — Give Your AI Agent a Founder’s Brain",
    description:
      "Connect Claude, ChatGPT, Codex or Cursor to 1,300+ clips of real founder advice. Every answer carries the exact quote and the second it was said. Free, no key.",
    ogTitle: "Give your agent a founder’s brain.",
    ogDescription:
      "Connect your AI to 1,300+ clips of real founder advice, with exact quotes and timestamped links. Free public MCP server, no key.",
    canonical: SITE_ORIGIN + "/",
  },
  "/library": {
    path: "/library",
    output: "/_pages/library",
    title: "Clip Library — Founder Prism",
    description:
      "Search and watch 1,300+ short clips of firsthand advice from history’s greatest founders, sorted by founder and topic, with full transcripts.",
    ogTitle: "The Founder Prism library",
    ogDescription:
      "1,300+ short clips of firsthand founder advice, searchable by question, founder and topic, with full transcripts.",
    canonical: SITE_ORIGIN + "/library",
  },
  ...Object.fromEntries([
    { path: "/decisions", title: "Decision briefs", description: "Explore a decision through founder passages, their limits, and a small experiment." },
    { path: "/decisions/pilot", title: "Compare two answers", description: "A private, randomized comparison of answers to a founder decision." },
    ...decisionIndex.map(c => ({ path: "/decisions/" + c.id, title: c.question, description: c.constraint })),
  ].map(({ path, title, description }) => [path, { path, title: title + " — Founder Prism", description, ogTitle: title, ogDescription: description, canonical: SITE_ORIGIN + path, output: "/_pages" + path }])),
  "/about": {
    path: "/about",
    output: "/_pages/about",
    title: "About — Founder Prism",
    description:
      "How Enzo Sison turned three years of saved founder interviews into a free, searchable clip library for founders and their AI agents.",
    ogTitle: "About — Founder Prism",
    ogDescription:
      "Enzo Sison started clipping interviews to help him run Prism solo. Those moments became a free library you and your AI agent can search.",
    canonical: SITE_ORIGIN + "/about",
  },
  "/founders": {
    path: "/founders",
    output: "/_pages/founders",
    title: "Founders Directory — Founder Prism",
    description:
      "Explore 180+ founders and builders in Founder Prism, with verified companies, dated net-worth sources, and direct links to every video clip.",
    ogTitle: "Founders Directory — Founder Prism",
    ogDescription:
      "Browse 180+ founders and builders in Founder Prism, with verified companies, dated net-worth sources, and direct links to every clip.",
    canonical: SITE_ORIGIN + "/founders",
  },
  "/agents": {
    path: "/agents",
    output: "/_pages/agents",
    title: "AI Agents & MCP Server — Founder Prism",
    description:
      "Connect Claude, Codex, Cursor, or Grok Bot to Founder Prism via public MCP. Search 1,300+ founder clips and transcripts with timestamped citations — free.",
    ogTitle: "Founder Prism for Agents — Public MCP Server",
    ogDescription:
      "Connect Claude, Codex, Cursor, Grok Bot, or Muse to 1,300+ founder clips and verbatim transcripts via public MCP. No API key or sign-in.",
    canonical: SITE_ORIGIN + "/agents",
  },
  // /mcp is also the MCP endpoint. Browsers are rewritten to this page's HTML
  // at /mcp-page, so no static file can shadow the endpoint for agents.
  "/mcp": {
    path: "/mcp",
    output: "/mcp-page",
    title: "Founder Prism MCP Server & API Docs — Free Public Founder Knowledge Base",
    description:
      "Founder Prism's free public MCP server and API documentation: give any AI agent founders' exact words with timestamped video links. Install in one click, try it live, no key.",
    ogTitle: "Founder Prism MCP Server",
    ogDescription:
      "A free, public MCP server with 1,300+ founder clips. Ask in plain language, get exact quotes with links to the second. Try it live.",
    canonical: SITE_ORIGIN + "/mcp",
  },
  "/privacy": {
    path: "/privacy",
    output: "/_pages/privacy",
    title: "Privacy Policy — Founder Prism",
    description:
      "How Founder Prism handles privacy, analytics, Global Privacy Control, browser-only storage, and read-only MCP requests. No accounts or logins required.",
    ogTitle: "Privacy Policy — Founder Prism",
    ogDescription:
      "Founder Prism requires no sign-in or personal account. Read how regional analytics, Global Privacy Control, and local browser storage work.",
    canonical: SITE_ORIGIN + "/privacy",
  },
  "/contact": {
    path: "/contact",
    output: "/_pages/contact",
    title: "Contact — Founder Prism",
    description:
      "Contact Enzo Sison and Prism about Founder Prism: attribution corrections, clip suggestions, MCP integrations, press inquiries, and source requests.",
    ogTitle: "Contact — Founder Prism",
    ogDescription:
      "Reach Enzo Sison and the Prism team regarding Founder Prism clips, speaker attribution, MCP integrations, or press.",
    canonical: SITE_ORIGIN + "/contact",
  },
  ...Object.fromEntries(
    Object.entries(agentClients).map(([id, name]) => [
      "/agents/" + id,
      {
        path: "/agents/" + id,
        output: "/_pages/agents/" + id,
        title: `Connect ${name} via MCP — Founder Prism`,
        description: `Add Founder Prism to ${name} in seconds with no API key. Search 1,300+ founder video clips, verbatim transcripts, and timestamped links.`,
        ogTitle: `Connect ${name} to Founder Prism`,
        ogDescription: `Give ${name} free, read-only MCP access to 1,300+ founder video clips, verbatim transcripts, and exact timestamped citations.`,
        canonical: `${SITE_ORIGIN}/agents/${id}`,
      },
    ]),
  ),
};

export function getRouteMeta(pathname) {
  const normalized = pathname.replace(/\/$/, "") || "/";
  return ROUTE_META[normalized] ?? ROUTE_META["/"];
}

function escapeAttr(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function escapeText(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function applyMetaToHtml(html, meta) {
  return html
    .replace(
      /<title>[^<]*<\/title>/,
      `<title>${escapeText(meta.title)}</title>`,
    )
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
      `<meta name="description" content="${escapeAttr(meta.description)}" />`,
    )
    .replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/>/,
      `<link rel="canonical" href="${escapeAttr(meta.canonical)}" />`,
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:url" content="${escapeAttr(meta.canonical)}" />`,
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:title" content="${escapeAttr(meta.ogTitle)}" />`,
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:description" content="${escapeAttr(meta.ogDescription)}" />`,
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/,
      `<meta name="twitter:title" content="${escapeAttr(meta.ogTitle)}" />`,
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/,
      `<meta name="twitter:description" content="${escapeAttr(meta.ogDescription)}" />`,
    );
}
