import { ArrowUpRight, Download } from "lucide-react";
import { agentNames, type AgentId } from "./agentClients";
import { CopyBlock } from "./CopyBlock";
import { claudeConnectorUrl } from "./claudeConnect";
import { track } from "./analytics";

const guides = {
  grok: {
    steps: [
      "In Grok Bot on desktop, open Connect apps and choose Add a custom connector.",
      "Select a remote MCP server, name it Founder Prism, and paste the server URL below. Leave authentication empty.",
      "Enable the connector for your bot and keep all Founder Prism tools available in its MCP settings.",
    ],
    docs: "https://docs.x.ai/grok-bot/computer-and-apps",
  },
  muse: {
    steps: [
      "Open a conversation with Meta Muse. Paste the setup request below to have Muse create a custom connector.",
      "Review the connector Muse proposes and allow it to read Founder Prism. If Muse offers web access instead, give it the full catalog linked below.",
    ],
    docs: "https://www.meta.com/en-gb/help/superintelligence/1687253048996149/",
  },
  claude: {
    steps: [
      "In Claude, open Customize → Connectors. Choose Add, then Add custom connector. In a managed workspace, an owner can add a custom web connector in Organization settings.",
      "Name it Founder Prism, enter the server URL below, and select No sign in when prompted for authentication.",
      "Enable Founder Prism in your conversation and allow its read-only tools when Claude requests them.",
    ],
    docs: "https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp",
  },
  codex: {
    steps: [
      "Run this command in a terminal with the Codex CLI installed. It registers Founder Prism as a Streamable HTTP MCP server.",
      "Run codex mcp get founder-prism to check the URL. Start a new Codex session and use /mcp in the CLI to confirm its tools are available.",
    ],
    docs: "https://developers.openai.com/codex/mcp/",
  },
};

export function AgentSetup({ id }: { id: AgentId }) {
  const name = agentNames[id];
  const { steps, docs } = guides[id];
  const origin = window.location.origin;
  const endpoint = origin + "/mcp";
  const catalog = origin + "/data/catalog.json";
  const setup =
    id === "codex"
      ? "codex mcp add founder-prism --url " + endpoint
      : id === "muse"
        ? "Create a read-only Founder Prism connector using the Streamable HTTP MCP server at " +
          endpoint +
          ". Discover all of its tools and call get_library. If this Muse session cannot use remote MCP, fetch the complete public catalog at " +
          catalog +
          " and use the source and transcript links in its records."
        : endpoint;
  const verify =
    "Use Founder Prism to answer: how do I hire my first engineers? Call find_advice, then check one quote with get_transcript. Give three founders' advice, each with a short quote and the link to the exact moment, and report the archive's clip count from get_library.";
  return (
    <main className="agents-page client-setup">
      <div className="guide-heading">
        <img
          src={"/agent-marks/" + id + ".webp"}
          alt=""
          width="48"
          height="48"
        />
        <h1>Connect {name}</h1>
      </div>
      <p>
        Give {name} read access to every Founder Prism clip, transcript,
        original recording, and metadata record. The archive is public and
        requires no API key.
      </p>
      {id === "claude" && (
        <>
          <h2>Add it in one click</h2>
          <p className="client-install">
            <a
              className="install-link"
              href={claudeConnectorUrl(endpoint)}
              target="_blank"
              rel="noreferrer"
              onClick={() => track("mcp_install", { client: "Claude" })}
            >
              Add to Claude <ArrowUpRight size={14} />
            </a>
            <small>
              Claude opens Customize → Connectors with Founder Prism filled in.
              Review it and choose Add. It then works in Claude on the web,
              desktop and phone.
            </small>
          </p>
        </>
      )}
      <h2>{id === "claude" ? "Or set it up by hand" : "Set up the connection"}</h2>
      <ol>
        {steps.map((step, index) => (
          <li key={step}>
            {step}
            {index === (id === "grok" || id === "claude" ? 1 : 0) && (
              <CopyBlock
                text={setup}
                label={
                  id === "muse"
                    ? "Muse setup request"
                    : id === "codex"
                      ? "Codex command"
                      : "MCP server URL"
                }
              />
            )}
          </li>
        ))}
      </ol>
      <h2>Check full access</h2>
      <p>Send this in a new conversation with {name}.</p>
      <CopyBlock text={verify} label="verification prompt" />
      <h2>Read the entire archive</h2>
      <p>
        For a full export, give {name} the catalog URL. Each clip includes
        source links, video downloads, dates, runtime, credits, review notes,
        and timestamped speech. For MCP searches, follow each nextOffset until
        it returns null.
      </p>
      <CopyBlock text={catalog} label="catalog URL" />
      <div className="guide-links">
        <a href={catalog} download>
          <Download size={15} /> Download catalog
        </a>
        <a href={docs} target="_blank" rel="noreferrer">
          {name} documentation <ArrowUpRight size={14} />
        </a>
      </div>
    </main>
  );
}
