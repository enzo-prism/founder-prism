import { useEffect, useState } from "react";
import { ArrowUpRight, Send } from "lucide-react";
import { CopyBlock } from "../CopyBlock";
import { track } from "../analytics";
import { CLIENTS, TEST_PROMPT, type ConnectClient } from "./clients";
import "./ConnectPicker.css";

const KEY = "fp-agent-client";

function initialClient(): ConnectClient {
  let id: string | null = new URLSearchParams(location.search).get("client");
  if (!id)
    try {
      id = localStorage.getItem(KEY);
    } catch {
      /* storage blocked */
    }
  return CLIENTS.find((client) => client.id === id) ?? CLIENTS[0];
}

const GROUPS = [
  ["chat", "Chat apps"],
  ["code", "Coding and desktop apps"],
] as const;

// One place to connect any AI app: pick the app, get only its steps, then a
// prompt to check it works. The choice is remembered, and ?client=<id> opens
// one directly, which is what "Send to my computer" shares.
export function ConnectPicker({ endpoint }: { endpoint: string }) {
  const [client, setClient] = useState(initialClient);
  const [sent, setSent] = useState(false);
  const canShare = typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches;
  const copy = client.copy?.(endpoint);

  // The page renders after load, so a #connect link scrolls here itself.
  useEffect(() => {
    if (location.hash === "#connect")
      requestAnimationFrame(() => document.getElementById("connect")?.scrollIntoView());
  }, []);

  function choose(next: ConnectClient) {
    setClient(next);
    setSent(false);
    track("connect_client", { client: next.id });
    try {
      localStorage.setItem(KEY, next.id);
    } catch {
      /* storage blocked */
    }
  }

  async function sendToComputer() {
    const link = location.origin + "/mcp?client=" + client.id + "#connect";
    try {
      await navigator.share({
        title: "Connect " + client.name + " to Founder Prism",
        text: "Set up Founder Prism in " + client.name + ":",
        url: link,
      });
      setSent(true);
      track("share", { method: "web_share", content_type: "setup", item_id: client.id });
    } catch {
      /* dismissed */
    }
  }

  return (
    <div className="connect">
      {GROUPS.map(([group, label]) => (
        <fieldset key={group} className="connect-group">
          <legend>{label}</legend>
          <div className="connect-chips">
            {CLIENTS.filter((c) => c.group === group).map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={c.id === client.id}
                onClick={() => choose(c)}
              >
                {c.name}
              </button>
            ))}
          </div>
        </fieldset>
      ))}

      <div className="connect-panel" aria-live="polite">
        <h3>
          {client.id === "other" ? "Any MCP client" : "Connect " + client.name}
        </h3>
        {client.install && (
          <a
            className="install-link connect-install"
            href={client.install(endpoint)}
            {...(client.install(endpoint).startsWith("https:") && { target: "_blank", rel: "noreferrer" })}
            onClick={() => track("mcp_install", { client: client.name })}
          >
            Add to {client.name} <ArrowUpRight size={15} />
          </a>
        )}
        {copy && <CopyBlock text={copy.text} label={copy.label} />}
        <ol className="connect-steps">
          {client.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        {client.id === "other" && (
          <CopyBlock
            text={JSON.stringify({ mcpServers: { "founder-prism": { type: "http", url: endpoint } } }, null, 2)}
            label="JSON configuration"
          />
        )}
        {client.note && <p className="connect-note">{client.note}</p>}

        <h4>Check it works</h4>
        <p className="connect-note">Send this in a new chat. You should get three founders, each with a quote and a timestamped link.</p>
        <CopyBlock text={TEST_PROMPT} label="test prompt" />

        <div className="connect-links">
          {client.ask && (
            <a
              href={client.ask(TEST_PROMPT)}
              target="_blank"
              rel="noreferrer"
              onClick={() => track("open_in_ai", { target: client.id, item: "test prompt" })}
            >
              Ask {client.name} now <ArrowUpRight size={14} />
            </a>
          )}
          {client.guide && <a href={client.guide}>Full {client.name} guide</a>}
          {client.docs && (
            <a href={client.docs} target="_blank" rel="noreferrer">
              {client.name === "Something else" ? "Docs" : client.name + " docs"} <ArrowUpRight size={14} />
            </a>
          )}
          {canShare && (
            <button type="button" onClick={sendToComputer}>
              <Send size={14} /> {sent ? "Sent" : "Send to my computer"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
