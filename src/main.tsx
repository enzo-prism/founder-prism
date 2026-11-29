import { StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { About, Agents, Founders, McpPage } from "./pages";
import { agentNames, type AgentId } from "./agentClients";
import { getRouteMeta } from "../shared/seo.mjs";
import { trackPointer } from "./pointer";
import { initAnalytics } from "./analytics";
import { ConsentBanner } from "./ConsentBanner";
import "./polish.css";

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

const path = location.pathname.replace(/\/$/, "");
const agentId = (Object.keys(agentNames) as AgentId[]).find(
  (id) => path === "/agents/" + id,
);
const legacy = new URL(location.href);
if (!path && legacy.searchParams.get("view") === "saved") {
  legacy.searchParams.delete("view");
  legacy.hash = "library";
  history.replaceState(null, "", legacy);
}
// A clip link's page arrives with that clip's title and canonical from the
// server (api/clip), so keep them.
if (path || !legacy.searchParams.has("clip")) syncDocumentMeta(path || "/");
// After the title is set, so the first page view carries it.
initAnalytics();
const agentPage = path === "/agents" || agentId !== undefined;
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Suspense fallback={null}>
      {path === "/founders" ? (
        <Founders />
      ) : path === "/about" ? (
        <About />
      ) : path === "/mcp" ? (
        <McpPage />
      ) : agentPage ? (
        <Agents client={agentId} />
      ) : (
        <App />
      )}
    </Suspense>
    <ConsentBanner />
  </StrictMode>,
);
