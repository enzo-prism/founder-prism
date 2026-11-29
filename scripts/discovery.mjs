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
const nav = [link("/", "Founder Prism"), link("/founders", "Founders and clips"),
  link("/about", "About the archive"), link("/agents", "Agent guides"), link("/llms.txt", "Resources for AI agents")].join(" · ");

function directory() {
  const groups = new Map(people.map(person => [person.name, []]));
  const uncredited = [];
  for (const clip of clips) {
    for (const name of new Set(clip.people)) groups.get(name).push(clip);
    if (!clip.people.length) uncredited.push(clip);
  }
  if (uncredited.length) groups.set("Unattributed clips", uncredited);
  return Array.from(groups, ([name, entries]) =>
    `<details><summary>${escape(name)} (${entries.length})</summary>${list(entries.map(watchLink))}</details>`).join("\n");
}

// Render ordinary document content so HTML extractors can follow the links.
// React replaces this subtree on mount; both clients receive the same response.
export function discoveryHtml(html, meta) {
  let content = "";
  if (meta.path === "/") {
    content = "<h2>Handpicked clips</h2>" + list(picks.map(p => link("/?clip=" + p.clipId, p.founder + " — " + p.title)));
  } else if (meta.path === "/founders") {
    content = directory();
  } else if (meta.path === "/about") {
    content = "<p>Enzo Sison collected interviews during his first three years building Prism. The archive grew out of the moments he saved to help make decisions while running the company.</p>" +
      link("/?clip=ig-18032781932877829&t=4.14", "Watch Brian Chesky on finding a third option");
  } else {
    content = "<p>The public, read-only MCP endpoint is https://founderprism.app/mcp. Search a question, read the transcript and cite the linked second.</p>" +
      list([link("/skills/founder-prism/SKILL.md", "Founder Prism agent skill"), ...Object.values(ROUTE_META).filter(r => r.path.startsWith("/agents/")).map(r => link(r.path, r.title.split(" — ")[0]))]);
  }

  const body = `<!--route-discovery--><main><h1>${escape(meta.title.split(" — Founder Prism")[0])}</h1><p>${escape(meta.description)}</p><nav>${nav}</nav>${content}</main><!--/route-discovery-->`;
  let out = html.replace('<div id="root"></div>', () => '<div id="root">' + body + '</div>');
  if (meta.path === "/") {
    const website = { "@context": "https://schema.org", "@type": "WebSite", name: "Founder Prism", url: SITE_ORIGIN + "/" };
    out = out.replace("</head>", () => `<script id="site-identity" type="application/ld+json">${JSON.stringify(website)}</script></head>`);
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
  const videoEntries = clips.map(clip => {
    const v = videoDetails(clip, lessonOf(clip) || clip.title);
    const tags = v.thumbnailUrl ? [
      ["thumbnail_loc", v.thumbnailUrl], ["title", v.name], ["description", v.description], ["content_loc", v.contentUrl],
      ...(clip.seconds >= 1 && clip.seconds <= 28800 ? [["duration", Math.round(clip.seconds)]] : []),
    ].map(([name, value]) => `<video:${name}>${escape(value)}</video:${name}>`).join("") : "";
    return `<url><loc>${escape(v.url)}</loc>${tags ? "<video:video>" + tags + "</video:video>" : ""}</url>`;
  });
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">\n' +
    [...routeEntries, ...videoEntries].join("\n") + "\n</urlset>\n";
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
