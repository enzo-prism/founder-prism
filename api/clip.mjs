import { libraryClip, playbackUrls } from "../server/playback.mjs";
import { readFileSync } from "node:fs";
import { byId, lessonOf } from "../server/library.mjs";
import { applyMetaToHtml, SITE_ORIGIN } from "../shared/seo.mjs";
import { clipMarkdown, clipUrl, clock, markdownUrl, momentOf, speakerLines } from "../shared/clipMarkdown.mjs";

// Clip links an AI agent can read. /?clip=<id> returns the site's page with
// the clip's title, preview image and transcript already in the HTML, so a
// fetcher that runs no JavaScript still gets the words; the app replaces it
// when it starts. /clips/<id>.md returns the same clip as Markdown.

const companies = JSON.parse(
  readFileSync(new URL("../public/data/founder-companies.json", import.meta.url), "utf8"),
);
const companyOf = (name) => companies[name]?.company;

const escape = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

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

// The app's own page, fetched once per instance from this deployment.
let shell;
function appShell(origin) {
  shell ??= fetch(origin + "/home-page/index.html")
    .then((response) => (response.ok ? response.text() : Promise.reject(response.status)))
    .then((html) => (html.includes('<div id="root"></div>') ? html : Promise.reject("no root")))
    .catch(() => {
      shell = undefined;
      return minimalShell;
    });
  return shell;
}

const isoDuration = (seconds) => "PT" + Math.floor(seconds / 60) + "M" + Math.round(seconds % 60) + "S";
const brief = (text, size) => (text.length > size ? text.slice(0, size - 1).replace(/\s+\S*$/, "") + "…" : text);

function article(clip, title, base, at) {
  const lines = speakerLines(clip.segments, (name) => clip.people.includes(name) || !!companyOf(name));
  const moment = momentOf(lines, at);
  const who = clip.people
    .map((name) => (companyOf(name) ? name + " (" + companyOf(name) + ")" : name))
    .join(", ");
  const facts = [
    who && "Founders: " + escape(who),
    "Date: " + escape(clip.date) + (clip.seconds > 0 ? " · Length: " + clock(clip.seconds) : ""),
    `Watch: <a href="${escape(clipUrl(base, clip.id))}">${escape(clipUrl(base, clip.id))}</a>`,
    moment && `Linked moment: <a href="${escape(clipUrl(base, clip.id, at))}">${clock(at)}</a>`,
    `Markdown for AI: <a href="${escape(markdownUrl(base, clip.id, at))}">${escape(markdownUrl(base, clip.id, at))}</a>`,
    ...clip.sources.filter((s) => s.url).map((s) => `Original (${escape(s.platform)}): <a href="${escape(s.url)}">${escape(s.url)}</a>`),
    clip.credit && "Credit: " + escape(clip.credit),
  ].filter(Boolean);
  const cue = (line, label) =>
    `<p><a href="${escape(clipUrl(base, clip.id, line.t))}">${clock(line.t)}</a> ${
      label ? "<b>" + escape(label) + ":</b> " : ""
    }${escape(line.text)}</p>`;
  return `<article class="prerendered-clip">
<h1>${escape(title)}</h1>
<ul>${facts.map((fact) => "<li>" + fact + "</li>").join("")}</ul>
${moment ? `<h2>At ${clock(at)}</h2><blockquote>${moment.map((line) => cue(line, line.speaker)).join("")}</blockquote>` : ""}
<h2>Transcript</h2>
${lines.length ? lines.map((line) => cue(line, line.label)).join("\n") : "<p>This clip has no spoken words.</p>"}
<p>From <a href="${base}/">Founder Prism</a>, a free archive of founder video clips. AI agents can search every clip through the MCP server at <a href="${base}/mcp">${base}/mcp</a>.</p>
</article>`;
}

