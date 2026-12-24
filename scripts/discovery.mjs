import { decisionCases, decisionById } from "../server/reviewed-decisions.mjs";
import { exampleBrief } from "../server/decision-brief.mjs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { clips, lessonOf, people } from "../server/library.mjs";
import { videoDetails } from "../server/videoDiscovery.mjs";
import { ROUTE_META, SITE_ORIGIN } from "../shared/seo.mjs";
import picks from "../public/data/everyone.json" with { type: "json" };
import topicData from "../public/data/topics.json" with { type: "json" };

const escape = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const link = (href, label) => `<a href="${escape(href)}">${escape(label)}</a>`;
const watchLink = clip => link("/?clip=" + clip.id, lessonOf(clip) || clip.title);
const list = items => "<ul>" + items.map(item => "<li>" + item + "</li>").join("") + "</ul>";
const nav = [
  link("/", "Founder Prism"),
  link("/library", "Clip library"),
  link("/decisions", "Decision briefs"),
  link("/founders", "Founders and clips"),
  link("/mcp", "MCP Server & API"),
  link("/agents", "Agent guides"),
  link("/about", "About"),
  link("/contact", "Contact"),
  link("/privacy", "Privacy"),
  link("/llms.txt", "llms.txt"),
].join(" · ");

function directory() {
  const groups = new Map(people.map(person => [person.name, { person, clips: [] }]));
  const uncredited = [];
  for (const clip of clips) {
    for (const name of new Set(clip.people)) groups.get(name).clips.push(clip);
    if (!clip.people.length) uncredited.push(clip);
  }
  const rows = Array.from(groups, ([name, { person, clips: entries }]) =>
    `<details><summary>${link("/founders/" + person.slug, name)} (${entries.length})</summary>${list(entries.map(watchLink))}</details>`);
  if (uncredited.length)
    rows.push(`<details><summary>Unattributed clips (${uncredited.length})</summary>${list(uncredited.map(watchLink))}</details>`);
  return rows.join("\n");
}

function siteGraph() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": SITE_ORIGIN + "/#organization",
        name: "Prism",
        alternateName: "Design Prism",
        url: "https://design-prism.com",
        email: "enzo@design-prism.com",
        logo: SITE_ORIGIN + "/prism-favicon.png",
        contactPoint: {
          "@type": "ContactPoint",
          contactType: "customer support",
          email: "enzo@design-prism.com",
          url: SITE_ORIGIN + "/contact",
        },
        address: {
          "@type": "PostalAddress",
          addressLocality: "Silicon Valley",
          addressRegion: "CA",
          addressCountry: "US",
        },
        sameAs: [
          "https://design-prism.com",
          "https://github.com/enzo-prism/founder-prism",
          "https://www.instagram.com/the_design_prism/",
          "https://www.tiktok.com/@the_design_prism",
        ],
      },
      {
        "@type": "WebSite",
        "@id": SITE_ORIGIN + "/#website",
        name: "Founder Prism",
        url: SITE_ORIGIN + "/",
        description:
          "Free searchable video library of firsthand founder advice with verbatim timestamped transcripts and a public MCP server for AI agents.",
        publisher: { "@id": SITE_ORIGIN + "/#organization" },
        potentialAction: {
          "@type": "SearchAction",
          target: SITE_ORIGIN + "/library?q={search_term_string}",
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "SoftwareApplication",
        "@id": SITE_ORIGIN + "/#app",
        name: "Founder Prism",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web, iOS, Model Context Protocol (MCP)",
        url: SITE_ORIGIN + "/",
        description:
          "Searchable video vault of 1,364 curated clips from 188+ founders with word-for-word transcripts, instant playback, and a free zero-auth Streamable HTTP MCP server for AI agents.",
        keywords:
          "Founder Prism, founder video library, startup advice transcripts, founder quotes, MCP server for AI agents, entrepreneurship clips",
        knowsAbout: [
          "Startup advice",
          "Founder interviews",
          "Entrepreneurship",
          "Model Context Protocol (MCP)",
          "Hiring",
          "Fundraising",
          "Product strategy",
          "Leadership",
        ],
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "USD",
        },
        author: {
          "@type": "Person",
          name: "Enzo Sison",
          url: SITE_ORIGIN + "/about",
        },
        publisher: { "@id": SITE_ORIGIN + "/#organization" },
        sameAs: [
          SITE_ORIGIN + "/mcp",
          "https://github.com/enzo-prism/founder-prism",
        ],
      },
    ],
  };
}

