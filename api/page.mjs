import { decisionCases, decisionById } from "../server/reviewed-decisions.mjs";
import { exampleBrief } from "../server/decision-brief.mjs";
import { readFileSync } from "node:fs";
import {
  browse,
  clips,
  founderProfile,
  lessonOf,
  people,
  personBySlug,
  snapshot,
  topicList,
} from "../server/library.mjs";
import { applyMetaToHtml, ROUTE_META, SITE_ORIGIN } from "../shared/seo.mjs";
import { clipUrl, clock, markdownUrl } from "../shared/clipMarkdown.mjs";

// Handles:
// 1. Canonical Founder (/founders/:slug) and Topic (/topics/:topic) pages in
//    both prerendered HTML (with JSON-LD) and Markdown (Accept: text/markdown).
// 2. Markdown content negotiation (Accept: text/markdown) for all core routes
//    and agent-friendly Markdown 404 responses for unknown paths.

const escape = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const cache = "public, max-age=0, must-revalidate, s-maxage=86400, stale-while-revalidate=604800";

const minimalShell = `<!doctype html>
<html lang="en" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <link rel="canonical" href="${SITE_ORIGIN}/" />
    <meta name="description" content="" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Founder Prism" />
    <meta property="og:url" content="${SITE_ORIGIN}/" />
    <meta property="og:title" content="" />
    <meta property="og:description" content="" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="" />
    <meta name="twitter:description" content="" />
    <title>Founder Prism</title>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;

function bundledShell() {
  try {
    return readFileSync(new URL("../server/data/clip-shell.html", import.meta.url), "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return undefined;
  }
}

let shell;
function appShell(origin) {
  shell ??=
    (process.env.VERCEL && bundledShell()) ||
    fetch(origin + "/home-page/index.html")
      .then((response) => (response.ok ? response.text() : Promise.reject(response.status)))
      .then((html) =>
        html
          .replace(/<!--route-discovery-->[\s\S]*?<!--\/route-discovery-->/, "")
          .replace(/<script id="site-identity"[^>]*>[\s\S]*?<\/script>/, ""),
      )
      .then((html) => (html.includes('<div id="root"></div>') ? html : Promise.reject("no root")))
      .catch(() => {
        shell = undefined;
        return minimalShell;
      });
  return shell;
}

function mdResponse(body, status = 200, extraHeaders = {}) {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/markdown; charset=utf-8",
      "cache-control": status === 200 ? cache : "no-store",
      vary: "Accept",
      "access-control-allow-origin": "*",
      ...extraHeaders,
    },
  });
}

function htmlResponse(body, status = 200, extraHeaders = {}) {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": status === 200 ? cache : "no-store",
      vary: "Accept",
      ...extraHeaders,
    },
  });
}

function notFoundMarkdown(pathname) {
  return [
    "# 404 — Page Not Found",
    "",
    `The path \`${pathname}\` does not exist on Founder Prism.`,
    "",
    "## Where to go instead",
    "",
    `- [Founder Prism Home](${SITE_ORIGIN}/) — Browse ${clips.length.toLocaleString("en-US")} founder video clips`,
    `- [llms.txt](${SITE_ORIGIN}/llms.txt) — Agent usage guide, endpoints, and bulk data`,
    `- [Public MCP Server](${SITE_ORIGIN}/mcp) — Streamable HTTP endpoint (\`${SITE_ORIGIN}/mcp\`, no API key)`,
    `- [Founders Directory](${SITE_ORIGIN}/founders) — ${people.length} founders and speakers`,
    `- [Topic Index](${SITE_ORIGIN}/llms-topics.txt) — All 13 startup topics as Markdown`,
    `- [XML Sitemap](${SITE_ORIGIN}/sitemap.xml) — Complete list of canonical URLs`,
    "",
  ].join("\n");
}