function page(html, clip, title, base, at) {
  const people = clip.people.join(", ");
  const spoken = clip.segments.map((cue) => cue.text).join(" ");
  // Not a quote: transcript lines may belong to an interviewer.
  const description = brief(
    title +
      ". A " +
      (clip.seconds > 0 ? clock(clip.seconds) + " " : "") +
      "clip" +
      (people ? " credited to " + people : "") +
      ", with a full timestamped transcript.",
    200,
  );
  const canonical = clipUrl(base, clip.id);
  const pageTitle = brief(title, 70) + (people ? " — " + brief(people, 40) : "") + " | Founder Prism";
  const image = clip.poster ? base + "/stills/" + clip.id + ".webp" : null;
  const video = {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: title,
    description,
    uploadDate: clip.date,
    ...(clip.seconds > 0 && { duration: isoDuration(clip.seconds) }),
    ...(image && { thumbnailUrl: image }),
    contentUrl:
      playbackUrls(clip.sources[0], base).video,
    url: canonical,
    ...(spoken && { transcript: spoken }),
  };
  let out = applyMetaToHtml(html, {
    title: pageTitle,
    description,
    ogTitle: title + (people ? " — " + people : ""),
    ogDescription: description,
    canonical,
  });
  if (image)
    out = out
      .replace(/<meta\s+property="og:image(:[a-z]+)?"\s+content="[^"]*"\s*\/>\s*/g, "")
      .replace(/<meta\s+name="twitter:image(:[a-z]+)?"\s+content="[^"]*"\s*\/>\s*/g, "")
      .replace(
        "</head>",
        `    <meta property="og:image" content="${escape(image)}" />\n    <meta property="og:image:alt" content="${escape(title)}" />\n    <meta name="twitter:image" content="${escape(image)}" />\n  </head>`,
      );
  out = out
    .replace('<meta property="og:type" content="website" />', '<meta property="og:type" content="video.other" />')
    .replace(
      "</head>",
      `    <link rel="alternate" type="text/markdown" href="${escape(markdownUrl(base, clip.id))}" title="Transcript as Markdown" />\n` +
        `    <script type="application/ld+json">${JSON.stringify(video).replaceAll("<", "\\u003c")}</script>\n` +
        `    <script id="initial-clip" type="application/json">${JSON.stringify(libraryClip(clip)).replaceAll("<", "\\u003c")}</script>\n` +
        // Readable without scripts; visually hidden until the app replaces it.
        `    <style>.prerendered-clip{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}</style>\n  </head>`,
    )
    .replace('<div id="root"></div>', `<div id="root">${article(clip, title, base, at)}</div>`);
  return out;
}

// Browsers always revalidate the page (its script names change each deploy);
// the CDN keeps it until the next deployment.
const cache = "public, max-age=0, must-revalidate, s-maxage=86400, stale-while-revalidate=604800";

export default {
  async fetch(request) {
    if (!["GET", "HEAD"].includes(request.method))
      return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
    const url = new URL(request.url);
    const base = url.origin;
    const params = url.searchParams;
    const file = params.get("file");
    const markdown = file?.endsWith(".md") || params.get("format") === "md";
    const id = file ? file.replace(/\.md$/, "") : params.get("clip") ?? params.get("id") ?? "";
    const clip = byId.get(id);
    const at = Math.max(0, Number(params.get("t")) || 0);
    if (file && !markdown && clip)
      return Response.redirect(clipUrl(base, clip.id, at), 308);
    if (markdown) {
      if (!clip) return new Response("Unknown clip.\n", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
      const body = clipMarkdown({ clip, title: lessonOf(clip) ?? clip.title, cues: clip.segments, base, at, companyOf });
      return new Response(request.method === "HEAD" ? null : body, {
        headers: {
          "content-type": "text/markdown; charset=utf-8",
          "cache-control": cache,
          "access-control-allow-origin": "*",
          link: `<${clipUrl(base, clip.id)}>; rel="canonical"`,
          "x-robots-tag": "noindex",
        },
      });
    }
    const html = await appShell(base);
    const body = clip ? page(html, clip, lessonOf(clip) ?? clip.title, base, at) : html;
    return new Response(request.method === "HEAD" ? null : body, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": cache,
        ...(clip && { link: `<${markdownUrl(base, clip.id)}>; rel="alternate"; type="text/markdown"` }),
      },
    });
  },
};