// Render ordinary document content so HTML extractors can follow the links.
// React replaces this subtree on mount; both clients receive the same response.
export function discoveryHtml(html, meta) {
  let content = "";
  if (meta.path === "/" || meta.path === "/library") {
    const topicLinks = topicData.topics.map(t => link("/topics/" + t.id, t.title));
    content =
      (meta.path === "/" ? "<p>" + link("/mcp#connect", "Connect your agent") + " · " + link("/library", "Browse the clip library") + "</p>" : "") +
      "<h2>Topics</h2>" +
      list(topicLinks) +
      "<h2>Handpicked clips</h2>" +
      list(picks.map(p => link("/?clip=" + p.clipId, p.founder + " — " + p.title))) +
      "<p>Built by " + link("https://design-prism.com", "Prism") + " · Open source on " + link("https://github.com/enzo-prism/founder-prism", "GitHub") + " · Public MCP endpoint at " + link("/mcp", "founderprism.app/mcp") + ".</p>";
  } else if (meta.path === "/decisions") {
    content = list(decisionCases.map(c => link("/decisions/" + c.id, c.question)));
  } else if (meta.path === "/decisions/pilot") {
    content = "<p>Compare your usual assistant’s answer with an answer based on founder evidence. The form keeps your decision and ratings on this device.</p>";
  } else if (meta.path.startsWith("/decisions/")) {
    const brief = exampleBrief(decisionById.get(meta.path.split("/")[2]), SITE_ORIGIN);
    content = '<script type="application/json" id="initial-decision">' + JSON.stringify(brief).replaceAll("<", "\\u003c") + "</script><p>" + escape(brief.tradeoff) + "</p>" + brief.evidence.map(p =>
      "<article><h2>" + escape(p.title) + "</h2><p>Clip credit · " + escape(p.credits.join(" & ")) + "</p><p>" + escape(p.attribution) + " · " + escape(p.review) + "</p><blockquote>" +
      escape(p.transcript) + "</blockquote><p>" + escape(p.why) + "</p><p>" + escape(p.limit) +
      "</p>" + link(p.watchAt, "Watch passage") + " · " + link(p.source, "Source post") + "</article>").join("") +
      "<h2>What remains open</h2><p>" + escape(brief.unresolved) + "</p><h2>Suggested experiment</h2><p>" + escape(brief.nextStep) + "</p>";
  } else if (meta.path === "/founders") {
    content = directory();
  } else if (meta.path === "/about") {
    content =
      "<p>Enzo Sison founded Prism and spent his first three years cutting clips from founder interviews whenever thirty seconds helped him make a hard decision while running a one-person company. Those clips reached 1,364 entries and 22.5 million+ views across Instagram and TikTok before becoming Founder Prism — a permanent, free, transcript-searchable library for both founders and their AI agents.</p>" +
      "<p>Every clip is indexed word for word across 13 stages of building a company, with verbatim transcripts, verified company credits, and a free public MCP server so AI assistants cite exact timestamps instead of hallucinating founder quotes. " +
      link("/?clip=ig-18032781932877829&t=4.14", "Watch Brian Chesky on finding a third option") + ".</p>";
  } else if (meta.path === "/privacy") {
    content =
      "<p>Effective November 30, 2026. Founder Prism is run by Design Prism LLC. The web library and the public MCP server at https://founderprism.app/mcp work without an account, sign in, email address, or API key.</p>" +
      "<h2>What we collect</h2><p>Keep watching progress, bookmarked moments, preferred MCP client, and analytics choice stay in your browser's localStorage and are never sent to us. Google Analytics 4 measures page views and clip activity, and where analytics are fully on, Hotjar records how visitors move through pages; they receive device and browser details, approximate location from IP address, pages viewed, and clicks. MCP and search requests include only what is needed to answer, such as the question and the assistant app's name; we keep aggregated counts without question text. Search terms may appear in requested URLs. The MCP server cannot read conversations, chat history, memory, or files. Vercel, our host, processes standard request data such as IP address to deliver pages and prevent abuse.</p>" +
      "<h2>Sharing and retention</h2><p>We don't sell personal information. Service providers only: Vercel, Google Analytics, and Hotjar. Server logs and metrics are kept no longer than 30 days, Google Analytics no longer than 14 months, and Hotjar recordings no longer than 365 days.</p>" +
      "<h2>Your choices</h2><p>The EEA, UK, Switzerland, and unknown regions get cookieless analytics and no Hotjar until opt in. Global Privacy Control turns analytics off automatically, and Privacy choices in the footer works anytime. See the " + link("/club-privacy/", "Founder Club privacy page") + " for the iPhone app. Questions or deletion requests: enzo@design-prism.com.</p>";
  } else if (meta.path === "/contact") {
    content =
      "<p>Founder Prism is built and maintained by Enzo Sison at Prism (Design Prism LLC, Silicon Valley, California). We welcome speaker attribution corrections, broken-link reports, new founder interview suggestions, MCP integration feedback, and press inquiries.</p>" +
      "<ul>" +
      "<li>Email: <a href=\"mailto:enzo@design-prism.com\">enzo@design-prism.com</a></li>" +
      "<li>Company: " + link("https://design-prism.com", "design-prism.com") + "</li>" +
      "<li>Source code &amp; issues: " + link("https://github.com/enzo-prism/founder-prism/issues", "github.com/enzo-prism/founder-prism/issues") + "</li>" +
      "<li>Original social archives: " + link("https://www.instagram.com/the_design_prism/", "@the_design_prism on Instagram") + " and " + link("https://www.tiktok.com/@the_design_prism", "TikTok") + "</li>" +
      "</ul>" +
      "<p>Rights holders or featured speakers requesting a credit update or removal can email enzo@design-prism.com with the clip URL or ID for prompt handling.</p>";
  } else {
    content =
      "<p>The public, read-only Founder Prism MCP server and API endpoint is https://founderprism.app/mcp (Streamable HTTP, no API key or sign-in). Call find_advice or compare_founders with any plain-language startup question to retrieve verbatim founder quotes with timestamped watchAt video links, or fetch /api/search?q=… and /clips/{id}.md directly over HTTP.</p>" +
      list([
        link("/skills/founder-prism/SKILL.md", "Founder Prism agent skill"),
        link("/.well-known/mcp/server-card.json", "MCP Server Card"),
        link("/llms.txt", "llms.txt agent guide"),
        ...Object.values(ROUTE_META).filter(r => r.path.startsWith("/agents/")).map(r => link(r.path, r.title.split(" — ")[0])),
      ]);
  }

  const body = `<!--route-discovery--><main><h1>${escape(meta.title.split(" — Founder Prism")[0])}</h1><p>${escape(meta.description)}</p><nav>${nav}</nav>${content}</main><!--/route-discovery-->`;
  let out = html.replace('<div id="root"></div>', () => '<div id="root">' + body + '</div>');
  if (meta.path === "/") {
    out = out.replace("</head>", () => `<script id="site-identity" type="application/ld+json">${JSON.stringify(siteGraph())}</script></head>`);
  }
  return out;
}