function homeMarkdown(path) {
  const topics = topicList();
  const handpicked = browse({ collection: "handpicked", offset: 0, limit: 12 }, SITE_ORIGIN).items;
  return [
    path === "/library" ? "# Clip Library — Founder Prism" : "# Founder Prism — Give Your AI Agent a Founder's Brain",
    "",
    `> Free, searchable video library of ${clips.length.toLocaleString("en-US")} curated clips from ${people.length} founders and builders (snapshot ${snapshot}), with word-for-word timestamped transcripts and a public, zero-auth MCP server for AI agents.`,
    "",
    "## When to use Founder Prism",
    "",
    "- Ground startup, hiring, fundraising, product, pricing, sales, strategy, or leadership advice in verbatim primary-source founder quotes with exact video timestamps.",
    "- Contrast how two or more founders think about a tradeoff (`compare_founders` MCP tool).",
    "- Profile one founder's operating principles, verified companies, and best clips (`get_founder` or `/founders/{slug}`).",
    "- Do **not** use for live stock prices, tax/legal compliance filings, or current breaking news.",
    "",
    "## Connect an AI Agent (MCP)",
    "",
    `- **MCP Endpoint:** \`${SITE_ORIGIN}/mcp\` (Streamable HTTP, read-only, no key or sign-in)`,
    `- **Setup & Live Playground:** ${SITE_ORIGIN}/mcp#connect`,
    `- **Agent Skill:** ${SITE_ORIGIN}/skills/founder-prism/SKILL.md`,
    `- **Full Agent Guide:** ${SITE_ORIGIN}/llms.txt`,
    `- **HTTP Search Fallback:** \`${SITE_ORIGIN}/api/search?q=<question>\` and \`${SITE_ORIGIN}/clips/<id>.md\``,
    "",
    "## 13 Topics",
    "",
    ...topics.map((t) => `- [${t.title}](${SITE_ORIGIN}/topics/${t.id}) (${t.clips} clips) — ${t.about}`),
    "",
    "## Handpicked Clips",
    "",
    ...handpicked.map(
      (c) =>
        `- [${c.lesson ?? c.title}](${c.url}) — ${c.people.join(", ") || "Unattributed"} · [Transcript](${markdownUrl(SITE_ORIGIN, c.id)})`,
    ),
    "",
    "## Links",
    "",
    `- [Clip Library](${SITE_ORIGIN}/library)`,
    `- [Founders Directory](${SITE_ORIGIN}/founders)`,
    `- [About Founder Prism](${SITE_ORIGIN}/about)`,
    `- [Contact](${SITE_ORIGIN}/contact)`,
    `- [Privacy Policy](${SITE_ORIGIN}/privacy)`,
    `- [Source Code (MIT)](https://github.com/enzo-prism/founder-prism)`,
    "",
  ].join("\n");
}

