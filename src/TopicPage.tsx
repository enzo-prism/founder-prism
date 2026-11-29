import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, Check, Copy, FileText, Sparkles } from "lucide-react";
import { MobileNavigation } from "./MobileNavigation";
import PrismMark from "./PrismMark";
import { Card } from "./library/Card";
import { ClipDialog, type PlaybackIntent } from "./ClipDialog";
import {
  inTopic,
  loadTopics,
  rank,
  type Topic,
  type TopicData,
  type TopicId,
} from "./library/topics";
import { rememberWatched } from "./library/watched";
import { slugify } from "../shared/slug.mjs";
import { track } from "./analytics";
import type { Clip } from "./types";

export default function TopicPage({ topicId }: { topicId: string }) {
  const [topic, setTopic] = useState<Topic | null>(null);
  const [missing, setMissing] = useState(false);
  const [clips, setClips] = useState<Clip[]>([]);
  const [topicData, setTopicData] = useState<TopicData | null>(null);
  const [activeId, setActiveId] = useState<string | null>(
    () => new URLSearchParams(location.search).get("clip"),
  );
  const [intent, setIntent] = useState<PlaybackIntent | null>(null);
  const [copied, setCopied] = useState(false);
  const expandPlayer = useRef<() => boolean>(() => false);

  useEffect(() => {
    Promise.all([
      loadTopics(),
      fetch("/data/library.json").then((r) => r.json() as Promise<Clip[]>),
    ])
      .then(([topics, library]) => {
        const found = topics.topics.find((t) => t.id === topicId);
        if (!found) {
          setMissing(true);
          return;
        }
        setTopicData(topics);
        setTopic(found);
        const matching = library.filter((c) => inTopic(c, found.id));
        setClips(rank(matching, found.id));
        document.title = `${found.title} — Founder Prism`;
      })
      .catch(() => setMissing(true));
  }, [topicId]);

  const topFounders = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of clips)
      for (const name of c.people)
        if (name !== "Enzo Sison") counts.set(name, (counts.get(name) ?? 0) + 1);
    return [...counts]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, count]) => ({ name, slug: slugify(name), count }));
  }, [clips]);

  const activeClip = clips.find((c) => c.id === activeId) ?? null;

  function openClip(id: string, at = 0) {
    rememberWatched(id, at);
    setIntent({ id, start: performance.now(), at, from: "library" });
    setActiveId(id);
    const url = new URL(location.href);
    url.searchParams.set("clip", id);
    if (at > 0) url.searchParams.set("t", String(Math.floor(at)));
    else url.searchParams.delete("t");
    history.pushState({ fromCard: true }, "", url);
  }

  function closeClip() {
    setActiveId(null);
    const url = new URL(location.href);
    url.searchParams.delete("clip");
    url.searchParams.delete("t");
    history.replaceState(null, "", url);
  }

  const aiPrompt = topic
    ? `Use Founder Prism (https://founderprism.app/topics-${topic.id}.md or MCP find_advice with topic "${topic.id}") to synthesize the sharpest founder lessons on "${topic.title}". Group into 4 principles with verbatim quotes, note any disagreements, and cite each timestamped watch link.`
    : "";

  async function copyPrompt() {
    if (!aiPrompt) return;
    try {
      await navigator.clipboard.writeText(aiPrompt);
      setCopied(true);
      track("copy_for_ai", { topic: topic?.id });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  }

  return (
    <>
      <MobileNavigation current="library" />
      <header className="site-header">
        <div className="topbar">
          <a className="brand" href="/">
            <PrismMark /> Founder Prism.
          </a>
          <a className="agent-link" href="/#library">
            <ArrowLeft size={15} /> Library
          </a>
        </div>
      </header>
      <main className="entity-page">
        {missing ? (
          <div className="empty">
            <h1>Topic not found</h1>
            <p>
              <a href="/#library">Browse all topics</a>
            </p>
          </div>
        ) : !topic || !topicData ? (
          <div className="empty" role="status">
            Loading topic…
          </div>
        ) : (
          <>
            <header className="entity-head">
              <h1>
                {topic.title}
                <span className="heading-period">.</span>
              </h1>
              <p className="entity-meta">
                {topic.note} · {clips.length} clips
              </p>

              <div className="entity-ai-bar">
                <a
                  className="entity-ai-primary"
                  href={"https://claude.ai/new?q=" + encodeURIComponent(aiPrompt)}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => track("open_in_ai", { target: "claude", topic: topic.id })}
                >
                  <Sparkles size={15} /> Research in Claude <ArrowUpRight size={14} />
                </a>
                <button type="button" className="entity-ai-secondary" onClick={copyPrompt}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? "Prompt copied" : "Copy AI prompt"}
                </button>
                <a className="entity-ai-secondary" href={"/topics-" + topic.id + ".md"}>
                  <FileText size={14} /> Markdown index
                </a>
              </div>

              {topFounders.length > 0 && (
                <div className="entity-topics" aria-label="Top founders on this topic">
                  {topFounders.map((f) => (
                    <a key={f.slug} href={"/founders/" + f.slug}>
                      {f.name} <span>{f.count}</span>
                    </a>
                  ))}
                </div>
              )}
            </header>

            <section aria-label={topic.title + " clips"}>
              <div className="grid-clips">
                {clips.map((clip) => (
                  <Card
                    key={clip.id}
                    c={clip}
                    curated={false}
                    open={() => openClip(clip.id)}
                  />
                ))}
              </div>
            </section>
          </>
        )}
      </main>
      {activeClip && (
        <ClipDialog
          key={activeClip.id}
          standby={false}
          clip={activeClip}
          intent={intent?.id === activeClip.id ? intent : null}
          expandPlayer={expandPlayer}
          close={closeClip}
          founder={(name) => {
            location.href = "/founders/" + slugify(name);
          }}
          onSelectTopic={(id: TopicId) => {
            location.href = "/topics/" + id;
          }}
          related={clips.filter((c) => c.id !== activeClip.id).slice(0, 6)}
          openRelated={(id) => openClip(id)}
        />
      )}
    </>
  );
}
