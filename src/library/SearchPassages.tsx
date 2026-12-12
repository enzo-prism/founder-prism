import { useEffect, useId, useState } from "react";
import { ArrowUpRight, Bookmark, Check, Copy, Play, Sparkles } from "lucide-react";
import { onMomentsChange, readMoments, toggleMoment } from "./moments";
import { track } from "../analytics";

export type SearchAdvice = {
  id: string;
  lesson: string;
  people: string[];
  company: string | null;
  relevance: "strong" | "related" | "weak" | null;
  at: string;
  t: number;
  passage: string;
  attribution?: string;
  review?: string;
  watchAt: string;
};

function watchLink(item: SearchAdvice) {
  return `/?clip=${encodeURIComponent(item.id)}&t=${item.t}`;
}

function clipCredit(item: SearchAdvice) {
  return item.people.join(" & ") || "Unattributed clip";
}

function PassageText({ text, lesson }: { text: string; lesson: string }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const words = text.split(/\s+/);
  const long = words.length > 45;
  return (
    <div className="passage-text">
      <blockquote id={id}>{long && !expanded ? words.slice(0, 36).join(" ") + "…" : text}</blockquote>
      {long && (
        <button type="button" aria-label={(expanded ? "Show less" : "Read full passage") + " · " + lesson} aria-controls={id} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? "Show less" : "Read full passage"}
        </button>
      )}
    </div>
  );
}

export function SearchPassages({ question, match, items, play, decisionId, guidance }: {
  guidance?: { question: string; test: string };
  question: string;
  decisionId?: string;
  match?: string;
  items: SearchAdvice[];
  play: (id: string, t: number) => void;
}) {
  const [moments, setMoments] = useState(readMoments);
  const [copyState, setCopyState] = useState<"ready" | "copied" | "failed">("ready");
  useEffect(() => onMomentsChange(() => setMoments(readMoments())), []);
  useEffect(() => {
    if (copyState === "ready") return;
    const timer = setTimeout(() => setCopyState("ready"), 2500);
    return () => clearTimeout(timer);
  }, [copyState]);

  async function copyPassages() {
    const sections = items.map((item) => [
      `## ${item.lesson}`,
      `Clip credit: ${clipCredit(item)}`,
      item.attribution ?? "Check speaker in source",
      item.review ?? "Transcript review unavailable",
      `> ${item.passage}`,
      `[Watch at ${item.at}](${location.origin}${watchLink(item)})`,
    ].join("\n"));
    try {
      await navigator.clipboard.writeText([
        `# ${question}`,
        ...(guidance ? [guidance.question, "Editorial suggestion · " + guidance.test] : []),
        ...sections,
        "Synthesize these passages, preserve speaker uncertainty, and cite each timestamp.",
      ].join("\n\n"));
      setCopyState("copied");
      track("copy_for_ai", { item: "search_strip" });
    } catch {
      setCopyState("failed");
    }
  }

  const prompt = [
    `Use these Founder Prism transcripts to answer “${question}”.`,
    ...items.map((item) => `${location.origin}/clips/${item.id}.md?t=${item.t}`),
    "Cite exact quotes with timestamps. Keep the clip credits distinct from speaker attribution.",
  ].join("\n");

  return (
    <section className="ask-strip" aria-label="Founder answers">
      <div className="ask-strip-head">
        <div>
          <span className="ask-strip-kicker">{match === "partial" ? "Related passages" : "From the transcripts"}</span>
          <h3>{question}</h3>
        </div>
        <div className="ask-strip-actions">
          {decisionId && <a href={"/decisions/" + decisionId}>Read decision brief <ArrowUpRight size={13}/></a>}
          <button type="button" onClick={copyPassages} aria-live="polite">
            {copyState === "copied" ? <Check size={13} /> : <Copy size={13} />}
            {copyState === "copied" ? "Copied for AI" : copyState === "failed" ? "Copy failed · retry" : "Copy all for AI"}
          </button>
          <a href={"https://claude.ai/new?q=" + encodeURIComponent(prompt)} target="_blank" rel="noreferrer"
            onClick={() => track("open_in_ai", { target: "claude", item: "search_strip" })}>
            <Sparkles size={13} /> Ask Claude <ArrowUpRight size={13} />
          </a>
        </div>
      </div>
      {guidance && <aside className="ask-guidance">
        <strong>{guidance.question}</strong>
        <p>Editorial suggestion · {guidance.test}</p>
      </aside>}
      <div className="ask-strip-grid">
        {items.map((item) => {
          const saved = moments.some((m) => m.clipId === item.id && Math.floor(m.t) === Math.floor(item.t));
          return (
            <article className="ask-strip-card" key={item.id}>
              <div className="ask-strip-meta">
                <strong>Clip credit · {clipCredit(item)}</strong>
                {item.company && <span>{item.company}</span>}
              </div>
              <h4 className="ask-strip-lesson">{item.lesson}</h4>
              <small className="ask-speaker">{item.attribution ?? "Check speaker in source"}</small>
              <PassageText text={item.passage} lesson={item.lesson} />
              {item.review && <small className="ask-review">{item.review.split(" · ")[0]}</small>}
              <div className="passage-controls">
                <a className="ask-strip-play" href={watchLink(item)} onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  track("search_result_open", { item: "passage", match });
                  play(item.id, item.t);
                }}>
                  <Play size={11} fill="currentColor" /> Watch at {item.at}
                </a>
                <button type="button" aria-pressed={saved} aria-label={`Save passage: ${item.lesson}`}
                  onClick={() => {
                    const added = toggleMoment({
                      clipId: item.id, t: item.t, text: item.passage,
                      founder: "Clip credit · " + clipCredit(item), title: item.lesson,
                    });
                    if (added) track("passage_save", { clip_id: item.id, match });
                  }}>
                  {saved ? <Check size={13} /> : <Bookmark size={13} />} {saved ? "Saved" : "Save"}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