function staticRouteMarkdown(pathname) {
  if (pathname === "/" || pathname === "/library") return homeMarkdown(pathname);
  if (pathname === "/decisions") return ["# Decision briefs", ...decisionCases.map(c => "- [" + c.question + "](" + SITE_ORIGIN + "/decisions/" + c.id + ")")].join("\n");
  if (pathname === "/decisions/pilot") return "# Compare two answers\n\nRun the private comparison in a browser at " + SITE_ORIGIN + pathname;
  if (pathname.startsWith("/decisions/") && decisionById.has(pathname.split("/")[2])) {
    const b = exampleBrief(decisionById.get(pathname.split("/")[2]), SITE_ORIGIN);
    return ["# " + b.question, b.constraint, b.options.join(" or "), b.tradeoff, ...b.evidence.map(p => [
      "## " + p.title, "Clip credit: " + p.credits.join(", "), p.attribution, p.review, "> " + p.transcript, "[Watch passage](" + p.watchAt + ") · [Source post](" + p.source + ")", p.why, p.limit,
    ].join("\n\n")), "Open question: " + b.unresolved, "Suggested experiment: " + b.nextStep].join("\n\n");
  }
  if (pathname === "/founders") {
    const top = [...people].sort((a, b) => b.clips - a.clips);
    return [
      "# Founders Directory — Founder Prism",
      "",
      `${people.length} founders and speakers across ${clips.length.toLocaleString("en-US")} clips.`,
      "",
      ...top.map(
        (p) =>
          `- [${p.name}](${SITE_ORIGIN}/founders/${p.slug})${p.company ? ` (${p.company})` : ""} — ${p.clips} clips`,
      ),
      "",
    ].join("\n");
  }
  if (pathname === "/about") {
    return [
      "# About Founder Prism",
      "",
      "Enzo Sison built Founder Prism out of three years of cutting 30-second founder interview clips while building Prism (https://design-prism.com) as a solo founder. Those 1,364 clips accumulated 22.5M+ views across Instagram and TikTok (@the_design_prism) before becoming a permanent, free, word-for-word searchable video library and public MCP server.",
      "",
      `- Browse the library: ${SITE_ORIGIN}/library`,
      `- Connect your AI agent: ${SITE_ORIGIN}/mcp`,
      `- Contact: ${SITE_ORIGIN}/contact`,
      "",
    ].join("\n");
  }
  if (pathname === "/privacy") {
    return [
      "# Privacy Policy: Founder Prism",
      "",
      "Effective November 30, 2026. Founder Prism is run by Design Prism LLC. The web library and the public MCP server at https://founderprism.app/mcp work without an account, sign in, email address or API key.",
      "",
      "## What we collect",
      "",
      "- **Saved in your browser only:** Keep watching progress, bookmarked transcript moments, preferred MCP client and analytics choice live in your browser's `localStorage`. None of this is sent to us.",
      "- **Website analytics:** Google Analytics 4 measures page views and clip activity. Where analytics are fully on, Hotjar records how visitors move through pages. They receive device and browser details, approximate location from IP address, pages viewed and clicks. Search boxes are masked in recordings.",
      "- **MCP server and search requests:** we receive what is needed to answer, such as the question and the assistant app's name. We keep aggregated counts (tool, client family, match quality, response time). These metrics exclude question text. Search terms may appear in requested URLs.",
      "- **What the MCP server never sees:** only the arguments an assistant sends in a tool call. It cannot read conversations, chat history, memory or files.",
      "- **Hosting data:** Vercel processes standard request data such as IP address, user agent and requested address to deliver pages and prevent abuse.",
      "- **Email:** if you write to us, we keep your message and address to reply.",
      "",
      "## How we use it",
      "",
      "To run and secure Founder Prism, fix errors, learn which clips and guides are useful, and fill gaps in the archive. Not for advertising or profiling individuals.",
      "",
      "## Who we share it with",
      "",
      "We don't sell or rent personal information. Service providers only: Vercel (hosting, logs, metrics, video storage), Google Analytics 4 (measurement) and Hotjar (session recording). Links to original TikTok or Instagram posts are governed by those platforms' policies. We may disclose information if the law requires it.",
      "",
      "## How long we keep it",
      "",
      "- Browser storage: until you clear site data. The opt out cookie lasts one year.",
      "- Server logs, metrics and low match queries: no longer than 30 days.",
      "- Google Analytics: no longer than 14 months. Hotjar recordings: no longer than 365 days.",
      "- Emails: as long as needed to handle your request.",
      "",
      "## Your choices",
      "",
      "Visitors in the EEA, UK, Switzerland or an unknown region get cookieless Google Analytics and no Hotjar until they opt in. Global Privacy Control turns analytics off automatically. Use Privacy choices in the site footer anytime. Email us to ask what we hold or to have it deleted.",
      "",
      "## More",
      "",
      `- Founder Club (iPhone app): ${SITE_ORIGIN}/club-privacy/`,
      "- Founder Prism isn't directed at children under 13.",
      "- Changes are posted on this page with a new effective date.",
      "- **Contact:** enzo@design-prism.com, Design Prism LLC, Silicon Valley, California",
      "",
    ].join("\n");
  }
  if (pathname === "/contact") {
    return [
      "# Contact — Founder Prism",
      "",
      "Founder Prism is built and maintained by Enzo Sison at Prism (Design Prism LLC, Silicon Valley, CA).",
      "",
      "- **Email:** enzo@design-prism.com",
      "- **Company:** https://design-prism.com",
      "- **Bug reports, attribution fixes & MCP feedback:** https://github.com/enzo-prism/founder-prism/issues",
      "- **Original clips:** https://www.instagram.com/the_design_prism/ · https://www.tiktok.com/@the_design_prism",
      "",
      "For speaker attribution updates or rights-holder takedown requests, email enzo@design-prism.com with the clip ID or URL.",
      "",
    ].join("\n");
  }
  if (pathname === "/agents" || pathname.startsWith("/agents/")) {
    return [
      "# Founder Prism for AI Agents",
      "",
      `- **Public MCP endpoint:** \`${SITE_ORIGIN}/mcp\` (Streamable HTTP, read-only, no API key)`,
      `- **Interactive playground & 1-click installers:** ${SITE_ORIGIN}/mcp#connect`,
      `- **Agent skill:** ${SITE_ORIGIN}/skills/founder-prism/SKILL.md`,
      `- **llms.txt:** ${SITE_ORIGIN}/llms.txt`,
      `- **Server card:** ${SITE_ORIGIN}/.well-known/mcp/server-card.json`,
      "",
    ].join("\n");
  }
  return null;
}

