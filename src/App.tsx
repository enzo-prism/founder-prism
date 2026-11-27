import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Film,
  Library,
  Terminal,
  TrendingUp,
  Play,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Hero from "./Hero";
import { ClipDialog } from "./ClipDialog";
import { clock, still, type Clip } from "./types";
import { matchesSource, mostViewedSource } from "../shared/popularity.mjs";
import "./App.css";

const number = (n: number) => n.toLocaleString("en-US");
const fold = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const highlights = [
  {
    id: "tt-7543693187366341919",
    title: "Build for the first hundred.",
    person: "Brian Chesky",
    company: "Co-founder of Airbnb",
    quote:
      "Focus on those hundred people and just build something they love so much that they tell everyone they know about it.",
  },
  {
    id: "tt-7697776333501336845",
    title: "What to look for in people.",
    person: "Naval Ravikant",
    company: "Co-founder of AngelList",
    quote:
      "What I look for in people in business is intelligence, energy and integrity.",
  },
  {
    id: "tt-7656152788715572494",
    title: "Five people can change a company.",
    person: "Steve Jobs",
    company: "Co-founder of Apple",
    quote: "",
  },
];
const readParams = () => new URLSearchParams(window.location.search);
function navigate(params: URLSearchParams, replace = false) {
  const s = params.toString();
  window.history[replace ? "replaceState" : "pushState"](
    null,
    "",
    window.location.pathname + (s ? "?" + s : ""),
  );
  window.dispatchEvent(new Event("popstate"));
}
function Mark() {
  return (
    <span aria-hidden="true" className="mark">
      <i />
      <i />
      <i />
    </span>
  );
}
function Card({
  c,
  viewsPlatform,
  saved,
  open,
  save,
}: {
  c: Clip;
  viewsPlatform?: string;
  saved: boolean;
  open: () => void;
  save: () => void;
}) {
  const top =
    viewsPlatform === undefined
      ? undefined
      : mostViewedSource(c.sources, viewsPlatform);
  return (
    <article className="clip-card">
      <button className="card-open" onClick={open}>
        <div className="card-image">
          {c.poster ? (
            <img loading="lazy" src={still(c)} alt="" />
          ) : (
            <Film aria-hidden="true" />
          )}
          {c.tags?.includes("Popular") && (
            <span className="popular-tag">
              <TrendingUp size={12} /> Popular
            </span>
          )}
          <span className="card-play">
            <Play size={12} fill="currentColor" />
          </span>
          {c.seconds > 0 && (
            <span className="duration">{clock(c.seconds)}</span>
          )}
        </div>
        <div className="card-person">
          {c.people.join(" · ") || "Unattributed"}
        </div>
        <h3>{c.title}</h3>
        <div className="card-meta">
          {top ? (
            <>
              {number(top.views)} views <b>·</b> {top.platform}
            </>
          ) : (
            <>
              {Array.from(new Set(c.sources.map((s) => s.platform))).join(
                " + ",
              )}{" "}
              <b>·</b> {c.date.slice(0, 4)}
            </>
          )}
        </div>
      </button>
      <button
        className={"save-mini" + (saved ? " active" : "")}
        aria-pressed={saved}
        aria-label={(saved ? "Unsave " : "Save ") + c.title}
        onClick={save}
      >
        <Bookmark size={15} fill={saved ? "currentColor" : "none"} />
      </button>
    </article>
  );
}
export default function App() {
  const [data, setData] = useState<Clip[]>([]);
  const [failed, setFailed] = useState(false);
  const [params, setParams] = useState(readParams);
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [showPeople, setShowPeople] = useState(false);
  const [nameFilter, setNameFilter] = useState("");
  const [page, setPage] = useState(1);
  const [slide, setSlide] = useState(0);
  const initialFocus = useRef<HTMLButtonElement | null>(null);
  const section = useRef<HTMLElement>(null);
  const [bookmarks, setBookmarks] = useState<string[]>(() => {
    try {
      const v: unknown = JSON.parse(
        localStorage.getItem("founder-prism.saved") ?? "[]",
      );
      return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
    } catch {
      return [];
    }
  });
  const selected = params.get("founder") || "";
  const popular = params.get("category") === "popular";
  const platform = params.get("platform") || "";
  const savedView = params.get("view") === "saved";
  const query = useDeferredValue(fold(search.trim()));
  useEffect(() => {
    fetch("/data/catalog.json")
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(setData)
      .catch(() => setFailed(true));
    const sync = () => {
      const p = readParams();
      setParams(p);
      setSearch(p.get("q") || "");
    };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  function set(key: string, value: string, replace = false) {
    const p = readParams();
    if (value) p.set(key, value);
    else p.delete(key);
    navigate(p, replace);
    setPage(1);
  }
  const people = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of data)
      for (const p of c.people.length ? c.people : ["Unattributed"])
        counts.set(p, (counts.get(p) || 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [data]);
  const topPeople = people
    .filter(([name]) => name !== "Unattributed")
    .slice(0, 6);
  const indexed = useMemo(
    () =>
      data.map((c) => ({
        c,
        text: fold(
          [c.title, ...c.people, ...c.segments.map((s) => s.text)].join(" "),
        ),
      })),
    [data],
  );
  const results = useMemo(
    () =>
      indexed
        .filter(
          ({ c, text }) =>
            (!savedView || bookmarks.includes(c.id)) &&
            (!selected ||
              (selected === "Unattributed"
                ? !c.people.length
                : c.people.includes(selected))) &&
            matchesSource(c.sources, platform, popular ? "popular" : "") &&
            (!query || text.includes(query)),
        )
        .map((x) => x.c)
        .sort(
          (a, b) =>
            (popular
              ? (mostViewedSource(b.sources, platform)?.views ?? 0) -
                (mostViewedSource(a.sources, platform)?.views ?? 0)
              : 0) ||
            b.date.localeCompare(a.date) ||
            b.id.localeCompare(a.id),
        ),
    [indexed, savedView, bookmarks, selected, platform, popular, query],
  );
  const active = data.find((c) => c.id === params.get("clip"));
  const featured = highlights[slide],
    featureClip = data.find((c) => c.id === featured.id);
  const filters = !!(selected || platform || popular || search);
  const isHome = !savedView && !filters;
  function scrollToLibrary() {
    requestAnimationFrame(() =>
      section.current?.scrollIntoView({ block: "start", behavior: "instant" }),
    );
  }
  function selectPerson(name: string) {
    const p = readParams();
    p.delete("clip");
    p.delete("view");
    if (name) p.set("founder", name);
    else p.delete("founder");
    navigate(p);
    setPage(1);
    setShowPeople(false);
    setNameFilter("");
    scrollToLibrary();
  }
  function view(v: string) {
    navigate(new URLSearchParams(v === "saved" ? "view=saved" : ""));
    setShowPeople(false);
    setPage(1);
    window.scrollTo(0, 0);
  }
  function open(c: Clip) {
    initialFocus.current = document.activeElement as HTMLButtonElement;
    const p = readParams();
    p.set("clip", c.id);
    p.delete("t");
    navigate(p);
  }
  function close() {
    const p = readParams();
    p.delete("clip");
    p.delete("t");
    navigate(p, true);
    requestAnimationFrame(() =>
      initialFocus.current?.focus({ preventScroll: true }),
    );
  }
  function save(id: string) {
    setBookmarks((previous) => {
      const next = previous.includes(id)
        ? previous.filter((x) => x !== id)
        : [...previous, id];
      try {
        localStorage.setItem("founder-prism.saved", JSON.stringify(next));
      } catch {
        /* session-only storage */
      }
      return next;
    });
  }
  function directory() {
    setShowPeople(true);
    setNameFilter("");
    scrollToLibrary();
  }
  return (
    <>
      <a className="skip" href="#library">
        Skip to library
      </a>
      <header>
        <div className="topbar">
          <a
            href="/"
            className="brand"
            onClick={(e) => {
              e.preventDefault();
              view("");
            }}
          >
            <Mark /> Founder Prism<span className="brand-dot">.</span>
          </a>
          <nav aria-label="Main navigation">
            <button
              className={!savedView && !showPeople ? "current" : ""}
              onClick={() => view("")}
            >
              Library
            </button>
            <button className={showPeople ? "current" : ""} onClick={directory}>
              Founders
            </button>
            <button
              className={savedView ? "current" : ""}
              onClick={() => view("saved")}
            >
              <Bookmark size={15} />
              Saved{bookmarks.length > 0 && <span>{bookmarks.length}</span>}
            </button>
            <a className="agent-link" href="/agents">
              <Terminal size={15} />
              Agents
            </a>
          </nav>
        </div>
      </header>
      <main>
        {isHome && !failed && <Hero modalOpen={params.has("clip")} />}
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
                  <div className="eyebrow">
                    <span className="green-line" />
                    {savedView ? "Your collection" : "The collection"}
                  </div>
                  <h2>
                    {savedView
                      ? "Saved clips"
                      : selected ||
                        (popular ? "Popular clips" : "Clip library")}
                    <span className="heading-period">.</span>
                  </h2>
                  {popular && (
                    <p className="popular-rule">
                      50,000+ views on a single post · Highest views first
                    </p>
                  )}
                </div>
                <span className="archive-count">
                  <Film size={14} />
                  {number(results.length)} clips
                </span>
              </div>
              <div className="filter-row">
                <div className="search">
                  <Search size={18} />
                  <Input
                    aria-label="Search titles, people and transcripts"
                    placeholder="Search titles, people, transcripts…"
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
                <Button
                  variant="outline"
                  className="filter-button"
                  aria-expanded={showPeople}
                  onClick={() => {
                    setShowPeople(!showPeople);
                    setNameFilter("");
                  }}
                >
                  <Library size={15} />
                  {selected || "All founders"}
                  <ChevronDown size={14} />
                </Button>
                <Button
                  variant="outline"
                  className="popular-filter"
                  aria-pressed={popular}
                  title="50,000 or more views on one original post"
                  onClick={() => set("category", popular ? "" : "popular")}
                >
                  <TrendingUp size={15} /> Popular
                </Button>
                <label className="platform">
                  <select
                    aria-label="Filter by platform"
                    value={platform}
                    onChange={(e) => set("platform", e.target.value)}
                  >
                    <option value="">All platforms</option>
                    <option>TikTok</option>
                    <option>Instagram</option>
                  </select>
                  <ChevronDown size={14} />
                </label>
              </div>
              {showPeople && (
                <div className="people-panel">
                  <div className="people-head">
                    <h3>Founder directory</h3>
                    <button
                      aria-label="Close directory"
                      onClick={() => setShowPeople(false)}
                    >
                      <X size={18} />
                    </button>
                  </div>
                  <Input
                    aria-label="Find a person"
                    placeholder="Find a person…"
                    value={nameFilter}
                    onChange={(e) => setNameFilter(e.target.value)}
                  />
                  <div className="people-list">
                    <button onClick={() => selectPerson("")}>
                      All founders <ArrowRight size={14} />
                    </button>
                    {people
                      .filter(([n]) => fold(n).includes(fold(nameFilter)))
                      .sort((a, b) => a[0].localeCompare(b[0]))
                      .map(([n, count]) => (
                        <button key={n} onClick={() => selectPerson(n)}>
                          {n}
                          <span>{number(count)}</span>
                        </button>
                      ))}
                  </div>
                </div>
              )}
              {!savedView && (
                <div className="chips" aria-label="Browse by founder">
                  <button
                    className={!selected ? "chosen" : ""}
                    onClick={() => selectPerson("")}
                  >
                    Everyone
                  </button>
                  {(selected && !topPeople.some(([p]) => p === selected)
                    ? [[selected], ...topPeople]
                    : topPeople
                  ).map(([n]) => (
                    <button
                      key={n}
                      className={selected === n ? "chosen" : ""}
                      onClick={() => selectPerson(String(n))}
                    >
                      {n}
                    </button>
                  ))}
                  <button className="more" onClick={directory}>
                    View all <ArrowUpRight size={12} />
                  </button>
                </div>
              )}
              {filters && (
                <div className="clear-row">
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      view(savedView ? "saved" : "");
                      scrollToLibrary();
                    }}
                  >
                    <X />
                    Clear filters
                  </Button>
                </div>
              )}
              {results.length ? (
                <>
                  <div className="grid-clips">
                    {results.slice(0, page * 24).map((c) => (
                      <Card
                        viewsPlatform={popular ? platform : undefined}
                        key={c.id}
                        c={c}
                        saved={bookmarks.includes(c.id)}
                        open={() => open(c)}
                        save={() => save(c.id)}
                      />
                    ))}
                  </div>
                  {page * 24 < results.length && (
                    <Button
                      className="load"
                      variant="outline"
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Show more clips
                      <ArrowDown size={15} />
                    </Button>
                  )}
                </>
              ) : (
                <div className="empty">
                  {savedView && !filters ? (
                    <>
                      <Bookmark />
                      <h3>Your saved clips live here.</h3>
                      <p>
                        Use the bookmark on any clip to keep it on this device.
                      </p>
                      <Button variant="outline" onClick={() => view("")}>
                        Browse library <ArrowRight />
                      </Button>
                    </>
                  ) : (
                    <>
                      <Search />
                      <h3>No clips match these filters.</h3>
                      <p>Try another name or a shorter phrase.</p>
                    </>
                  )}
                </div>
              )}
            </section>
            {isHome && featureClip && (
              <section className="spotlight" aria-label="Featured clips">
                <button
                  className="feature-image"
                  onClick={() => open(featureClip)}
                  aria-label={"Play " + featured.title}
                >
                  <img
                    src={still(featureClip)}
                    alt={"An interview with " + featured.person}
                  />
                  <span className="image-label">
                    <span /> In focus
                  </span>
                  <span className="film-time">
                    <Play size={11} fill="currentColor" />
                    {clock(featureClip.seconds)}
                  </span>
                </button>
                <div className="feature-body">
                  <div className="feature-bar">
                    <span className="eyebrow">Featured clip</span>
                    <span className="slide-count">
                      0{slide + 1} / 0{highlights.length}
                    </span>
                  </div>
                  <h2>{featured.title}</h2>
                  <p className="feature-credit">
                    {featured.person}
                    <span> / </span>
                    {featured.company}
                  </p>
                  <div className="feature-bottom">
                    <Button
                      className="watch-button"
                      onClick={() => open(featureClip)}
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
      </main>
      <footer>
        <span className="footer-brand">
          <Mark />
          Founder Prism
        </span>
        <div>
          <a href="https://www.instagram.com/the_design_prism/">
            Instagram <ArrowUpRight />
          </a>
          <a href="https://www.tiktok.com/@the_design_prism">
            TikTok <ArrowUpRight />
          </a>
          <a href="https://github.com/enzo-prism/founder-prism">
            GitHub <ArrowUpRight />
          </a>
        </div>
      </footer>
      {active && (
        <ClipDialog
          key={active.id}
          clip={active}
          saved={bookmarks.includes(active.id)}
          toggle={() => save(active.id)}
          close={close}
          founder={selectPerson}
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
