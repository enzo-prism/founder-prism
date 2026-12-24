import { StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./fonts/fonts.css";
import "./App.css";
import {
  About,
  Decisions,
  Agents,
  Contact,
  FounderPage,
  Founders,
  Home,
  Library,
  McpPage,
  Privacy,
  TopicPage,
} from "./pages";
import { agentNames, type AgentId } from "./agentClients";
import { getRouteMeta } from "../shared/seo.mjs";
import { trackPointer } from "./pointer";
import { initAnalytics } from "./analytics";
import { ConsentBanner } from "./ConsentBanner";
import "./polish.css";
import "./theme.css";

trackPointer();

function syncDocumentMeta(pathname: string) {
  const meta = getRouteMeta(pathname);
  document.title = meta.title;
  const setMeta = (selector: string, content: string) => {
    const el = document.querySelector<HTMLMetaElement>(selector);
    if (el) el.content = content;
  };
  setMeta('meta[name="description"]', meta.description);
  setMeta('meta[property="og:url"]', meta.canonical);
  setMeta('meta[property="og:title"]', meta.ogTitle);
  setMeta('meta[property="og:description"]', meta.ogDescription);
  setMeta('meta[name="twitter:title"]', meta.ogTitle);
  setMeta('meta[name="twitter:description"]', meta.ogDescription);
  const canonical = document.querySelector<HTMLLinkElement>(
    'link[rel="canonical"]',
  );
  if (canonical) canonical.href = meta.canonical;
}

let path = location.pathname.replace(/\/$/, "");
const agentId = (Object.keys(agentNames) as AgentId[]).find(
  (id) => path === "/agents/" + id,
);
const founderSlug = path.startsWith("/founders/") ? path.slice("/founders/".length) : "";
const topicId = path.startsWith("/topics/") ? path.slice("/topics/".length) : "";
// The library used to live on the homepage. Its old addresses still open it;
// /?clip=<id> stays put because it is each clip's permanent page.
const url = new URL(location.href);
const LIBRARY_PARAMS = ["q", "founder", "topic", "category", "platform", "view"];
if (
  !path &&
  !url.searchParams.has("clip") &&
  (LIBRARY_PARAMS.some((key) => url.searchParams.has(key)) ||
    url.hash === "#library" ||
    url.hash === "#search")
) {
  if (url.searchParams.get("view") === "saved") url.searchParams.delete("view");
  if (url.hash === "#library") url.hash = "";
  url.pathname = "/library";
  history.replaceState(null, "", url);
  path = "/library";
}
const inLibrary = path === "/library" || (!path && url.searchParams.has("clip"));
// Server-rendered clip, founder, and topic pages arrive with their own title
// and canonical URL, so preserve them.
if (
  !founderSlug &&
  !topicId &&
  (path || !url.searchParams.has("clip"))
) {
  syncDocumentMeta(path || "/");
}
// After the title is set, so the first page view carries it.
if (!path.startsWith("/decisions")) initAnalytics();
const agentPage = path === "/agents" || agentId !== undefined;
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Suspense fallback={null}>
      {path === "/decisions" || path.startsWith("/decisions/") ? (
        <Decisions slug={path.split("/")[2]} />
      ) : founderSlug ? (
        <FounderPage slug={founderSlug} />
      ) : topicId ? (
        <TopicPage topicId={topicId} />
      ) : path === "/founders" ? (
        <Founders />
      ) : path === "/about" ? (
        <About />
      ) : path === "/privacy" ? (
        <Privacy />
      ) : path === "/contact" ? (
        <Contact />
      ) : path === "/mcp" ? (
        <McpPage />
      ) : agentPage ? (
        <Agents client={agentId} />
      ) : inLibrary ? (
        <Library />
      ) : (
        <Home />
      )}
    </Suspense>
    <ConsentBanner />
  </StrictMode>,
);
