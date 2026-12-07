import { useRef, useState } from "react";
import { Menu } from "@base-ui/react/menu";
import { ArrowUpRight, Check, ChevronDown, Copy, Plug, Sparkles } from "lucide-react";
import { clipMarkdown, clock, markdownUrl } from "../shared/clipMarkdown.mjs";
import { companies } from "./companyCredits";
import { track } from "./analytics";
import type { Clip, Cue } from "./types";
import "./AskAi.css";

// Chat apps that open with a question typed in. Each gets the clip's Markdown
// link rather than the transcript, which keeps the link short and lets the
// assistant read the full text with credits and timestamps.
const assistants = [
  { id: "claude", name: "Claude", open: (q: string) => "https://claude.ai/new?q=" + encodeURIComponent(q) },
  { id: "chatgpt", name: "ChatGPT", open: (q: string) => "https://chatgpt.com/?hints=search&q=" + encodeURIComponent(q) },
  { id: "perplexity", name: "Perplexity", open: (q: string) => "https://www.perplexity.ai/search?q=" + encodeURIComponent(q) },
  { id: "grok", name: "Grok", open: (q: string) => "https://grok.com/?q=" + encodeURIComponent(q) },
];

const companyOf = (name: string) => companies.get(name)?.company;

export function AskAi({
  clip,
  title,
  cues,
  currentTime,
}: {
  clip: Clip;
  title: string;
  cues: Cue[] | null;
  currentTime: () => number;
}) {
  const [at, setAt] = useState(0);
  const [note, setNote] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const base = location.origin;
  const people = clip.people.join(" & ");
  const question =
    "Read " +
    markdownUrl(base, clip.id, at) +
    " (a Founder Prism clip" +
    (people ? " of " + people : "") +
    ': "' +
    title +
    '"' +
    (at >= 1 ? ", starting at " + clock(at) : "") +
    "). Summarize the advice with short quotes and their times, then help me apply it to my own situation.";

  function flash(text: string) {
    setNote(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNote(""), 2200);
  }

  async function copy() {
    const build = (segments: Cue[]) =>
      clipMarkdown({ clip, title, cues: segments, base, at, companyOf });
    try {
      if (cues) await navigator.clipboard.writeText(build(cues));
      else {
        // Safari keeps the click's permission only for a clipboard write that
        // starts now, so the transcript is fetched inside the write.
        const text = fetch("/transcripts/" + clip.id + ".json")
          .then((r) => r.json() as Promise<{ segments: Cue[] }>)
          .then((body) => new Blob([build(body.segments ?? [])], { type: "text/plain" }));
        await navigator.clipboard.write([new ClipboardItem({ "text/plain": text })]);
      }
      flash("Copied for AI");
      track("copy_for_ai", { clip_id: clip.id });
    } catch {
      flash("Couldn't copy");
    }
  }

  return (
    <Menu.Root
      onOpenChange={(open) => {
        if (open) setAt(Math.floor(currentTime()));
      }}
    >
      <Menu.Trigger className="ask-ai" aria-label="Use this clip with AI">
        {note ? <Check size={16} /> : <Sparkles size={16} />}
        <span aria-live="polite">{note || "Ask AI"}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner className="clip-menu-positioner" side="bottom" align="start" sideOffset={8} collisionPadding={12}>
          <Menu.Popup className="ai-menu">
            <Menu.Item className="ai-menu-item" onClick={copy}>
              <Copy size={16} aria-hidden="true" />
              <span>
                <strong>Copy for AI</strong>
                <small>Transcript, credits and links as Markdown</small>
              </span>
            </Menu.Item>
            <Menu.Group>
              <Menu.GroupLabel className="ai-menu-label">
                Ask about this clip{at >= 1 ? " from " + clock(at) : ""} in
              </Menu.GroupLabel>
              {assistants.map((assistant) => (
                <Menu.LinkItem
                  key={assistant.id}
                  className="ai-menu-item"
                  href={assistant.open(question)}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => track("open_in_ai", { target: assistant.id, clip_id: clip.id })}
                >
                  <span className="ai-menu-name">{assistant.name}</span>
                  <ArrowUpRight size={15} aria-hidden="true" />
                </Menu.LinkItem>
              ))}
            </Menu.Group>
            <Menu.Group>
              <Menu.GroupLabel className="ai-menu-label">
                Search all 1,364 clips automatically
              </Menu.GroupLabel>
              <Menu.LinkItem
                className="ai-menu-item ai-menu-mcp"
                href="/mcp#connect"
                onClick={() => track("mcp_install", { client: "ask_ai_upsell" })}
              >
                <Plug size={15} aria-hidden="true" />
                <span>
                  <strong>Connect free MCP</strong>
                  <small>No API key · works in Claude, Cursor, Codex &amp; more</small>
                </span>
              </Menu.LinkItem>
            </Menu.Group>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
