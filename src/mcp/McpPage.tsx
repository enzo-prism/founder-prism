import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowUpRight, CornerDownLeft, Download, LoaderCircle, Play } from "lucide-react";
import { MobileNavigation } from "../MobileNavigation";
import PrismMark from "../PrismMark";
import { CopyBlock } from "../CopyBlock";
import { portraitCredits } from "../portraitCredits";
import { ConnectPicker } from "./ConnectPicker";
import { rpc, type Advice, type PromptInfo, type RpcExchange, type ToolInfo } from "./rpc";
import { track } from "../analytics";
import "./McpPage.css";

const SAMPLES = [
  "How do I hire my first engineers?",
  "Competing with a much bigger company",
  "Raising money from investors",
  "Dealing with failure",
];
const RESOURCES = [
  ["founder-prism://archive/overview", "Coverage, topics, guidance and bulk downloads"],
  ["founder-prism://topics/{topic}", "Each of the 13 topics with its most useful clips"],
  ["founder-prism://founders/{name}", "One founder's profile and best clips"],
  ["founder-prism://clips/{id}/transcript", "A clip's full timestamped transcript"],
  ["ui://founder-prism/clip-player.html", "The show_clip player: video from the cited second with its transcript, for apps that render MCP Apps"],
];

// Transcript cues carry speaker labels; the card shows who is speaking separately.
function spoken(text: string, people: string[]) {
  let out = text.replace(/(Speaker [A-Z] \(unidentified\)|Unassigned speaker):\s/g, "");
  for (const person of people) out = out.replaceAll(person + ": ", "");
  return out.trim();
}

const skillCommand = (folder: string) =>
  `mkdir -p ${folder}/founder-prism && curl -fsSL ${location.origin}/skills/founder-prism/SKILL.md -o ${folder}/founder-prism/SKILL.md`;

type Status = { state: "checking" } | { state: "live"; version: string; tools: number } | { state: "down" };

