import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import Agents from "./Agents.tsx";
import Founders from "./Founders";
import About from "./About";
import { agentNames, type AgentId } from "./agentClients";
import { trackPointer } from "./pointer";
import "./polish.css";

trackPointer();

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
if (path === "/founders") document.title = "Founders — Founder Prism";
if (path === "/about") document.title = "About Founder Prism";
if (agentId) document.title = agentNames[agentId] + " setup — Founder Prism";
const agentPage = path === "/agents" || agentId !== undefined;
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {path === "/founders" ? (
      <Founders />
    ) : path === "/about" ? (
      <About />
    ) : agentPage ? (
      <Agents client={agentId} />
    ) : (
      <App />
    )}
  </StrictMode>,
);
