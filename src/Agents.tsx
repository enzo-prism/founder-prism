import { MobileNavigation } from "./MobileNavigation";
import Mark from "./PrismMark";
import { AgentLinks } from "./AgentLinks";
import type { AgentId } from "./agentClients";
import { AgentSetup } from "./AgentSetup";
import { CopyBlock } from "./CopyBlock";
import { ArrowLeft, ArrowRight, ArrowUpRight, FileJson, Plug } from "lucide-react";
export default function Agents({ client }: { client?: AgentId }) {
  const endpoint = location.origin + "/mcp";
  const config = JSON.stringify(
    { mcpServers: { "founder-prism": { type: "http", url: endpoint } } },
    null,
    2,
  );
  return (
    <>
      <MobileNavigation current="agents" />
      <header className="site-header">
        <div className="topbar">
          <a href="/" className="brand">
            <Mark />
            Founder Prism.
          </a>
          <a href={client ? "/agents" : "/#library"} className="agent-link">
            <ArrowLeft size={15} /> {client ? "All agent guides" : "Library"}
          </a>
        </div>
      </header>
      {client ? (
        <AgentSetup id={client} />
      ) : (
        <main className="agents-page">
          <h1>Founder Prism for agents.</h1>
          <p>
            Connect your AI agent to ask the founders anything. It gets their
            exact words with a link to the second they said them, plus full
            transcripts, founder profiles and the original video files.
            Public, read-only and free. No key or sign-in.
          </p>
          <AgentLinks />
          <h2>Connect your agent</h2>
          <p>Add this URL as a Streamable HTTP MCP server in your client.</p>
          <CopyBlock text={endpoint} label="server URL" />
          <details>
            <summary>JSON configuration</summary>
            <CopyBlock text={config} label="JSON configuration" />
          </details>
          <h2>Try asking</h2>
          {[
            "Ask the founders: how do I hire my first engineers? Quote each founder and link the exact moment.",
            "Build Brian Chesky's playbook on design and product from Founder Prism, with a quote and link for each principle.",
            "Compare how Founder Prism founders think about raising venture capital. Where do they disagree?",
          ].map((text) => (
            <CopyBlock key={text} text={text} label="example prompt" />
          ))}
          <a className="mcp-callout" href="/mcp">
            <Plug size={18} aria-hidden="true" />
            <span>
              <strong>MCP server</strong>
              One-click installs for Cursor and VS Code, commands for Claude
              Code, Codex and Gemini CLI, every tool and prompt, and a live
              playground.
            </span>
            <ArrowRight size={16} aria-hidden="true" />
          </a>
          <h2>Bulk data</h2>
          <p>
            The JSON catalog contains every clip, source version, credit, review
            status, and transcript cue.{" "}
            <a href="/data/catalog.json" download className="agent-link">
              <FileJson size={14} /> Download catalog
            </a>
          </p>
          <p className="mt-4">
            <a
              className="agent-link"
              href="https://github.com/enzo-prism/founder-prism"
            >
              Source and setup guide <ArrowUpRight size={14} />
            </a>
          </p>
        </main>
      )}
    </>
  );
}