function founderMarkdown(profile) {
  const lines = [
    `# ${profile.name}${profile.company ? ` — ${profile.company}` : ""}`,
    "",
    `${profile.clips} clips in Founder Prism (${profile.soloClips} solo, ${profile.sharedClips} shared).`,
  ];
  if (profile.companies.length)
    lines.push(
      `Companies: ${profile.companies.map((c) => `[${c.company}](${c.source})`).join(", ")}`,
    );
  if (profile.netWorth)
    lines.push(
      `Est. net worth: $${profile.netWorth.usd.toLocaleString("en-US")} (as of ${profile.netWorth.asOf}, [source](${profile.netWorth.source}))`,
    );
  if (profile.topics.length)
    lines.push(
      `Top topics: ${profile.topics.slice(0, 6).map((t) => `[${t.title}](${SITE_ORIGIN}/topics/${t.id}) (${t.clips})`).join(", ")}`,
    );
  if (profile.featuredQuote) {
    lines.push(
      "",
      "## Featured Quote",
      "",
      `> "${profile.featuredQuote.text}"`,
      `Watch at ${profile.featuredQuote.at}: ${profile.featuredQuote.watchAt}`,
    );
  }
  const own = clips.filter((c) => c.people.includes(profile.name));
  lines.push("", `## All ${own.length} Clips`, "");
  for (const c of own) {
    const title = lessonOf(c) ?? c.title;
    lines.push(
      `- [${title}](${clipUrl(SITE_ORIGIN, c.id)}) (${clock(c.seconds)}) · [Transcript](${markdownUrl(SITE_ORIGIN, c.id)})`,
    );
  }
  lines.push("", `Canonical page: ${SITE_ORIGIN}/founders/${profile.slug}`, "");
  return lines.join("\n");
}

async function founderHtml(origin, profile) {
  const html = await appShell(origin);
  const canonical = SITE_ORIGIN + "/founders/" + profile.slug;
  const companyText = profile.company ? ` (${profile.company})` : "";
  const title = `${profile.name}${companyText} — ${profile.clips} Founder Clips | Founder Prism`;
  const description = `Watch ${profile.clips} curated video clips and verbatim transcripts from ${profile.name}${companyText} on Founder Prism. Free web library and public MCP server.`;
  const personLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: profile.name,
    url: canonical,
    ...(profile.portrait?.image && { image: profile.portrait.image }),
    ...(profile.company && {
      worksFor: { "@type": "Organization", name: profile.company },
    }),
    sameAs: profile.companies.map((c) => c.source).filter(Boolean),
  };
  let out = applyMetaToHtml(html, {
    title,
    description,
    ogTitle: `${profile.name}${companyText} — Founder Prism`,
    ogDescription: description,
    canonical,
  });
  if (profile.portrait?.image) {
    out = out
      .replace(/<meta\s+property="og:image(:[a-z]+)?"\s+content="[^"]*"\s*\/>\s*/g, "")
      .replace(/<meta\s+name="twitter:image(:[a-z]+)?"\s+content="[^"]*"\s*\/>\s*/g, "")
      .replace(
        "</head>",
        () =>
          `    <meta property="og:image" content="${escape(profile.portrait.image)}" />\n    <meta name="twitter:image" content="${escape(profile.portrait.image)}" />\n  </head>`,
      );
  }
  const own = clips.filter((c) => c.people.includes(profile.name));
  const body = `<main><h1>${escape(profile.name)}</h1><p>${escape(description)}</p>${
    profile.featuredQuote
      ? `<blockquote>“${escape(profile.featuredQuote.text)}” — <a href="${escape(profile.featuredQuote.watchAt)}">Watch at ${escape(profile.featuredQuote.at)}</a></blockquote>`
      : ""
  }<ul>${own
    .map(
      (c) =>
        `<li><a href="/?clip=${escape(c.id)}">${escape(lessonOf(c) ?? c.title)}</a> · <a href="/clips/${escape(c.id)}.md">Transcript</a></li>`,
    )
    .join("")}</ul></main>`;
  return out
    .replace(
      "</head>",
      () =>
        `    <script type="application/ld+json">${JSON.stringify(personLd).replaceAll("<", "\\u003c")}</script>\n  </head>`,
    )
    .replace('<div id="root"></div>', () => `<div id="root">${body}</div>`);
}

