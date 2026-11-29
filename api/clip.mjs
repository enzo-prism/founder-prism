import { libraryClip } from "../server/playback.mjs";
import { videoDetails } from "../server/videoDiscovery.mjs";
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

// The release build packages the unmodified app shell alongside the function.
function bundledShell() {
  try {
    return readFileSync(new URL("../server/data/clip-shell.html", import.meta.url), "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return undefined;
  }
}
// Local dev can also run directly against Vite without a release build.
let shell;
function appShell(origin) {
  shell ??= (process.env.VERCEL && bundledShell()) || fetch(origin + "/home-page/index.html")
    .then((response) => (response.ok ? response.text() : Promise.reject(response.status)))
    .then(html => html.replace(/<!--route-discovery-->[\s\S]*?<!--\/route-discovery-->/, "")
      .replace(/<script id="site-identity"[^>]*>[\s\S]*?<\/script>/, ""))
    .then((html) => (html.includes('<div id="root"></div>') ? html : Promise.reject("no root")))
    .catch(() => {
      shell = undefined;
      return minimalShell;
    });
  return shell;
}

const isoDuration = (seconds) => "PT" + Math.floor(seconds / 60) + "M" + Math.round(seconds % 60) + "S";
const brief = (text, size) => (text.length > size ? text.slice(0, size - 1).replace(/\s+\S*$/, "") + "…" : text);

function article(clip, title, base, at, video) {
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
    ...new Set((clip.creditSources ?? []).filter(url => /^https?:\/\//.test(url)).map(url =>
      `Attribution source: <a href="${escape(url)}">${escape(url)}</a>`)),
    clip.review && "Review: " + escape(clip.review),
  ].filter(Boolean);
  const cue = (line, label) =>
    `<p><a href="${escape(clipUrl(base, clip.id, line.t))}">${clock(line.t)}</a> ${
      label ? "<b>" + escape(label) + ":</b> " : ""
    }${escape(line.text)}</p>`;
  return `<article class="prerendered-clip">
<h1>${escape(title)}</h1>
<video controls playsinline preload="none" style="max-width:100%;max-height:65vh" aria-label="${escape(title)}"${video.thumbnailUrl ? ` poster="${escape(video.thumbnailUrl)}"` : ""} src="${escape(video.contentUrl + (at > 0 ? "#t=" + Math.min(at, clip.seconds) : ""))}">${lines.length ? `<track kind="captions" srclang="en" label="English" src="/transcripts/${escape(clip.id)}.vtt">` : ""}</video>
<ul>${facts.map((fact) => "<li>" + fact + "</li>").join("")}</ul>
${moment ? `<h2>At ${clock(at)}</h2><blockquote>${moment.map((line) => cue(line, line.speaker)).join("")}</blockquote>` : ""}
<h2>Transcript</h2>
${lines.some(line => /^(Speaker [A-Z]|Unknown speaker)$/.test(line.speaker ?? "")) ? "<p>The transcript contains an unidentified voice. A clip credit alone does not identify who spoke each line.</p>" : ""}
${lines.length ? lines.map((line) => cue(line, line.label)).join("\n") : "<p>This clip has no spoken words.</p>"}
<p>From <a href="${base}/">Founder Prism</a>, a free archive of founder video clips. AI agents can search every clip through the MCP server at <a href="${base}/mcp">${base}/mcp</a>.</p>
</article>`;
}

