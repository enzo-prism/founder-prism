import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import Agents from "./Agents.tsx";
import About from "./About";
import { agentNames, type AgentId } from "./agentClients";

const path = location.pathname.replace(/\/$/, "");
const agentId = (Object.keys(agentNames) as AgentId[]).find(
  (id) => path === "/agents/" + id,
);
if (path === "/about") document.title = "About Founder Prism";
if (agentId) document.title = agentNames[agentId] + " setup — Founder Prism";
const agentPage = path === "/agents" || agentId !== undefined;
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {path === "/about" ? (
      <About />
    ) : agentPage ? (
      <Agents client={agentId} />
    ) : (
      <App />
    )}
  </StrictMode>,
);
