import { flushSync } from "react-dom";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Film,
  Library,
  Plug,
  Sparkles,
  TrendingUp,
  Play,
  Search,
  X,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Hero from "./Hero";
import { MobileNavigation } from "./MobileNavigation";
import QuoteReel from "./QuoteReel";
import AgentSection from "./agents/AgentSection";
import Mark from "./PrismMark";
import { claimPrepared } from "./preparePlayback";
import { useSafariStandby } from "./useSafariStandby";
import { usesMobilePlayer } from "./mobilePlayer";
import { ClipDialog, type PlaybackIntent, type PreparedOpen } from "./ClipDialog";
import { CoverArt } from "./CoverArt";
import { Card } from "./library/Card";
import { Browse } from "./library/Browse";
import {
  loadTopics,
  rank,
  inTopic,
  topicsFor,
  type TopicData,
  type TopicId,
} from "./library/topics";
import { rememberWatched } from "./library/watched";
import type { Clip } from "./types";
import { matchesSource, mostViewedSource } from "../shared/popularity.mjs";
import { displayTitle, everyoneClips } from "./discovery";
import { companies } from "./companyCredits";
import { analyticsEnabled, requestConsentChoice, track } from "./analytics";
import "./App.css";

const number = (n: number) => n.toLocaleString("en-US");
const fold = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const highlights = [
  {
    id: "tt-7543693187366341919",
    title: "Winning your first customers",
    person: "Brian Chesky",
    company: "Co-founder of Airbnb",
    quote:
      "Focus on those hundred people and just build something they love so much that they tell everyone they know about it.",
  },
  {
    id: "tt-7697776333501336845",
    title: "Hiring for integrity",
    person: "Naval Ravikant",
    company: "Co-founder of AngelList",
    quote:
      "What I look for in people in business is intelligence, energy and integrity.",
  },
  {
    id: "tt-7656152788715572494",
    title: "Leading small teams",
    person: "Steve Jobs",
    company: "Co-founder of Apple",
    quote: "",
  },
];
type Hit = { t?: number; passage?: string; rank: number };
type SearchAdvice = {
  id: string;
  lesson: string;
  people: string[];
  company: string | null;
  relevance: "strong" | "related" | "weak" | null;
  at: string;
  t: number;
  passage: string;
  watchAt: string;
};
type HomeShelvesPayload = {
  totalClips: number;
  people: [string, number][];
  topicCounts: Record<string, number>;
  clips: Clip[];
};
const readParams = () => new URLSearchParams(window.location.search);
function navigate(
  params: URLSearchParams,
  replace = false,
  hash = "",
  fromCard = false,
  announce = true,
) {
  const s = params.toString();
  window.history[replace ? "replaceState" : "pushState"](
    fromCard ? { fromCard: true } : null,
    "",
    window.location.pathname + (s ? "?" + s : "") + hash,
  );
  if (announce) window.dispatchEvent(new Event("popstate"));
}
// On touch screens the founder filter opens the platform's own picker (the
// iOS wheel, Android's list) instead of a panel that summons the keyboard.
const touchPicker =
  typeof window !== "undefined" &&
  matchMedia("(hover: none) and (pointer: coarse)").matches;

