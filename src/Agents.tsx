import { MobileNavigation } from "./MobileNavigation";
import Mark from "./PrismMark";
import { AgentLinks } from "./AgentLinks";
import type { AgentId } from "./agentClients";
import { AgentSetup } from "./AgentSetup";
import { CopyBlock } from "./CopyBlock";
import { ArrowLeft, ArrowUpRight, FileJson } from "lucide-react";
export default function Agents({ client }: { client?: AgentId }) {
  const endpoint = location.origin + "/mcp";
  const config = JSON.stringify(
    { mcpServers: { "founder-prism": { type: "http", url: endpoint } } },
    null,
    2,
  );
  const cursorLink =
    "https://cursor.com/en/install-mcp?name=founder-prism&config=" +
    encodeURIComponent(btoa(JSON.stringify({ url: endpoint })));
  const vscodeLink =
    "vscode:mcp/install?" +
    encodeURIComponent(
      JSON.stringify({ name: "founder-prism", type: "http", url: endpoint }),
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
          <h2>More clients</h2>
          <ul className="client-list">
            <li>
              <span className="client-name">Claude Code</span>
              <CopyBlock
                text={"claude mcp add --transport http founder-prism " + endpoint}
                label="Claude Code command"
              />
            </li>
            <li>
              <span className="client-name">Cursor</span>
              <a className="install-link" href={cursorLink}>
                Add to Cursor <ArrowUpRight size={14} />
              </a>
            </li>
            <li>
              <span className="client-name">VS Code</span>
              <a className="install-link" href={vscodeLink}>
                Add to VS Code <ArrowUpRight size={14} />
              </a>
            </li>
            <li>
              <span className="client-name">Gemini CLI</span>
              <CopyBlock
                text={"gemini mcp add --transport http founder-prism " + endpoint}
                label="Gemini CLI command"
              />
            </li>
            <li>
              <span className="client-name">ChatGPT</span>
              <span className="client-steps">
                Open Plugins, choose + and Add custom MCP server. Name it
                Founder Prism, paste the server URL under Connection, choose no
                authentication, then select Create as a plugin.
              </span>
            </li>
            <li>
              <span className="client-name">Anything else</span>
              <span className="client-steps">
                Any client that supports remote MCP over Streamable HTTP can
                use the server URL with no key or sign-in.
              </span>
            </li>
          </ul>
          <h2>Try asking</h2>
          {[
            "Ask the founders: how do I hire my first engineers? Quote each founder and link the exact moment.",
            "Build Brian Chesky's playbook on design and product from Founder Prism, with a quote and link for each principle.",
            "Compare how Founder Prism founders think about raising venture capital. Where do they disagree?",
          ].map((text) => (
            <CopyBlock key={text} text={text} label="example prompt" />
          ))}
          <h2>Tools</h2>
          <ul>
            {[
              ["find_advice", "Ask a question in plain language. Returns the best clips from different founders, each with the passage that answers and a link to that second."],
              ["search_passages", "Find every transcript passage on a subject, ranked by relevance, or locate an exact quote."],
              ["search_clips", "List clips by words, founder, topic, length or popularity, sorted by relevance, views, date or usefulness."],
              ["browse", "Open the handpicked, popular, recent, short, top rated and featured quote collections."],
              ["get_founder", "Profile one founder: companies, net worth, topics, best clips and a featured quote."],
              ["list_founders", "Find people, their companies, dated net-worth estimates and clip counts."],
              ["get_clip", "Get every video version, download URL, file size, checksum and original post."],
              ["get_transcript", "Read a whole clip as timestamped text, or page through its cues."],
              ["get_library", "See coverage, the 13 topics and links to the full data."],
            ].map(([name, description]) => (
              <li key={name}>
                <code>{name}</code> — {description}
              </li>
            ))}
          </ul>
          <h2>Prompts</h2>
          <p>
            Clients that show MCP prompts, such as slash commands, offer four
            ready-made research flows: <code>ask_the_founders</code>,{" "}
            <code>founder_playbook</code>, <code>compare_founders</code> and{" "}
            <code>research_lessons</code>.
          </p>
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
