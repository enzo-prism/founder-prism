import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowUpRight, CornerDownLeft, Download, LoaderCircle, Play, X } from "lucide-react";
import { MobileNavigation } from "../MobileNavigation";
import PrismMark from "../PrismMark";
import { CopyBlock } from "../CopyBlock";
import { portraitCredits } from "../portraitCredits";
import { ConnectPicker } from "./ConnectPicker";
import {
  rpc,
  type Advice,
  type ComparedFounder,
  type PromptInfo,
  type RpcExchange,
  type ShownClip,
  type ToolInfo,
} from "./rpc";
import { track } from "../analytics";
import "./McpPage.css";

const SAMPLES = [
  "How do I hire my first engineers?",
  "Competing with a much bigger company",
  "Raising money from investors",
  "Dealing with failure",
];
const COMPARE_SAMPLES = [
  { subject: "product focus", founders: ["Brian Chesky", "Steve Jobs"] },
  { subject: "building wealth", founders: ["Naval Ravikant", "Alex Hormozi"] },
  { subject: "hiring", founders: ["Mark Zuckerberg", "Jeff Bezos"] },
];
const RESOURCES = [
  ["founder-prism://archive/overview", "Coverage, topics, guidance and bulk downloads"],
  ["founder-prism://topics/{topic}", "Each of the 13 topics with its most useful clips"],
  ["founder-prism://founders/{name}", "One founder's profile and best clips"],
  ["founder-prism://clips/{id}/transcript", "A clip's full timestamped transcript"],
  ["ui://founder-prism/clip-player.html", "The show_clip player: video from the cited second with captions, clickable transcript and quote copy"],
];

// Transcript cues carry speaker labels; the card shows who is speaking separately.
function spoken(text: string, people: string[]) {
  let out = text.replace(/(Speaker [A-Z] \(unidentified\)|Unassigned speaker):\s/g, "");
  for (const person of people) out = out.replaceAll(person + ": ", "");
  return out.trim();
}

const clock = (s: number) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");

const skillCommand = (folder: string) =>
  `mkdir -p ${folder}/founder-prism && curl -fsSL ${location.origin}/skills/founder-prism/SKILL.md -o ${folder}/founder-prism/SKILL.md`;

type Status = { state: "checking" } | { state: "live"; version: string; tools: number } | { state: "down" };