function page(html, clip, title, at) {
  const base = SITE_ORIGIN;
  const people = clip.people.join(", ");
  const spoken = clip.segments.map((cue) => cue.text).join(" ");
  const details = videoDetails(clip, title);
  const { description, url: canonical, thumbnailUrl: image } = details;
  const pageTitle = brief(title, 70) + (people ? " — " + brief(people, 40) : "") + " | Founder Prism";
  const video = {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    ...details,
    "@id": canonical + "#video",
    uploadDate: clip.date,
    ...(clip.seconds > 0 && { duration: isoDuration(clip.seconds) }),
    ...(clip.seconds >= 30 && { potentialAction: {
      "@type": "SeekToAction",
      target: canonical + "&t={seek_to_second_number}",
      "startOffset-input": "required name=seek_to_second_number",
    } }),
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
        () => `    <meta property="og:image" content="${escape(image)}" />\n    <meta property="og:image:alt" content="${escape(title)}" />\n    <meta name="twitter:image" content="${escape(image)}" />\n  </head>`,
      );
  out = out
    .replace('<meta property="og:type" content="website" />', '<meta property="og:type" content="video.other" />')
    .replace(
      "</head>",
      () => `    <meta name="apple-itunes-app" content="app-id=6840542383, app-argument=${escape(canonical + (at > 0 ? "&t=" + at : ""))}" />\n` +
        `    <link rel="alternate" type="text/markdown" href="${escape(markdownUrl(base, clip.id))}" title="Transcript as Markdown" />\n` +
        `    <script type="application/ld+json">${JSON.stringify(video).replaceAll("<", "\\u003c")}</script>\n` +
        `    <script id="initial-clip" type="application/json">${JSON.stringify(libraryClip(clip)).replaceAll("<", "\\u003c")}</script>\n` +
        `  </head>`,
    )
    .replace('<div id="root"></div>', () => `<div id="root">${article(clip, title, base, at, details)}</div>`);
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
    const accept = request.headers.get("accept") ?? "";
    const file = params.get("file");
    const markdown =
      file?.endsWith(".md") ||
      params.get("format") === "md" ||
      (!file && accept.includes("text/markdown"));
    const id = file ? file.replace(/\.md$/, "") : params.get("clip") ?? params.get("id") ?? "";
    const clip = byId.get(id);
    const seconds = Number(params.get("t"));
    const at = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
    if (!file && params.get("format") === "json") {
      const body = clip ? { clip: libraryClip(clip), title: lessonOf(clip) || clip.title } : { error: "Unknown clip" };
      return new Response(request.method === "HEAD" ? null : JSON.stringify(body), {
        status: clip ? 200 : 404,
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": cache, "x-robots-tag": "noindex" },
      });
    }
    if (file && !markdown && clip)
      return Response.redirect(clipUrl(base, clip.id, at), 308);
    if (markdown) {
      if (!clip)
        return new Response(
          request.method === "HEAD"
            ? null
            : `# 404 — Clip Not Found\n\nNo clip with ID \`${id}\` exists in Founder Prism. Browse all clips at ${SITE_ORIGIN}/ or read ${SITE_ORIGIN}/llms.txt.\n`,
          {
            status: 404,
            headers: {
              "content-type": "text/markdown; charset=utf-8",
              vary: "Accept",
            },
          },
        );
      const body = clipMarkdown({ clip, title: lessonOf(clip) ?? clip.title, cues: clip.segments, base: SITE_ORIGIN, at, companyOf });
      return new Response(request.method === "HEAD" ? null : body, {
        headers: {
          "content-type": "text/markdown; charset=utf-8",
          "cache-control": cache,
          vary: "Accept",
          "access-control-allow-origin": "*",
          link: `<${clipUrl(SITE_ORIGIN, clip.id)}>; rel="canonical"`,
          "x-robots-tag": "noindex",
        },
      });
    }
    if (!clip) {
      return new Response(request.method === "HEAD" ? null :
        '<!doctype html><html lang="en"><meta charset="utf-8"><title>Clip not found — Founder Prism</title><main><h1>Clip not found</h1><a href="/">Browse Founder Prism</a></main></html>', {
        status: 404, headers: { "content-type": "text/html; charset=utf-8", vary: "Accept", "x-robots-tag": "noindex" },
      });
    }
    const html = await appShell(base);
    const body = page(html, clip, lessonOf(clip) ?? clip.title, at);
    return new Response(request.method === "HEAD" ? null : body, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": cache,
        vary: "Accept",
        link: `<${markdownUrl(SITE_ORIGIN, clip.id)}>; rel="alternate"; type="text/markdown"`,
      },
    });
  },
};