export async function writeDiscoveryFiles(outDir) {
  const key = process.env.INDEXNOW_KEY;
  if (key) {
    if (!/^[a-zA-Z0-9-]{8,128}$/.test(key)) throw new Error("Invalid IndexNow verification key");
    await writeFile(path.join(outDir, key + ".txt"), key);
  }

  const routeEntries = Object.values(ROUTE_META).map(meta => `<url><loc>${escape(meta.canonical)}</loc></url>`);
  const founderEntries = people.map(person => `<url><loc>${escape(SITE_ORIGIN + "/founders/" + person.slug)}</loc></url>`);
  const topicEntries = topicData.topics.map(t => `<url><loc>${escape(SITE_ORIGIN + "/topics/" + t.id)}</loc></url>`);
  const videoEntries = clips.map(clip => {
    const v = videoDetails(clip, lessonOf(clip) || clip.title);
    const tags = v.thumbnailUrl ? [
      ["thumbnail_loc", v.thumbnailUrl], ["title", v.name], ["description", v.description], ["content_loc", v.contentUrl],
      ...(clip.seconds >= 1 && clip.seconds <= 28800 ? [["duration", Math.round(clip.seconds)]] : []),
    ].map(([name, value]) => `<video:${name}>${escape(value)}</video:${name}>`).join("") : "";
    return `<url><loc>${escape(v.url)}</loc>${tags ? "<video:video>" + tags + "</video:video>" : ""}</url>`;
  });
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">\n' +
    [...routeEntries, ...topicEntries, ...founderEntries, ...videoEntries].join("\n") + "\n</urlset>\n";
  await writeFile(path.join(outDir, "sitemap.xml"), xml);
  await writeFile(path.join(outDir, "robots.txt"), `User-agent: *\nAllow: /\nAllow: /api/video?\nDisallow: /api/\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`);

  // A small machine-readable table of contents lets an agent fetch just one topic.
  for (const topic of topicData.topics) {
    const entries = clips.filter(c => topicData.clips[c.id]?.t[0] === topic.id);
    const rows = entries.map(clip => {
      const title = (lessonOf(clip) || clip.title).replace(/[\\[\]\\\\]/g, "\\$&");
      const who = clip.people.length ? " — " + clip.people.join(", ") : "";
      return `- [${title}](${SITE_ORIGIN}/?clip=${clip.id})${who} · [Transcript](${SITE_ORIGIN}/clips/${clip.id}.md)`;
    });
    await writeFile(path.join(outDir, "topics-" + topic.id + ".md"), `# ${topic.title}\n\n${topic.note}. Clips filed primarily under this topic, with credits and timestamped transcripts.\n\n${rows.join("\n")}\n`);
  }
  const topics = topicData.topics.map(t => `- [${t.title}](${SITE_ORIGIN}/topics-${t.id}.md) — ${t.note}`).join("\n");
  await writeFile(path.join(outDir, "llms-topics.txt"), `# Founder Prism topic index\n\n${topics}\n`);
}