export default function McpPage() {
  const endpoint = location.origin + "/mcp";
  const [status, setStatus] = useState<Status>({ state: "checking" });
  const [tools, setTools] = useState<ToolInfo[]>([]);
  const [prompts, setPrompts] = useState<PromptInfo[]>([]);
  const [mode, setMode] = useState<"advice" | "compare">("advice");
  const [question, setQuestion] = useState(SAMPLES[0]);
  const [compareFoundersText, setCompareFoundersText] = useState("Brian Chesky, Steve Jobs");
  const [matchTier, setMatchTier] = useState<string | null>(null);
  const [answer, setAnswer] = useState<Advice[] | null>(null);
  const [compared, setCompared] = useState<ComparedFounder[] | null>(null);
  const [preview, setPreview] = useState<ShownClip | null>(null);
  const [previewLoading, setPreviewLoading] = useState("");
  const [exchange, setExchange] = useState<RpcExchange | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const activeRequest = useRef<AbortController | null>(null);
  const results = useRef<HTMLDivElement>(null);
  const previewVideo = useRef<HTMLVideoElement>(null);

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

  useEffect(() => () => activeRequest.current?.abort(), []);

  function resetResults() {
    activeRequest.current?.abort();
    setAnswer(null);
    setCompared(null);
    setPreview(null);
    setPreviewLoading("");
    setMatchTier(null);
    setExchange(null);
    setError("");
    setRunning(false);
  }

  function startRequest() {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    return controller.signal;
  }

  async function runAdvice(text = question, event?: FormEvent) {
    event?.preventDefault();
    const q = text.trim();
    if (q.length < 2 || running) return;
    setQuestion(q);
    resetResults();
    const signal = startRequest();
    setRunning(true);
    track("mcp_try", { sample: SAMPLES.includes(q) ? "preset" : "custom" });
    try {
      const { result, exchange } = await rpc<{
        structuredContent?: { match?: string; items: Advice[] };
        isError?: boolean;
        content?: { text: string }[];
      }>("tools/call", { name: "find_advice", arguments: { question: q, limit: 4, context: 0 } }, signal);
      if (signal.aborted) return;
      if (result.isError) throw Error(result.content?.[0]?.text ?? "The tool returned an error.");
      setMatchTier(result.structuredContent?.match ?? null);
      setAnswer(result.structuredContent?.items ?? []);
      setExchange(exchange);
      requestAnimationFrame(() => results.current?.focus({ preventScroll: true }));
    } catch (err) {
      if (!signal.aborted) setError(err instanceof Error ? err.message : "The request failed.");
    } finally {
      if (!signal.aborted) setRunning(false);
    }
  }

  async function runCompare(subjectText = question, foundersRaw = compareFoundersText, event?: FormEvent) {
    event?.preventDefault();
    const subject = subjectText.trim();
    if (subject.length < 2 || running) return;
    const names = foundersRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    setQuestion(subject);
    setCompareFoundersText(foundersRaw);
    resetResults();
    if (names.length === 1 || names.length > 5) {
      setError("Enter 2–5 founders or companies, or leave the field empty for an automatic comparison.");
      return;
    }
    const signal = startRequest();
    setRunning(true);
    track("mcp_try", { sample: "compare" });
    try {
      const { result, exchange } = await rpc<{
        structuredContent?: { match?: string; founders: ComparedFounder[] };
        isError?: boolean;
        content?: { text: string }[];
      }>("tools/call", {
        name: "compare_founders",
        arguments: {
          subject,
          ...(names.length && { founders: names }),
          clipsPerFounder: 2,
          context: 0,
        },
      }, signal);
      if (signal.aborted) return;
      if (result.isError) throw Error(result.content?.[0]?.text ?? "The tool returned an error.");
      setMatchTier(result.structuredContent?.match ?? null);
      setCompared(result.structuredContent?.founders ?? []);
      setExchange(exchange);
      requestAnimationFrame(() => results.current?.focus({ preventScroll: true }));
    } catch (err) {
      if (!signal.aborted) setError(err instanceof Error ? err.message : "The request failed.");
    } finally {
      if (!signal.aborted) setRunning(false);
    }
  }

  async function openShowClip(id: string, at = 0) {
    const signal = startRequest();
    setPreviewLoading(id);
    setPreview(null);
    setError("");
    try {
      const { result } = await rpc<{ structuredContent?: ShownClip; isError?: boolean }>(
        "tools/call",
        { name: "show_clip", arguments: { id, at } },
        signal,
      );
      if (signal.aborted) return;
      if (result.isError || !result.structuredContent) throw Error("Clip unavailable");
      setPreview(result.structuredContent);
    } catch {
      if (!signal.aborted) setError("Couldn’t load this clip. Select Preview MCP App to try again.");
    } finally {
      if (!signal.aborted) setPreviewLoading("");
    }
  }

  const renderCard = (item: Advice) => {
    const portrait = portraitCredits.get(item.people[0] ?? "")?.image;
    return (
      <article key={item.id} className="mcp-answer">
        <div className="mcp-answer-head">
          {portrait ? <img src={portrait} alt="" loading="lazy" /> : <span className="mcp-face" />}
          <div>
            <strong>{item.people.join(" & ") || "Unattributed"}</strong>
            {item.company && <span>{item.company}</span>}
          </div>
          {item.relevance && (
            <span className="mcp-rel" data-tier={item.relevance}>
              {item.relevance}
            </span>
          )}
        </div>
        <h3>{item.lesson}</h3>
        {item.passage && <blockquote>“{spoken(item.passage, item.people)}”</blockquote>}
        <div className="mcp-card-foot">
          {item.watchAt && (
            <a className="mcp-watch" href={new URL(item.watchAt).pathname + new URL(item.watchAt).search}>
              <Play size={12} /> Watch at {item.at}
            </a>
          )}
          <button
            type="button"
            className="mcp-preview-btn"
            disabled={previewLoading === item.id}
            onClick={() => openShowClip(item.id, item.secondsIntoClip ?? 0)}
          >
            {previewLoading === item.id ? "Loading…" : "Preview MCP App"}
          </button>
        </div>
      </article>
    );
  };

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
          Founder Prism MCP server &amp; API<span aria-hidden="true" className="heading-period">.</span>
        </h1>
        <p className="mcp-lead">
          Give any AI agent the founders’ exact words. Ask in plain language or
          compare founders directly, and get verbatim passages with a link to
          the second each was said.
        </p>

        <section className="mcp-endpoint" aria-labelledby="mcp-url">
          <h2 id="mcp-url">Server URL</h2>
          <CopyBlock text={endpoint} label="server URL" />
          <ul className="mcp-facts">
            <li>Streamable HTTP</li>
            <li>No key or sign-in</li>
            <li>Read-only</li>
            <li>
              <a
                href="https://registry.modelcontextprotocol.io/v0/servers?search=app.founderprism"
                title="Inspect the official MCP Registry JSON entry"
              >
                Official MCP Registry (app.founderprism) <ArrowUpRight size={12} />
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
          <div className="mcp-mode-tabs" role="tablist" aria-label="Playground tool">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "advice"}
              onClick={() => {
                if (mode === "advice") return;
                resetResults();
                setMode("advice");
                setQuestion(SAMPLES[0]);
              }}
            >
              Ask founders (<code>find_advice</code>)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "compare"}
              onClick={() => {
                if (mode === "compare") return;
                resetResults();
                setMode("compare");
                setQuestion(COMPARE_SAMPLES[0].subject);
                setCompareFoundersText(COMPARE_SAMPLES[0].founders.join(", "));
              }}
            >
              Compare founders (<code>compare_founders</code>)
            </button>
          </div>
          <p>
            {mode === "advice"
              ? <>This calls <code>find_advice</code> on the real server, exactly as your agent would.</>
              : <>This calls <code>compare_founders</code> to contrast 2–5 founders (names or companies like Airbnb) in one call.</>}
          </p>
          <form
            className="mcp-try"
            onSubmit={(event) =>
              mode === "advice"
                ? runAdvice(question, event)
                : runCompare(question, compareFoundersText, event)
            }
          >
            <label className="sr-only" htmlFor="mcp-question">
              {mode === "advice" ? "Question for the founders" : "Subject to compare"}
            </label>
            <input
              id="mcp-question"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder={mode === "advice" ? "Ask a startup question" : "Subject (e.g. product focus)"}
              maxLength={400}
              autoComplete="off"
              enterKeyHint="go"
            />
            {mode === "compare" && (
              <>
                <label className="sr-only" htmlFor="mcp-founders">Founders to compare</label>
                <input
                  id="mcp-founders"
                  value={compareFoundersText}
                  onChange={(event) => setCompareFoundersText(event.target.value)}
                  placeholder="Founders or companies (comma separated)"
                  maxLength={240}
                  autoComplete="off"
                />
              </>
            )}
            <button type="submit" disabled={running}>
              {running ? <LoaderCircle size={16} className="mcp-spin" /> : <Play size={15} />}
              {mode === "advice" ? "Ask" : "Compare"}
            </button>
          </form>
          <div className="mcp-samples">
            {mode === "advice"
              ? SAMPLES.map((sample) => (
                  <button key={sample} type="button" onClick={() => runAdvice(sample)} disabled={running}>
                    {sample}
                  </button>
                ))
              : COMPARE_SAMPLES.map((sample) => (
                  <button
                    key={sample.subject}
                    type="button"
                    onClick={() => runCompare(sample.subject, sample.founders.join(", "))}
                    disabled={running}
                  >
                    {sample.founders.join(" vs ")} on {sample.subject}
                  </button>
                ))}
          </div>
          {error && <p className="mcp-error" role="alert">{error}</p>}
          {preview && (
            <div className="mcp-app-preview" aria-label="show_clip MCP App preview">
              <div className="mcp-app-preview-head">
                <span>
                  <code>show_clip</code> MCP App preview — {preview.title}
                </span>
                <button type="button" onClick={() => setPreview(null)} aria-label="Close preview">
                  <X size={16} />
                </button>
              </div>
              <div className="mcp-app-preview-body">
                <video
                  ref={previewVideo}
                  src={preview.video}
                  poster={preview.poster ?? undefined}
                  controls
                  playsInline
                  crossOrigin="anonymous"
                  onLoadedMetadata={(e) => {
                    if (preview.at > 0) e.currentTarget.currentTime = preview.at;
                  }}
                >
                  {preview.captions && (
                    <track kind="captions" src={preview.captions} srcLang="en" label="English" />
                  )}
                </video>
                <div className="mcp-app-cues">
                  {preview.cues.map((cue, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        if (previewVideo.current) {
                          previewVideo.current.currentTime = cue.t;
                          void previewVideo.current.play().catch(() => {});
                        }
                      }}
                    >
                      <time>{clock(cue.t)}</time>
                      <span>{cue.text}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
          {(answer || compared) && (
            <div className="mcp-results" ref={results} tabIndex={-1} aria-label="Answers" data-running={running || undefined}>
              {matchTier && (
                <div className="mcp-match-bar" data-match={matchTier}>
                  <span>
                    Archive coverage: <strong>{matchTier}</strong>
                  </span>
                  {matchTier === "weak" && (
                    <small>Agents are instructed to tell users the archive has little on this topic.</small>
                  )}
                </div>
              )}
              {answer && answer.length === 0 && <p>No clips matched. Try other words.</p>}
              {answer && answer.map(renderCard)}
              {compared &&
                compared.map((group) => (
                  <div key={group.founder} className="mcp-compare-group">
                    <h3 className="mcp-compare-title">
                      {group.founder}
                      {group.company && <span> · {group.company}</span>}
                    </h3>
                    <div className="mcp-compare-cards">{group.clips.map(renderCard)}</div>
                  </div>
                ))}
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
          {!answer && !compared && !running && (
            <p className="mcp-hint">
              <CornerDownLeft size={13} /> Pick a question or write your own.
            </p>
          )}
        </section>

        <section aria-labelledby="mcp-tools">
          <h2 id="mcp-tools">Tools</h2>
          <p>Read live from the server. Every tool is read-only and declares a typed output schema.</p>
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
            <a href="/llms-topics.txt">Topic index</a>
            <a href="/skills/founder-prism/SKILL.md">Agent skill</a>
            <a href="/data/catalog.json" download>Full catalog (JSON)</a>
            <a href="https://github.com/enzo-prism/founder-prism/blob/main/server.json">
              server.json <ArrowUpRight size={13} />
            </a>
            <a href="https://github.com/enzo-prism/founder-prism">
              Source <ArrowUpRight size={13} />
            </a>
            <a href="/privacy">Privacy</a>
            <a href="/contact">Contact</a>
          </div>
        </section>
      </main>
    </>
  );
}