export default function McpPage() {
  const endpoint = location.origin + "/mcp";
  const [status, setStatus] = useState<Status>({ state: "checking" });
  const [tools, setTools] = useState<ToolInfo[]>([]);
  const [prompts, setPrompts] = useState<PromptInfo[]>([]);
  const [question, setQuestion] = useState(SAMPLES[0]);
  const [answer, setAnswer] = useState<Advice[] | null>(null);
  const [exchange, setExchange] = useState<RpcExchange | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const results = useRef<HTMLDivElement>(null);

  useEffect(() => {
    Promise.all([
      rpc<{ serverInfo: { version: string } }>("initialize", {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "founder-prism-site", version: "1.0.0" },
      }),
      rpc<{ tools: ToolInfo[] }>("tools/list"),
      rpc<{ prompts: PromptInfo[] }>("prompts/list"),
    ])
      .then(([init, list, promptList]) => {
        setStatus({ state: "live", version: init.result.serverInfo.version, tools: list.result.tools.length });
        setTools(list.result.tools);
        setPrompts(promptList.result.prompts);
      })
      .catch(() => setStatus({ state: "down" }));
  }, []);

  async function run(text = question, event?: FormEvent) {
    event?.preventDefault();
    const q = text.trim();
    if (q.length < 2 || running) return;
    setQuestion(q);
    setRunning(true);
    track("mcp_try", { sample: SAMPLES.includes(q) ? "preset" : "custom" });
    setError("");
    try {
      const { result, exchange } = await rpc<{ structuredContent?: { items: Advice[] }; isError?: boolean; content?: { text: string }[] }>(
        "tools/call",
        { name: "find_advice", arguments: { question: q, limit: 4, context: 0 } },
      );
      if (result.isError) throw Error(result.content?.[0]?.text ?? "The tool returned an error.");
      setAnswer(result.structuredContent?.items ?? []);
      setExchange(exchange);
      requestAnimationFrame(() => results.current?.focus({ preventScroll: true }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "The request failed.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <>
      <MobileNavigation current="mcp" />
      <header className="site-header">
        <div className="topbar">
          <a className="brand" href="/">
            <PrismMark />
            Founder Prism.
          </a>
          <a className="agent-link" href="/#library">
            <ArrowLeft size={15} /> Library
          </a>
        </div>
      </header>
      <main className="agents-page mcp-page">
        <p className="mcp-status" data-state={status.state} role="status">
          <i aria-hidden="true" />
          {status.state === "live"
            ? `Live · v${status.version} · ${status.tools} tools`
            : status.state === "down"
              ? "Server unreachable"
              : "Checking server"}
        </p>
        <h1>
          MCP server<span aria-hidden="true" className="heading-period">.</span>
        </h1>
        <p className="mcp-lead">
          Give any AI agent the founders' exact words. Ask in plain language and
          get the best clips from different founders, each with the passage
          that answers and a link to the second it was said.
        </p>

        <section className="mcp-endpoint" aria-labelledby="mcp-url">
          <h2 id="mcp-url">Server URL</h2>
          <CopyBlock text={endpoint} label="server URL" />
          <ul className="mcp-facts">
            <li>Streamable HTTP</li>
            <li>No key or sign-in</li>
            <li>Read-only</li>
            <li>
              <a href="https://registry.modelcontextprotocol.io/v0/servers?search=app.founderprism">
                Official MCP Registry <ArrowUpRight size={12} />
              </a>
            </li>
          </ul>
        </section>

        <section id="connect" aria-labelledby="mcp-install">
          <h2 id="mcp-install">Connect your AI</h2>
          <ConnectPicker endpoint={endpoint} />
        </section>

        <section id="skill" aria-labelledby="mcp-skill">
          <h2 id="mcp-skill">Make your agent an expert</h2>
          <p>
            The Founder Prism skill teaches your agent when to reach for the
            archive, how to gather views from several founders and quote them
            accurately, and how to turn what they said into next steps for you.
            Use it alongside the server.
          </p>
          <ul className="client-list">
            <li>
              <span className="client-name">Claude</span>
              <span className="client-install">
                <a className="install-link" href="/skills/founder-prism.zip" download>
                  Download skill <Download size={14} />
                </a>
                <small>
                  Upload the zip in Customize → Skills. Skills need a paid plan
                  with code execution turned on.
                </small>
              </span>
            </li>
            <li>
              <span className="client-name">Claude Code</span>
              <CopyBlock text={skillCommand("~/.claude/skills")} label="Claude Code skill command" />
            </li>
            <li>
              <span className="client-name">Codex</span>
              <CopyBlock text={skillCommand("~/.agents/skills")} label="Codex skill command" />
            </li>
          </ul>
          <p className="mcp-hint">
            <a href="/skills/founder-prism/SKILL.md">Read SKILL.md</a>
          </p>
        </section>

        <section aria-labelledby="mcp-try" data-hj-suppress>
          <h2 id="mcp-try">Try it live</h2>
          <p>This calls <code>find_advice</code> on the real server, exactly as your agent would.</p>
          <form className="mcp-try" onSubmit={(event) => run(question, event)}>
            <label className="sr-only" htmlFor="mcp-question">Question for the founders</label>
            <input
              id="mcp-question"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              maxLength={400}
              autoComplete="off"
              enterKeyHint="go"
            />
            <button type="submit" disabled={running}>
              {running ? <LoaderCircle size={16} className="mcp-spin" /> : <Play size={15} />}
              Ask
            </button>
          </form>
          <div className="mcp-samples">
            {SAMPLES.map((sample) => (
              <button key={sample} type="button" onClick={() => run(sample)} disabled={running}>
                {sample}
              </button>
            ))}
          </div>
          {error && <p className="mcp-error" role="alert">{error}</p>}
          {answer && (
            <div className="mcp-results" ref={results} tabIndex={-1} aria-label="Answers" data-running={running || undefined}>
              {answer.length === 0 && <p>No clips matched. Try other words.</p>}
              {answer.map((item) => {
                const portrait = portraitCredits.get(item.people[0] ?? "")?.image;
                return (
                  <article key={item.id} className="mcp-answer">
                    <div className="mcp-answer-head">
                      {portrait ? <img src={portrait} alt="" loading="lazy" /> : <span className="mcp-face" />}
                      <div>
                        <strong>{item.people.join(" & ") || "Unattributed"}</strong>
                        {item.company && <span>{item.company}</span>}
                      </div>
                    </div>
                    <h3>{item.lesson}</h3>
                    {item.passage && <blockquote>“{spoken(item.passage, item.people)}”</blockquote>}
                    {item.watchAt && (
                      <a className="mcp-watch" href={new URL(item.watchAt).pathname + new URL(item.watchAt).search}>
                        <Play size={12} /> Watch at {item.at}
                      </a>
                    )}
                  </article>
                );
              })}
              {exchange && (
                <details className="mcp-json">
                  <summary>Show the JSON-RPC exchange</summary>
                  <p className="mcp-json-label">Request</p>
                  <pre>{JSON.stringify(exchange.request, null, 2)}</pre>
                  <p className="mcp-json-label">Response</p>
                  <pre>{JSON.stringify(exchange.response, null, 2).slice(0, 6000)}</pre>
                </details>
              )}
            </div>
          )}
          {!answer && !running && (
            <p className="mcp-hint">
              <CornerDownLeft size={13} /> Pick a question or write your own.
            </p>
          )}
        </section>

        <section aria-labelledby="mcp-tools">
          <h2 id="mcp-tools">Tools</h2>
          <p>Read live from the server. Every tool is read-only.</p>
          {tools.length === 0 && status.state !== "down" && <p className="mcp-hint">Loading tools…</p>}
          <div className="mcp-tools">
            {tools.map((tool) => {
              const props = Object.entries(tool.inputSchema?.properties ?? {});
              const required = new Set(tool.inputSchema?.required ?? []);
              return (
                <details key={tool.name} className="mcp-tool">
                  <summary>
                    <code>{tool.name}</code>
                    <span>{tool.title}</span>
                  </summary>
                  <p>{tool.description}</p>
                  {props.length > 0 && (
                    <ul>
                      {props.map(([name, schema]) => (
                        <li key={name}>
                          <code>{name}</code>
                          <span className="mcp-type">
                            {schema.enum ? "one of" : schema.type ?? "value"}
                            {required.has(name) ? " · required" : schema.default !== undefined ? " · default " + JSON.stringify(schema.default) : ""}
                          </span>
                          {schema.description && <span className="mcp-param">{schema.description}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </details>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="mcp-prompts">
          <h2 id="mcp-prompts">Prompts</h2>
          <p>Clients that show MCP prompts, often as slash commands, offer these research flows.</p>
          <ul className="mcp-defs">
            {prompts.map((prompt) => (
              <li key={prompt.name}>
                <code>{prompt.name}</code>
                <span>{prompt.description}</span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="mcp-resources">
          <h2 id="mcp-resources">Resources</h2>
          <ul className="mcp-defs">
            {RESOURCES.map(([uri, about]) => (
              <li key={uri}>
                <code>{uri}</code>
                <span>{about}</span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="mcp-discovery">
          <h2 id="mcp-discovery">Discovery and data</h2>
          <div className="guide-links">
            <a href="/.well-known/mcp/server-card.json">Server card</a>
            <a href="/llms.txt">llms.txt</a>
            <a href="/skills/founder-prism/SKILL.md">Agent skill</a>
            <a href="/data/catalog.json" download>Full catalog (JSON)</a>
            <a href="https://github.com/enzo-prism/founder-prism/blob/main/server.json">
              server.json <ArrowUpRight size={13} />
            </a>
            <a href="https://github.com/enzo-prism/founder-prism">
              Source <ArrowUpRight size={13} />
            </a>
          </div>
        </section>
      </main>
    </>
  );
}
