import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, Check, Copy, Play, Sparkles } from "lucide-react";
import { MobileNavigation } from "./MobileNavigation";
import PrismMark from "./PrismMark";
import { Card } from "./library/Card";
import { ClipDialog, type PlaybackIntent } from "./ClipDialog";
import { loadTopics, rank, topicsFor, type TopicData, type TopicId } from "./library/topics";
import { rememberWatched } from "./library/watched";
import { portraitCredits } from "./portraitCredits";
import { track } from "./analytics";
import type { Clip } from "./types";

type Person = {
  name: string;
  slug: string;
  clips: number;
  previewClipId: string | null;
  companies: { company: string; source: string }[];
  netWorth: { usd: number; asOf: string; source: string } | null;
};

type Quote = {
  founder: string;
  clipId: string;
  text: string;
  at: number;
  url: string;
};

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 2,
});

export default function FounderPage({ slug }: { slug: string }) {
  const [person, setPerson] = useState<Person | null>(null);
  const [missing, setMissing] = useState(false);
  const [clips, setClips] = useState<Clip[]>([]);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [topicData, setTopicData] = useState<TopicData | null>(null);
  const [activeId, setActiveId] = useState<string | null>(
    () => new URLSearchParams(location.search).get("clip"),
  );
  const [intent, setIntent] = useState<PlaybackIntent | null>(null);
  const [copied, setCopied] = useState(false);
  const expandPlayer = useRef<() => boolean>(() => false);

  useEffect(() => {
    Promise.all([
      fetch("/data/founders.json").then((r) => r.json() as Promise<Person[]>),
      fetch("/data/library.json").then((r) => r.json() as Promise<Clip[]>),
      fetch("/data/quotes.json").then((r) => r.json() as Promise<Quote[]>),
      loadTopics().catch(() => ({ topics: [], clips: {} })),
    ])
      .then(([people, library, quotes, topics]) => {
        const found = people.find((p) => p.slug === slug);
        if (!found) {
          setMissing(true);
          return;
        }
        setPerson(found);
        setTopicData(topics);
        setClips(library.filter((c) => c.people.includes(found.name)));
        setQuote(quotes.find((q) => q.founder === found.name) ?? null);
        document.title = `${found.name}${found.companies[0] ? ` (${found.companies[0].company})` : ""} — Founder Prism`;
      })
      .catch(() => setMissing(true));
  }, [slug]);

  const ranked = useMemo(() => (topicData ? rank(clips) : clips), [clips, topicData]);
  const topTopics = useMemo(() => {
    if (!topicData) return [];
    const counts = new Map<TopicId, number>();
    for (const c of clips) {
      const m = topicsFor(c.id);
      if (m && m.s >= 1)
        for (const t of m.t) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    return [...counts]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([id, count]) => ({
        id,
        count,
        label: topicData.topics.find((t) => t.id === id)?.label ?? id,
      }));
  }, [clips, topicData]);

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

  const playbookPrompt = person
    ? `Use Founder Prism (https://founderprism.app/founders/${person.slug} or MCP tool get_founder("${person.name}")) to build ${person.name}'s operating playbook. Extract 5–7 core principles with verbatim quotes and timestamped links, then help me apply them to my company.`
    : "";

  async function copyPlaybookPrompt() {
    if (!playbookPrompt) return;
    try {
      await navigator.clipboard.writeText(playbookPrompt);
      setCopied(true);
      track("copy_for_ai", { founder: person?.name });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  }

  const portrait = person ? portraitCredits.get(person.name)?.image : undefined;

  return (
    <>
      <MobileNavigation current="founders" />
      <header className="site-header">
        <div className="topbar">
          <a className="brand" href="/">
            <PrismMark /> Founder Prism.
          </a>
          <a className="agent-link" href="/founders">
            <ArrowLeft size={15} /> All founders
          </a>
        </div>
      </header>
      <main className="entity-page">
        {missing ? (
          <div className="empty">
            <h1>Founder not found</h1>
            <p>
              <a href="/founders">Browse the Founders directory</a>
            </p>
          </div>
        ) : !person ? (
          <div className="empty" role="status">
            Loading founder profile…
          </div>
        ) : (
          <>
            <header className="entity-head">
              <div className="entity-identity">
                {portrait ? (
                  <img className="entity-portrait" src={portrait} alt={person.name} />
                ) : (
                  <span className="entity-initial" aria-hidden="true">
                    {person.name[0]}
                  </span>
                )}
                <div>
                  <h1>
                    {person.name}
                    <span className="heading-period">.</span>
                  </h1>
                  <p className="entity-meta">
                    {person.companies.map((c, i) => (
                      <span key={c.company}>
                        {i > 0 && " · "}
                        <a href={c.source} target="_blank" rel="noreferrer">
                          {c.company}
                        </a>
                      </span>
                    ))}
                    {person.netWorth && (
                      <>
                        {person.companies.length > 0 && " · "}
                        <a href={person.netWorth.source} target="_blank" rel="noreferrer">
                          Est. {money.format(person.netWorth.usd)}
                        </a>
                      </>
                    )}
                    {" · "}
                    {person.clips} {person.clips === 1 ? "clip" : "clips"}
                  </p>
                </div>
              </div>

              <div className="entity-ai-bar">
                <a
                  className="entity-ai-primary"
                  href={"https://claude.ai/new?q=" + encodeURIComponent(playbookPrompt)}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => track("open_in_ai", { target: "claude", founder: person.name })}
                >
                  <Sparkles size={15} /> Build {person.name.split(" ")[0]}’s playbook in Claude{" "}
                  <ArrowUpRight size={14} />
                </a>
                <button type="button" className="entity-ai-secondary" onClick={copyPlaybookPrompt}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? "Prompt copied" : "Copy AI prompt"}
                </button>
                <a className="entity-ai-secondary" href="/mcp#connect">
                  Connect free MCP
                </a>
              </div>

              {topTopics.length > 0 && (
                <div className="entity-topics" aria-label="Top topics">
                  {topTopics.map((t) => (
                    <a key={t.id} href={"/topics/" + t.id}>
                      {t.label} <span>{t.count}</span>
                    </a>
                  ))}
                </div>
              )}

              {quote && (
                <figure className="entity-quote">
                  <blockquote>“{quote.text}”</blockquote>
                  <button type="button" onClick={() => openClip(quote.clipId, quote.at)}>
                    <Play size={12} fill="currentColor" /> Watch this moment
                  </button>
                </figure>
              )}
            </header>

            <section aria-label={person.name + " clips"}>
              <div className="grid-clips">
                {ranked.map((clip) => (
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
            location.href = "/?founder=" + encodeURIComponent(name) + "#library";
          }}
          onSelectTopic={(id) => {
            location.href = "/topics/" + id;
          }}
          related={ranked.filter((c) => c.id !== activeClip.id).slice(0, 6)}
          openRelated={(id) => openClip(id)}
        />
      )}
    </>
  );
}
