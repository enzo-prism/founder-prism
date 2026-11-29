import { ArrowUpRight } from "lucide-react";
import { CopyBlock } from "../CopyBlock";
import { agentNames } from "../agentClients";
import { track } from "../analytics";

// One row per client: a one-click install, a command or short steps.
export function ClientInstalls({ endpoint }: { endpoint: string }) {
  const cursor =
    "https://cursor.com/en/install-mcp?name=founder-prism&config=" +
    encodeURIComponent(btoa(JSON.stringify({ url: endpoint })));
  const vscode =
    "vscode:mcp/install?" +
    encodeURIComponent(JSON.stringify({ name: "founder-prism", type: "http", url: endpoint }));
  return (
    <ul className="client-list">
      <li>
        <span className="client-name">Cursor</span>
        <a className="install-link" href={cursor} onClick={() => track("mcp_install", { client: "Cursor" })}>
          Add to Cursor <ArrowUpRight size={14} />
        </a>
      </li>
      <li>
        <span className="client-name">VS Code</span>
        <a className="install-link" href={vscode} onClick={() => track("mcp_install", { client: "VS Code" })}>
          Add to VS Code <ArrowUpRight size={14} />
        </a>
      </li>
      <li>
        <span className="client-name">Claude Code</span>
        <CopyBlock
          text={"claude mcp add --transport http founder-prism " + endpoint}
          label="Claude Code command"
        />
      </li>
      <li>
        <span className="client-name">Codex</span>
        <CopyBlock text={"codex mcp add founder-prism --url " + endpoint} label="Codex command" />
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
          Open Plugins, choose + and Add custom MCP server. Name it Founder
          Prism, paste the server URL under Connection, choose no
          authentication, then select Create as a plugin.
        </span>
      </li>
      <li>
        <span className="client-name">Guides</span>
        <span className="client-guides">
          {Object.entries(agentNames).map(([id, name]) => (
            <a key={id} href={"/agents/" + id}>
              <img src={"/agent-marks/" + id + ".webp"} alt="" width="18" height="18" />
              {name}
            </a>
          ))}
        </span>
      </li>
      <li>
        <span className="client-name">Anything else</span>
        <span className="client-steps">
          Any client that supports remote MCP over Streamable HTTP can use the
          server URL with no key or sign-in.
        </span>
      </li>
    </ul>
  );
}