function topicMarkdown(info) {
  const list = browse({ collection: "top_rated", topic: info.id, offset: 0, limit: 200 }, SITE_ORIGIN).items;
  return [
    `# ${info.title}`,
    "",
    `${info.about}. ${info.clips} clips in Founder Prism.`,
    "",
    `Canonical page: ${SITE_ORIGIN}/topics/${info.id}`,
    `Primary-only flat index: ${SITE_ORIGIN}/topics-${info.id}.md`,
    "",
    "## Clips (ranked by usefulness & reach)",
    "",
    ...list.map(
      (c) =>
        `- [${c.lesson ?? c.title}](${c.url}) — ${c.people.join(", ") || "Unattributed"} (${clock(c.seconds)}) · [Transcript](${markdownUrl(SITE_ORIGIN, c.id)})`,
    ),
    "",
  ].join("\n");
}

async function topicHtml(origin, info) {
  const html = await appShell(origin);
  const canonical = SITE_ORIGIN + "/topics/" + info.id;
  const title = `${info.title} — ${info.clips} Founder Clips | Founder Prism`;
  const description = `${info.about}. Watch ${info.clips} curated founder video clips with timestamped transcripts on Founder Prism.`;
  const collectionLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: info.title,
    description,
    url: canonical,
    isPartOf: { "@id": SITE_ORIGIN + "/#website" },
  };
  const list = browse({ collection: "top_rated", topic: info.id, offset: 0, limit: 200 }, SITE_ORIGIN).items;
  const body = `<main><h1>${escape(info.title)}</h1><p>${escape(description)}</p><ul>${list
    .map(
      (c) =>
        `<li><a href="/?clip=${escape(c.id)}">${escape(c.lesson ?? c.title)}</a>${c.people.length ? " — " + escape(c.people.join(", ")) : ""}</li>`,
    )
    .join("")}</ul></main>`;
  return applyMetaToHtml(html, {
    title,
    description,
    ogTitle: `${info.title} — Founder Prism`,
    ogDescription: description,
    canonical,
  })
    .replace(
      "</head>",
      () =>
        `    <script type="application/ld+json">${JSON.stringify(collectionLd).replaceAll("<", "\\u003c")}</script>\n  </head>`,
    )
    .replace('<div id="root"></div>', () => `<div id="root">${body}</div>`);
}

export default {
  async fetch(request) {
    if (!["GET", "HEAD"].includes(request.method))
      return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
    const url = new URL(request.url);
    const params = url.searchParams;
    const accept = request.headers.get("accept") ?? "";
    const wantsMarkdown = params.get("md") === "1" || accept.includes("text/markdown");
    const kind = params.get("kind");
    const head = request.method === "HEAD";

    if (kind === "founder") {
      const slug = (params.get("slug") ?? "").trim().toLowerCase();
      const person = personBySlug.get(slug);
      if (!person) {
        return wantsMarkdown
          ? mdResponse(head ? null : notFoundMarkdown("/founders/" + slug), 404)
          : htmlResponse(
              head
                ? null
                : '<!doctype html><html lang="en"><meta charset="utf-8"><title>Founder not found — Founder Prism</title><main><h1>Founder not found</h1><a href="/founders">Browse all founders</a></main></html>',
              404,
            );
      }
      const profile = founderProfile({ name: person.name, limit: 25 }, SITE_ORIGIN);
      return wantsMarkdown
        ? mdResponse(head ? null : founderMarkdown(profile), 200, {
            link: `<${SITE_ORIGIN}/founders/${person.slug}>; rel="canonical"`,
          })
        : htmlResponse(head ? null : await founderHtml(url.origin, profile), 200);
    }

    if (kind === "topic") {
      const id = (params.get("topic") ?? "").trim().toLowerCase();
      const info = topicList().find((t) => t.id === id);
      if (!info) {
        return wantsMarkdown
          ? mdResponse(head ? null : notFoundMarkdown("/topics/" + id), 404)
          : htmlResponse(
              head
                ? null
                : '<!doctype html><html lang="en"><meta charset="utf-8"><title>Topic not found — Founder Prism</title><main><h1>Topic not found</h1><a href="/library">Browse Founder Prism</a></main></html>',
              404,
            );
      }
      return wantsMarkdown
        ? mdResponse(head ? null : topicMarkdown(info), 200, {
            link: `<${SITE_ORIGIN}/topics/${info.id}>; rel="canonical"`,
          })
        : htmlResponse(head ? null : await topicHtml(url.origin, info), 200);
    }

    const rawPath = (params.get("path") ?? "/").replace(/\/$/, "") || "/";
    const normalized = rawPath.startsWith("/") ? rawPath : "/" + rawPath;
    if (normalized in ROUTE_META) {
      const md = staticRouteMarkdown(normalized);
      if (md) return mdResponse(head ? null : md, 200);
    }
    return mdResponse(head ? null : notFoundMarkdown(normalized), 404);
  },
};