export default function App() {
  const [initialClip] = useState<Clip | null>(() => {
    const json = document.getElementById("initial-clip")?.textContent;
    return json ? JSON.parse(json) : null;
  });
  const [playIntent, setPlayIntent] = useState<PlaybackIntent | null>(null);
  useEffect(() => {
    const url = playIntent?.prepared;
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [playIntent?.prepared]);
  const [data, setData] = useState<Clip[]>([]);
  const [fullLoaded, setFullLoaded] = useState(false);
  const [shelfMeta, setShelfMeta] = useState<{
    totalClips: number;
    people: [string, number][];
    topicCounts: Record<string, number>;
  } | null>(null);
  const fullPromise = useRef<Promise<void> | null>(null);
  const [failed, setFailed] = useState(false);
  const [copiedSearchAi, setCopiedSearchAi] = useState(false);
  const [params, setParams] = useState(readParams);
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [showPeople, setShowPeople] = useState(
    params.get("view") === "founders" && !touchPicker,
  );
  const [nameFilter, setNameFilter] = useState("");
  const [page, setPage] = useState(1);
  const [slide, setSlide] = useState(0);
  const initialFocus = useRef<HTMLElement | null>(null);
  const expandPlayer = useRef<((prepared?: PreparedOpen) => boolean) | null>(null);
  const openerScroll = useRef(0);
  const section = useRef<HTMLElement>(null);
  const swipe = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const directoryToggle = useRef<HTMLButtonElement>(null);
  const directoryInput = useRef<HTMLInputElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const startInLibrary = useRef(
    location.hash === "#library" ||
      location.hash === "#search" ||
      ["founder", "q", "category", "platform", "topic"].some((key) =>
        readParams().has(key),
      ),
  );
  useEffect(() => {
    if (
      data.length &&
      (startInLibrary.current || location.hash === "#library")
    ) {
      startInLibrary.current = false;
      section.current?.scrollIntoView({ block: "start", behavior: "instant" });
      if (location.hash === "#search")
        searchInput.current?.focus({ preventScroll: true });
    }
  }, [data]);
  // Phones reach the library before the section about AI agents.
  const [phone, setPhone] = useState(
    () => matchMedia("(max-width: 670px)").matches,
  );
  useEffect(() => {
    const query = matchMedia("(max-width: 670px)");
    const update = () => setPhone(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (showPeople) directoryInput.current?.focus({ preventScroll: true });
  }, [showPeople, data.length]);
  const selected = params.get("founder") || "";
  const popular = params.get("category") === "popular";
  const platform = params.get("platform") || "";
  const query = useDeferredValue(fold(search.trim()));
  // Transcripts are searched on the server with the same ranking agents get.
  // Until its answer arrives, names, companies and titles match instantly.
  const searchParams = new URLSearchParams({ q: query });
  if (selected) searchParams.set("founder", selected);
  const searchKey = searchParams.toString();
  const [ranked, setRanked] = useState<{
    key: string;
    match?: "strong" | "partial" | "weak" | "unrated";
    advice: SearchAdvice[];
    hits: Map<string, Hit>;
  } | null>(null);
  const [failedQuery, setFailedQuery] = useState("");
  const searching = !!query && ranked?.key !== searchKey && failedQuery !== searchKey;
  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch("/api/search?" + searchKey, {
        signal: controller.signal,
      })
        .then((r) => {
          if (!r.ok) throw Error();
          return r.json() as Promise<{
            match?: "strong" | "partial" | "weak" | "unrated";
            advice?: SearchAdvice[];
            items: { id: string; t?: number; passage?: string }[];
          }>;
        })
        .then((body) => {
          setRanked({
            key: searchKey,
            match: body.match,
            advice: body.advice ?? [],
            hits: new Map(
              body.items.map(({ id, ...hit }, rank) => [id, { ...hit, rank }]),
            ),
          });
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailedQuery(searchKey);
        });
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, searchKey]);
  // One search event per settled query, once its results are in.
  const lastSearch = useRef("");
  useEffect(() => {
    if (!ranked || ranked.key !== searchKey || lastSearch.current === searchKey) return;
    const timer = setTimeout(() => {
      lastSearch.current = searchKey;
      track("search", { results: ranked.hits.size });
    }, 1200);
    return () => clearTimeout(timer);
  }, [ranked, searchKey]);
  const hits = ranked?.key === searchKey ? ranked.hits : null;
  const searchMatch = ranked?.key === searchKey ? ranked.match : undefined;
  const searchAdvice = ranked?.key === searchKey ? ranked.advice : [];
  const [topicData, setTopicData] = useState<TopicData | null>(null);
  const topic = (topicData?.topics.find((t) => t.id === params.get("topic"))
    ?.id ?? "") as TopicId | "";
  const topicMeta = topicData?.topics.find((t) => t.id === topic);
  useEffect(() => {
    loadTopics()
      .then(setTopicData)
      .catch(() => setTopicData({ topics: [], clips: {} }));
  }, []);
  const loadFullCatalog = (priority: "auto" | "low" = "auto") => {
    if (fullPromise.current) return fullPromise.current;
    fullPromise.current = fetch("/data/library.json", { priority })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json() as Promise<Clip[]>;
      })
      .then((all) => {
        setData(all);
        setFullLoaded(true);
      })
      .catch(() => {
        fullPromise.current = null;
        setData((curr) => {
          if (!curr.length) setFailed(true);
          return curr;
        });
      });
    return fullPromise.current;
  };
  useEffect(() => {
    const p = readParams();
    const needsFullNow =
      ["founder", "q", "category", "platform", "topic", "clip"].some((k) => p.has(k)) ||
      p.get("view") === "all";
    if (needsFullNow) {
      void loadFullCatalog(initialClip ? "low" : "auto");
    } else {
      fetch("/data/home-shelves.json")
        .then((r) => {
          if (!r.ok) throw Error();
          return r.json() as Promise<HomeShelvesPayload>;
        })
        .then((payload) => {
          setShelfMeta({
            totalClips: payload.totalClips,
            people: payload.people,
            topicCounts: payload.topicCounts,
          });
          setData((curr) => (curr.length >= payload.totalClips ? curr : payload.clips));
          const idle = () => void loadFullCatalog("low");
          if ("requestIdleCallback" in window) requestIdleCallback(idle, { timeout: 2500 });
          else setTimeout(idle, 900);
        })
        .catch(() => void loadFullCatalog("auto"));
    }
    const sync = (event: Event) => {
      const p = readParams();
      setPlayIntent(intent => !event.isTrusted && intent?.id === p.get("clip") ? intent : null);
      setParams(p);
      setSearch(p.get("q") || "");
    };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialClip]);
  useEffect(() => {
    if (
      !fullLoaded &&
      (selected || query || popular || platform || topic || params.get("view") === "all" || params.has("clip") || showPeople)
    ) {
      void loadFullCatalog("auto");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullLoaded, selected, query, popular, platform, topic, params, showPeople]);
  function set(key: string, value: string, replace = false) {
    const p = readParams();
    if (value) p.set(key, value);
    else p.delete(key);
    navigate(p, replace);
    setPage(1);
  }
  const people = useMemo(() => {
    if (!fullLoaded && shelfMeta?.people.length) return shelfMeta.people;
    const counts = new Map<string, number>();
    for (const c of data)
      for (const p of c.people.length ? c.people : ["Unattributed"])
        counts.set(p, (counts.get(p) || 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [data, fullLoaded, shelfMeta]);
  const totalClipCount = fullLoaded ? data.length : (shelfMeta?.totalClips ?? data.length);
  const topPeople = people
    .filter(([name]) => name !== "Unattributed" && name !== "Enzo Sison")
    .slice(0, 6);
  const directoryQuery = fold(nameFilter.trim());
  const directoryPeople = people
    .filter(([name]) =>
      fold([name, companies.get(name)?.company].join(" ")).includes(
        directoryQuery,
      ),
    )
    .sort(([a], [b]) => a.localeCompare(b));
  // Alphabetical for the wheel, with unattributed clips last.
  const pickerPeople = useMemo(
    () =>
      people
        .map(([name]) => name)
        .sort((a, b) =>
          a === "Unattributed"
            ? 1
            : b === "Unattributed"
              ? -1
              : a.localeCompare(b),
        ),
    [people],
  );
  const indexed = useMemo(
    () =>
      data.map((c) => ({
        c,
        text: fold(
          [
            c.title,
            displayTitle(c),
            ...c.people,
            ...c.people.map((n) => companies.get(n)?.company),
          ].join(" "),
        ),
      })),
    // Headlines come from the topic data, so re-index once it arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, topicData],
  );
  const filtered = useMemo(
    () =>
      indexed
        .filter(
          ({ c, text }) =>
            (!selected ||
              (selected === "Unattributed"
                ? !c.people.length
                : c.people.includes(selected))) &&
            matchesSource(c.sources, platform, popular ? "popular" : "") &&
            (!topic || inTopic(c, topic)) &&
            (!query || text.includes(query) || !!hits?.has(c.id)),
        )
        .map((x) => x.c)
        .sort(
          (a, b) =>
            // Server order first; instant local matches it did not rank follow.
            (hits
              ? (hits.get(a.id)?.rank ?? hits.size) -
                (hits.get(b.id)?.rank ?? hits.size)
              : 0) ||
            (popular
              ? (mostViewedSource(b.sources, platform)?.views ?? 0) -
                (mostViewedSource(a.sources, platform)?.views ?? 0)
              : 0) ||
            b.date.localeCompare(a.date) ||
            b.id.localeCompare(a.id),
        ),
    [indexed, selected, platform, popular, query, topic, hits],
  );
  const allClips = params.get("view") === "all";
  const curated = !(
    selected ||
    query ||
    popular ||
    platform ||
    allClips ||
    topic
  );
  const picks = useMemo(() => everyoneClips(data), [data]);
  // A topic on its own reads best with its strongest lessons first.
  const results = curated
    ? picks
    : topic && !popular && !query
      ? rank(filtered, topic)
      : filtered;
  const browsing = curated && !!topicData?.topics.length;
  const clipId = params.get("clip");
  const standby = useSafariStandby(!clipId && data.length > 0);
  const active = data.find((c) => c.id === clipId) ?? (initialClip?.id === clipId ? initialClip : null);
  const playerClip = active ?? (!clipId && standby ? data.find(c => c.id === standby) : undefined);
  // More from the same founder, then the clip's main topic.
  const related = useMemo(() => {
    if (!playerClip) return [];
    const seen = new Set([playerClip.id]);
    const out: Clip[] = [];
    const add = (list: Clip[]) => {
      for (const c of list) {
        if (out.length >= 6) return;
        if (!seen.has(c.id)) {
          seen.add(c.id);
          out.push(c);
        }
      }
    };
    const lead = playerClip.people[0];
    if (lead) add(rank(data.filter((c) => c.people.includes(lead))));
    const main = topicsFor(playerClip.id)?.t[0];
    if (main)
      add(
        rank(
          data.filter((c) => inTopic(c, main)),
          main,
        ),
      );
    return out;
    // Topic scores arrive separately from the catalog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerClip, data, topicData]);
  useEffect(() => {
    if (!active && initialFocus.current) {
      const opener = initialFocus.current;
      initialFocus.current = null;
      requestAnimationFrame(() => {
        if (opener.isConnected) {
          opener.focus({ preventScroll: true });
          window.scrollTo({ top: openerScroll.current, behavior: "instant" });
        }
      });
    }
  }, [active]);
  const featured = highlights[slide],
    featureClip = data.find((c) => c.id === featured.id);
  const filters = !!(selected || platform || popular || search || topic);
  function scrollToLibrary() {
    startInLibrary.current = !section.current;
    requestAnimationFrame(() =>
      section.current?.scrollIntoView({ block: "start", behavior: "instant" }),
    );
  }
  function selectPerson(name: string) {
    if (name) track("select_founder", { founder: name });
    initialFocus.current = null;
    const p = readParams();
    p.delete("clip");
    p.delete("t");
    p.delete("view");
    if (name) p.set("founder", name);
    else p.delete("founder");
    navigate(p);
    setPage(1);
    setShowPeople(false);
    setNameFilter("");
    scrollToLibrary();
  }
  function showTopic(id: TopicId | "") {
    if (id) track("select_topic", { topic: id });
    initialFocus.current = null;
    const p = new URLSearchParams();
    if (id) p.set("topic", id);
    navigate(p, false, "#library");
    setShowPeople(false);
    setPage(1);
    scrollToLibrary();
  }
  function showPopular() {
    track("select_popular");
    navigate(new URLSearchParams({ category: "popular" }), false, "#library");
    setPage(1);
    scrollToLibrary();
  }
  function view(v: "home" | "library" | "search") {
    if (v === "search") {
      // Focus inside the tap so phones raise the keyboard.
      const input = searchInput.current;
      if (!input) {
        location.hash = "search";
        return;
      }
      input.focus({ preventScroll: true });
      scrollToLibrary();
      return;
    }
    navigate(new URLSearchParams(), false, v === "library" ? "#library" : "");
    setShowPeople(false);
    setPage(1);
    if (v === "library") scrollToLibrary();
    else {
      startInLibrary.current = false;
      window.scrollTo(0, 0);
    }
  }
  function open(id: string, at?: number, announce = true) {
    initialFocus.current = document.activeElement as HTMLElement;
    openerScroll.current = window.scrollY;
    const p = readParams();
    p.set("clip", id);
    if (at === undefined) p.delete("t");
    else p.set("t", String(at));
    navigate(p, false, "", true, announce);
  }
  function playClip(id: string, at?: number) {
    const start = performance.now();
    const url = data.find(clip => clip.id === id)?.sources[0].playbackUrl;
    if (id === standby && !at && expandPlayer.current?.({
      start,
      commit: () => {
        if (readParams().get("clip") !== id) return;
        setPlayIntent({ id, start, at: 0, from: "library", standby: true });
        rememberWatched(id);
        window.dispatchEvent(new Event("popstate"));
      },
    })) {
      // Back and close work immediately. The library can repaint after the player.
      open(id, at, false);
      return;
    }
    setPlayIntent({ id, start, at: at ?? 0, from: "library", prepared: claimPrepared(url) });
    rememberWatched(id);
    if (!usesMobilePlayer()) return open(id, at);
    // Mount the player before the tap's fullscreen permission expires.
    flushSync(() => open(id, at));
    expandPlayer.current?.();
  }
  // Up next replaces the open clip, so Back and close still return to the list.
  function playRelated(id: string, expand = true) {
    setPlayIntent({ id, start: performance.now(), at: 0, from: "up_next" });
    rememberWatched(id);
    const p = readParams();
    p.set("clip", id);
    p.delete("t");
    const go = () => navigate(p, true, "", !!window.history.state?.fromCard);
    if (!expand || !usesMobilePlayer()) return go();
    flushSync(go);
    expandPlayer.current?.();
  }
  function close() {
    const p = readParams();
    p.delete("clip");
    p.delete("t");
    if (window.history.state?.fromCard && initialFocus.current) {
      window.history.back();
    } else {
      navigate(p, true, "#library");
      scrollToLibrary();
    }
  }
  function closeDirectory() {
    setShowPeople(false);
    directoryToggle.current?.focus({ preventScroll: true });
  }
  // On phones the founder and Popular filters join the topic chips, so clips
  // reach the first screen.
  const founderFilter = touchPicker ? (
    <label
      className={buttonVariants({
        variant: "outline",
        className: "filter-button founder-picker",
      })}
    >
      <Library size={15} />
      <span className="filter-name">{selected || "All founders"}</span>
      <ChevronDown size={14} />
      <select
        aria-label="Filter by founder"
        value={selected}
        onChange={(e) => selectPerson(e.target.value)}
      >
        <option value="">All founders</option>
        {pickerPeople.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    </label>
  ) : (
    <Button
      variant="outline"
      className="filter-button"
      data-glow
      ref={directoryToggle}
      aria-controls="founder-directory"
      aria-expanded={showPeople}
      onClick={() => {
        setShowPeople(!showPeople);
        setNameFilter("");
      }}
    >
      <Library size={15} />
      <span className="filter-name">{selected || "All founders"}</span>
      <ChevronDown size={14} />
    </Button>
  );
  const popularFilter = (
    <Button
      variant="outline"
      className="popular-filter"
      data-glow
      aria-pressed={popular}
      title="50,000 or more views on one original post"
      onClick={() => set("category", popular ? "" : "popular")}
    >
      <TrendingUp size={15} /> Popular
    </Button>
  );
  return (
    <>
      <a className="skip" href="#library">
        Skip to library
      </a>
      <MobileNavigation
        quietHero={!failed}
        current={
          location.hash === "#search"
            ? "search"
            : location.hash === "#library" || filters
              ? "library"
              : "home"
        }
        onNavigate={view}
      />
      <header className="site-header">
        <div className="topbar">
          <a
            href="/"
            className="brand"
            onClick={(e) => {
              e.preventDefault();
              view("home");
            }}
          >
            <Mark /> Founder Prism<span className="brand-dot">.</span>
          </a>
          <nav aria-label="Main navigation">
            <button className="current" onClick={() => view("library")}>
              Library
            </button>
            <a className="agent-link" href="/mcp">
              <Plug size={15} />
              MCP
            </a>
          </nav>
        </div>
      </header>
      <main>
        {!failed && (
          <>
            <Hero />
            <QuoteReel modalOpen={params.has("clip")} openClip={playClip} />
            {!phone && <AgentSection />}
          </>
        )}
        {failed ? (
          <div className="empty">
            <h1>Library unavailable</h1>
            <Button onClick={() => location.reload()}>Try again</Button>
          </div>
        ) : !data.length ? (
          <div id="library" className="empty" role="status">
            Loading the archive…
          </div>
        ) : (
          <>
            <section
              id="library"
              tabIndex={-1}
              ref={section}
              className="archive"
            >
              <div className="archive-top">
                <div>
                  <h2>
                    {selected ||
                      topicMeta?.title ||
                      (popular
                        ? "Popular clips"
                        : allClips
                          ? "All clips"
                          : "Clip library")}
                    <span className="heading-period">.</span>
                  </h2>
                  {popular && (
                    <p className="popular-rule">
                      50,000+ views on an Instagram or TikTok post
                    </p>
                  )}
                </div>
                <span className="archive-count">
                  <Film size={14} />
                  {browsing
                    ? number(totalClipCount) + " clips"
                    : query && searching && !hits
                      ? "Searching…"
                      : number(results.length) +
                        (curated ? " picks" : " clips")}
                </span>
              </div>
              <div className="filter-row">
                <div className="search">
                  <Search size={18} />
                  <Input
                    data-hj-suppress
                    ref={searchInput}
                    type="search"
                    enterKeyHint="search"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    aria-label="Search clips by founder, company or transcript"
                    placeholder="Search clips or ask a question"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      set("q", e.target.value, true);
                    }}
                  />
                  {search && (
                    <button
                      onClick={() => set("q", "", true)}
                      aria-label="Clear search"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
                {!phone && founderFilter}
                {!phone && popularFilter}
              </div>
              {showPeople && (
                <div
                  className="people-panel"
                  id="founder-directory"
                  onKeyDown={(event) => {
                    if (event.key === "Escape") closeDirectory();
                  }}
                >
                  <div className="people-head">
                    <h3>Founder directory</h3>
                    <button
                      aria-label="Close directory"
                      onClick={closeDirectory}
                    >
                      <X size={18} />
                    </button>
                  </div>
                  <Input
                    ref={directoryInput}
                    aria-label="Find a person"
                    placeholder="Find a founder or company"
                    value={nameFilter}
                    onChange={(e) => setNameFilter(e.target.value)}
                  />
                  <div className="people-list">
                    {!directoryQuery && (
                      <button onClick={() => selectPerson("")}>
                        All founders <ArrowRight size={14} />
                      </button>
                    )}
                    {directoryPeople.map(([n, count]) => (
                      <button key={n} onClick={() => selectPerson(n)}>
                        {n}
                        <span>{number(count)}</span>
                      </button>
                    ))}
                    {!directoryPeople.length && (
                      <p className="directory-empty" role="status">
                        No matching founders.
                      </p>
                    )}
                  </div>
                </div>
              )}
              <div
                className="chips"
                role="group"
                aria-label={
                  topicData?.topics.length
                    ? "Browse by topic"
                    : "Browse by founder"
                }
              >
                {phone && founderFilter}
                {phone && popularFilter}
                {phone && <span className="chip-divider" aria-hidden="true" />}
                <button
                  className={curated ? "chosen" : ""}
                  aria-pressed={curated}
                  onClick={() => view("library")}
                >
                  {topicData?.topics.length ? "All" : "Everyone"}
                </button>
                {topicData?.topics.length
                  ? topicData.topics.map((t) => (
                      <button
                        key={t.id}
                        className={topic === t.id ? "chosen" : ""}
                        aria-pressed={topic === t.id}
                        onClick={() => set("topic", topic === t.id ? "" : t.id)}
                      >
                        {t.label}
                      </button>
                    ))
                  : topPeople.map(([n]) => (
                      <button
                        key={n}
                        className={selected === n ? "chosen" : ""}
                        aria-pressed={selected === n}
                        onClick={() => selectPerson(n)}
                      >
                        {n}
                      </button>
                    ))}
              </div>
              {filters && (
                <div className="clear-row">
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      view("library");
                      scrollToLibrary();
                    }}
                  >
                    <X />
                    Clear filters
                  </Button>
                </div>
              )}
              {browsing ? (
                <>
                  <Browse
                    coveredByPlayer={Boolean(active)}
                    data={data}
                    picks={picks}
                    topics={topicData!.topics}
                    people={people}
                    topicCounts={fullLoaded ? undefined : shelfMeta?.topicCounts}
                    play={playClip}
                    showTopic={showTopic}
                    showFounder={selectPerson}
                    showPopular={showPopular}
                  />
                  <a
                    className="full-archive-link"
                    href="/?view=all#library"
                    onClick={(event) => {
                      if (
                        event.metaKey ||
                        event.ctrlKey ||
                        event.shiftKey ||
                        event.altKey
                      )
                        return;
                      event.preventDefault();
                      navigate(
                        new URLSearchParams({ view: "all" }),
                        false,
                        "#library",
                      );
                      setPage(1);
                      scrollToLibrary();
                    }}
                  >
                    Browse all {number(totalClipCount)} clips{" "}
                    <ArrowRight size={14} />
                  </a>
                </>
              ) : results.length ? (
                <>
                  {query && searchMatch === "weak" && (
                    <div className="weak-banner" role="status">
                      <strong>Limited coverage in the archive</strong> — Founder Prism has little specifically on “{search.trim()}”. Closest matches below, or try different words.
                    </div>
                  )}
                  {query &&
                    !selected &&
                    !topic &&
                    !popular &&
                    searchMatch !== "weak" &&
                    searchAdvice.length >= 2 &&
                    (search.trim().includes("?") || search.trim().split(/\s+/).length >= 3) && (
                      <section className="ask-strip" aria-label="Founder answers">
                        <div className="ask-strip-head">
                          <div>
                            <span className="ask-strip-kicker">Ask the founders</span>
                            <h3>Top perspectives on “{search.trim()}”</h3>
                          </div>
                          <div className="ask-strip-actions">
                            <button
                              type="button"
                              onClick={() => {
                                const md = [
                                  `# Founder Prism views on: ${search.trim()}`,
                                  "",
                                  ...searchAdvice.map(
                                    (a, i) =>
                                      `${i + 1}. **${a.people.join(", ") || "Founder"}**${a.company ? ` (${a.company})` : ""} — ${a.lesson}\n> "${a.passage}"\nWatch at [${a.at}](${location.origin}/?clip=${a.id}&t=${a.t})`,
                                  ),
                                  "",
                                  "Synthesize these perspectives, note disagreements, and help me apply them to my situation.",
                                ].join("\n");
                                void navigator.clipboard
                                  ?.writeText(md)
                                  .then(() => {
                                    setCopiedSearchAi(true);
                                    track("copy_for_ai", { item: "search_strip" });
                                    setTimeout(() => setCopiedSearchAi(false), 2000);
                                  })
                                  .catch(() => {});
                              }}
                            >
                              {copiedSearchAi ? <Check size={13} /> : <Copy size={13} />}
                              {copiedSearchAi ? "Copied for AI" : "Copy all for AI"}
                            </button>
                            <a
                              href={
                                "https://claude.ai/new?q=" +
                                encodeURIComponent(
                                  `Use Founder Prism to answer "${search.trim()}" based on these clips:\n` +
                                    searchAdvice
                                      .map(
                                        (a) =>
                                          `- ${a.people.join(", ")}: ${location.origin}/clips/${a.id}.md?t=${a.t}`,
                                      )
                                      .join("\n") +
                                    "\n\nSynthesize the key principles with exact quotes and timestamps, then give concrete next steps.",
                                )
                              }
                              target="_blank"
                              rel="noreferrer"
                              onClick={() => track("open_in_ai", { target: "claude", item: "search_strip" })}
                            >
                              <Sparkles size={13} /> Ask Claude <ArrowUpRight size={13} />
                            </a>
                          </div>
                        </div>
                        <div className="ask-strip-grid">
                          {searchAdvice.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              className="ask-strip-card"
                              onClick={() => playClip(item.id, item.t)}
                            >
                              <div className="ask-strip-meta">
                                <strong>{item.people.join(" & ") || "Founder"}</strong>
                                {item.company && <span>{item.company}</span>}
                              </div>
                              <p className="ask-strip-lesson">{item.lesson}</p>
                              <blockquote>“{item.passage}”</blockquote>
                              <span className="ask-strip-play">
                                <Play size={10} fill="currentColor" /> Watch at {item.at}
                              </span>
                            </button>
                          ))}
                        </div>
                      </section>
                    )}
                  <div className="grid-clips" aria-busy={!!query && searching}>
                    {results.slice(0, page * 24).map((c) => {
                      const hit = query ? hits?.get(c.id) : undefined;
                      return (
                        <Card
                          key={c.id}
                          c={c}
                          curated={curated}
                          compact={curated}
                          hit={hit}
                          open={() => playClip(c.id, hit?.t)}
                        />
                      );
                    })}
                  </div>
                  {page * 24 < results.length && (
                    <Button
                      className="load"
                      variant="outline"
                      data-glow
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Show more clips
                      <ArrowDown size={15} />
                    </Button>
                  )}
                  {curated && (
                    <a
                      className="full-archive-link"
                      href="/?view=all#library"
                      onClick={(event) => {
                        if (
                          event.metaKey ||
                          event.ctrlKey ||
                          event.shiftKey ||
                          event.altKey
                        )
                          return;
                        event.preventDefault();
                        navigate(
                          new URLSearchParams({ view: "all" }),
                          false,
                          "#library",
                        );
                        setPage(1);
                        scrollToLibrary();
                      }}
                    >
                      Browse all {number(data.length)} clips{" "}
                      <ArrowRight size={14} />
                    </a>
                  )}
                </>
              ) : query && searching && !hits ? (
                <div className="empty" role="status">
                  <Search />
                  <h3>Searching every transcript…</h3>
                </div>
              ) : (
                <div className="empty">
                  <Search />
                  <h3>No clips match these filters.</h3>
                  <p>Try other words, or ask it as a question.</p>
                </div>
              )}
            </section>
            {!filters && featureClip && (
              <section
                className="spotlight"
                aria-label="Featured clips"
                onTouchStart={(event) => {
                  const touch = event.touches[0];
                  swipe.current = {
                    x: touch.clientX,
                    y: touch.clientY,
                    moved: false,
                  };
                }}
                onTouchEnd={(event) => {
                  const start = swipe.current;
                  const touch = event.changedTouches[0];
                  if (!start || !touch) return;
                  const dx = touch.clientX - start.x;
                  const dy = touch.clientY - start.y;
                  if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.4)
                    return;
                  start.moved = true;
                  setSlide(
                    (slide + (dx < 0 ? 1 : highlights.length - 1)) %
                      highlights.length,
                  );
                }}
              >
                <button
                  className="feature-image"
                  onClick={() => {
                    // A swipe changes the slide; it should not also play it.
                    if (swipe.current?.moved) return;
                    playClip(featureClip.id);
                  }}
                  aria-label={"Play " + featured.title}
                  data-glow
                >
                  <CoverArt key={featureClip.id} clip={featureClip} />
                  <span className="feature-play" aria-hidden="true">
                    <Play size={18} fill="currentColor" />
                  </span>
                </button>
                <div className="feature-body" key={featureClip.id}>
                  <h2>{featured.title}</h2>
                  <p className="feature-credit">
                    {featured.person}
                    <span> / </span>
                    {featured.company}
                  </p>
                  <div className="feature-bottom">
                    <Button
                      className="watch-button"
                      onClick={() => playClip(featureClip.id)}
                    >
                      <Play size={12} fill="currentColor" /> Watch clip
                    </Button>
                    <div className="arrows">
                      <button
                        aria-label="Previous featured clip"
                        onClick={() =>
                          setSlide(
                            (slide + highlights.length - 1) % highlights.length,
                          )
                        }
                      >
                        <ChevronLeft size={16} />
                      </button>
                      <button
                        aria-label="Next featured clip"
                        onClick={() =>
                          setSlide((slide + 1) % highlights.length)
                        }
                      >
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}
          </>
        )}
        {phone && !failed && data.length > 0 && <AgentSection />}
      </main>
      <footer>
        <span className="footer-brand">
          <Mark />
          Founder Prism
        </span>
        <div>
          <a href="/founders">Founders</a>
          <a href="/mcp">MCP</a>
          <a href="/agents">Agents</a>
          <a href="/about">About</a>
          <a href="/contact">Contact</a>
          <a href="/privacy">Privacy</a>
          <a href="https://www.instagram.com/the_design_prism/">
            Instagram <ArrowUpRight />
          </a>
          <a href="https://www.tiktok.com/@the_design_prism">
            TikTok <ArrowUpRight />
          </a>
          <a href="https://github.com/enzo-prism/founder-prism">
            GitHub <ArrowUpRight />
          </a>
          {analyticsEnabled && (
            <button type="button" className="footer-privacy" onClick={requestConsentChoice}>
              Privacy choices
            </button>
          )}
        </div>
      </footer>
      {playerClip && (
        <ClipDialog
          key={playerClip.id + (active && Number(params.get("t")) > 0 ? "/at" : "")}
          clip={playerClip}
          standby={!active}
          intent={playIntent?.id === playerClip.id ? playIntent : null}
          expandPlayer={expandPlayer}
          close={close}
          founder={selectPerson}
          onSelectTopic={showTopic}
          related={related}
          openRelated={playRelated}
        />
      )}
      {data.length > 0 && params.has("clip") && !active && (
        <DialogMissing onClose={close} />
      )}
    </>
  );
}
function DialogMissing({ onClose }: { onClose: () => void }) {
  return (
    <div role="alert" className="missing">
      <span>This clip is unavailable.</span>
      <Button size="sm" onClick={onClose}>
        Dismiss
      </Button>
    </div>
  );
}
