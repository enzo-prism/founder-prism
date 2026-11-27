import { useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  FileJson,
  Terminal,
} from "lucide-react";
function CopyBlock({ text, label }: { text: string; label: string }) {
  const [status, setStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Copied");
    } catch {
      setStatus("Select the text to copy it");
    }
  }
  return (
    <div className="code-box">
      <pre>{text}</pre>
      <button onClick={copy} aria-label={"Copy " + label}>
        {status === "Copied" ? <Check size={16} /> : <Copy size={16} />}
      </button>
      <span className="sr-only" role="status">
        {status}
      </span>
    </div>
  );
}
export default function Agents() {
  const endpoint = location.origin + "/mcp";
  const config = JSON.stringify(
    { mcpServers: { "founder-prism": { type: "http", url: endpoint } } },
    null,
    2,
  );
  return (
    <>
      <header>
        <div className="topbar">
          <a href="/" className="brand">
            <span className="mark" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            Founder Prism.
          </a>
          <a href="/" className="agent-link">
            <ArrowLeft size={15} /> Library
          </a>
        </div>
      </header>
      <main className="agents-page">
        <div className="eyebrow">
          <Terminal size={15} /> Agent access
        </div>
        <h1>Founder Prism for agents.</h1>
        <p>
          Connect an MCP client to search the archive, read the founders’ words
          in context, and download the original video files. Public, read-only
          access. No account required.
        </p>
        <h2>Connect your agent</h2>
        <p>Add this URL as a Streamable HTTP MCP server in your client.</p>
        <CopyBlock text={endpoint} label="server URL" />
        <details>
          <summary>JSON configuration</summary>
          <CopyBlock text={config} label="JSON configuration" />
        </details>
        <h2>Research a lesson</h2>
        <CopyBlock
          label="example prompt"
          text="Find three clips about hiring. Compare the advice, quote a short passage from each, and link to the exact moment in the video. Flag uncertain speaker credits."
        />
        <h2>Available tools</h2>
        <ul>
          {[
            ["get_library", "Inspect coverage and get the complete catalog."],
            ["list_founders", "Find people and their clip counts."],
            [
              "search_clips",
              "Search titles, founders, and transcript text, or filter by platform and the Popular category.",
            ],
            [
              "search_passages",
              "Find spoken evidence with timestamped citations, including in Popular clips.",
            ],
            [
              "get_clip",
              "Retrieve every video version, download URL, file size, checksum, and original post.",
            ],
            [
              "get_transcript",
              "Read timestamped cues and download TXT, JSON, or WebVTT.",
            ],
          ].map(([name, description]) => (
            <li key={name}>
              <code>{name}</code> — {description}
            </li>
          ))}
        </ul>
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
    </>
  );
}
