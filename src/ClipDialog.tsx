import { watchProgress } from "./watchProgress";
import { displayTitle } from "./discovery";
import {
  useEffect,
  useImperativeHandle,
  useCallback,
  useRef,
  useState,
  type CSSProperties,
  type Ref,
} from "react";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Maximize,
  RotateCw,
  Smartphone,
  Share,
  X,
} from "lucide-react";
import { CoverArt } from "./CoverArt";
import { VideoVersionPicker } from "./VideoVersionPicker";
import { AskAi } from "./AskAi";
import { ROUTE_META } from "../shared/seo.mjs";
import { companies } from "./companyCredits";
import { portraitCredits } from "./portraitCredits";
import { track } from "./analytics";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { clock, shortDate, still, type Clip, type Cue } from "./types";
import { topicsFor, type TopicId } from "./library/topics";
import { rememberWatched } from "./library/watched";
import { hasMoment, onMomentsChange, toggleMoment } from "./library/moments";

import { usesMobilePlayer } from "./mobilePlayer";

const TOPIC_LABELS: Record<TopicId, string> = {
  ideas: "Starting",
  product: "Product",
  growth: "Growth",
  hiring: "Hiring",
  leadership: "Leadership",
  fundraising: "Fundraising",
  strategy: "Strategy",
  resilience: "Resilience",
  mindset: "Mindset",
  ai: "AI",
  wealth: "Wealth",
  life: "Life",
  stories: "Stories",
};

// Transcript cues start with "Name: " when the speaker changes. The label is
// shown once per change, and only when more than one person speaks.
function speakerCues(cues: Cue[], people: string[]) {
  let current: string | null = null;
  const rows = cues.map((cue) => {
    const match = /^([^:]{2,60}):\s+/.exec(cue.text);
    let text = cue.text;
    if (match) {
      const name = match[1];
      const known =
        people.includes(name) ||
        portraitCredits.has(name) ||
        companies.has(name) ||
        /^Speaker [A-Z] \(unidentified\)$/.test(name) ||
        name === "Unassigned speaker";
      if (known) {
        current = name.replace("Unassigned speaker", "Unknown speaker");
        text = cue.text.slice(match[0].length);
      }
    }
    return { ...cue, text, speaker: current };
  });
  const voices = new Set(rows.map((r) => r.speaker).filter(Boolean));
  return rows.map((row, i) => ({
    ...row,
    label: voices.size > 1 && row.speaker && row.speaker !== rows[i - 1]?.speaker ? row.speaker : null,
  }));
}

type SafariVideo = HTMLVideoElement & {
  webkitEnterFullscreen?: () => void;
  webkitExitFullscreen?: () => void;
  webkitDisplayingFullscreen?: boolean;
};

export type PreparedOpen = { start: number; commit: () => void };

export type PlaybackIntent = {
  id: string;
  start: number;
  at: number;
  from: "library" | "up_next";
  prepared?: string;
  standby?: boolean;
};

export function ClipDialog({
  standby,
  intent,
  clip,
  close,
  founder,
  onSelectTopic,
  expandPlayer,
  related = [],
  openRelated,
}: {
  standby: boolean;
  intent: PlaybackIntent | null;
  clip: Clip;
  close: () => void;
  founder: (name: string) => void;
  onSelectTopic?: (id: TopicId) => void;
  expandPlayer: Ref<(prepared?: PreparedOpen) => boolean>;
  related?: Clip[];
  openRelated?: (id: string, expand?: boolean) => void;
}) {
  const [startedOnShelf] = useState(standby);
  const [source, setSource] = useState(clip.sources[0]);
  const [useProxy, setUseProxy] = useState(false);
  const [fallback, setFallback] = useState(false);
  const video = useRef<SafariVideo>(null);
  const pane = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  // Width over height, learned from the video; most clips are vertical.
  const [ratio, setRatio] = useState(9 / 16);
  const trySafariOnLoad = useRef(false);
  const tappedVideo = useRef(false);
  const hasExpanded = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const [autoStart, setAutoStart] = useState(true);
  const [slow, setSlow] = useState(false);
  const waitTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const playback = useRef({
    playing: true,
    rate: 1,
    volume: 1,
    muted: false,
    captions: undefined as TextTrackMode | undefined,
  });
  const retried = useRef(false);

  function clearWait() {
    clearTimeout(waitTimer.current);
    waitTimer.current = undefined;
    setSlow(false);
  }

  function startWait() {
    if (!waitTimer.current)
      waitTimer.current = setTimeout(() => setSlow(true), 9000);
  }

  useEffect(() => () => clearTimeout(waitTimer.current), []);

  const cancelOpening = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => cancelOpening.current?.(), []);
  function expand(opening?: PreparedOpen) {
    const media = video.current;
    if (opening && (!standby || !media?.requestVideoFrameCallback || media.readyState < 1 || media.error)) return false;
    hasExpanded.current = true;
    setExpanded(true);
    // The viewport-sized player is also usable in browsers that deny native fullscreen.
    if (opening && media) {
      const finish = () => {
        if (!cancelOpening.current) return;
        cancelOpening.current();
        opening.commit();
      };
      const frame = media.requestVideoFrameCallback(() => {
        measured.current = true;
        track("video_first_frame", {
          clip_id: clip.id, startup_ms: Math.round(performance.now() - opening.start),
          from: "library", delivery: "cdn_standby",
        });
        finish();
      });
      // If the decoder stalls or Safari declines play, expose normal player recovery.
      const timer = setTimeout(finish, 350);
      cancelOpening.current = () => {
        clearTimeout(timer);
        media.cancelVideoFrameCallback(frame);
        cancelOpening.current = undefined;
      };
      void media.play().catch(finish);
      return true;
    }
    if (
      document.fullscreenEnabled &&
      !document.fullscreenElement &&
      pane.current?.requestFullscreen
    ) {
      void pane.current.requestFullscreen().catch(() => {});
    } else if (media?.webkitEnterFullscreen) {
      try {
        media.webkitEnterFullscreen();
      } catch {
        trySafariOnLoad.current = media.readyState === 0;
      }
    }
    if (media?.paused) void media.play().catch(() => {});
    return true;
  }
  useImperativeHandle(expandPlayer, () => expand);

  function showDetails() {
    trySafariOnLoad.current = false;
    setExpanded(false);
    if (
      document.fullscreenElement === pane.current &&
      document.fullscreenElement
    )
      void document.exitFullscreen().catch(() => {});
    if (video.current?.webkitDisplayingFullscreen)
      video.current.webkitExitFullscreen?.();
  }

  useEffect(() => {
    if (!expanded) return;
    const media = video.current;
    const leave = () => {
      trySafariOnLoad.current = false;
      setExpanded(false);
    };
    const fullscreenChanged = () => {
      if (!document.fullscreenElement) leave();
    };
    document.addEventListener("fullscreenchange", fullscreenChanged);
    media?.addEventListener("webkitendfullscreen", leave);
    return () => {
      document.removeEventListener("fullscreenchange", fullscreenChanged);
      media?.removeEventListener("webkitendfullscreen", leave);
    };
  }, [expanded, source.id, attempt, fallback]);

  const initial = Number(new URLSearchParams(location.search).get("t"));
  const position = useRef(Number.isFinite(initial) ? Math.max(0, initial) : 0);
  const prepared = source.id === clip.sources[0].id && attempt === 0 ? intent?.prepared : undefined;
  let delivery = "proxy";
  if (!useProxy && source.playbackUrl) {
    delivery = prepared ? "prepared" : "cdn";
    if (intent?.standby) delivery = "cdn_standby";
  }
  const measured = useRef(false);
  const attachVideo = useCallback((media: SafariVideo | null) => {
    video.current = media;
    if (!media) return;
    let frame: number | undefined;
    if (intent && media.requestVideoFrameCallback && !measured.current) {
      const { at, start, from } = intent;
      const ready: VideoFrameRequestCallback = (_, metadata) => {
        // A shared quote or search hit can briefly decode the opening frame before seeking.
        const target = Math.min(at, Number.isFinite(media.duration) ? media.duration : at);
        if (metadata.mediaTime + 0.12 < target) {
          frame = media.requestVideoFrameCallback(ready);
          return;
        }
        measured.current = true;
        track("video_first_frame", {
          clip_id: clip.id, startup_ms: Math.round(performance.now() - start),
          from, delivery,
        });
      };
      frame = media.requestVideoFrameCallback(ready);
    }
    return () => {
      if (frame !== undefined) media.cancelVideoFrameCallback(frame);
      if (video.current === media) video.current = null;
      // A ref may change while the prepared element stays mounted for playback.
      queueMicrotask(() => {
        if (media.isConnected) return;
        media.pause();
        media.removeAttribute("src");
        media.load();
      });
    };
  }, [clip.id, intent, delivery]);

  function remember(media: HTMLVideoElement | null) {
    if (!media || media.readyState < 1) return;
    position.current = media.currentTime;
    playback.current = {
      playing: !media.paused && !media.ended,
      rate: media.playbackRate,
      volume: media.volume,
      muted: media.muted,
      captions: media.textTracks[0]?.mode,
    };
  }

  function retry() {
    remember(video.current);
    // A manual retry is an explicit play gesture, including after an archive fallback.
    setAutoStart(true);
    playback.current.playing = true;
    clearWait();
    retried.current = true;
    setFallback(false);
    setAttempt((n) => n + 1);
  }

  const [activeCue, setActiveCue] = useState(-1);
  const [copiedCue, setCopiedCue] = useState(-1);
  const [momentTick, setMomentTick] = useState(0);
  const cueRefs = useRef<(HTMLDivElement | null)[]>([]);
  const lastSavedAt = useRef(0);
  useEffect(() => onMomentsChange(() => setMomentTick((n) => n + 1)), []);
  useEffect(() => {
    const pane = copy.current;
    const cue = cueRefs.current[activeCue];
    if (standby || !pane || !cue || pane.scrollTop === 0) return;
    // Follow the transcript only once the reader has scrolled past the actions.
    // Moving the pane while a menu is open would pull its trigger off screen.
    const top = pane.getBoundingClientRect().top;
    const actions = pane.querySelector(".clip-actions");
    if (!actions || actions.getBoundingClientRect().bottom > top ||
        pane.querySelector('[aria-expanded="true"]')) return;
    cue.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [activeCue, standby]);
  const transcript = "/transcripts/" + clip.id;
  // The library list leaves transcripts out; each clip fetches its own.
  const hasCues = (clip.cues ?? clip.segments?.length ?? 0) > 0;
  const [segments, setSegments] = useState<Cue[] | null>(clip.segments ?? (hasCues ? null : []));
  useEffect(() => {
    if (standby || segments) return;
    let live = true;
    fetch(transcript + ".json")
      .then((r) => (r.ok ? (r.json() as Promise<{ segments: Cue[] }>) : Promise.reject()))
      .then((body) => live && setSegments(body.segments ?? []))
      .catch(() => live && setSegments([]));
    return () => {
      live = false;
    };
  }, [standby, segments, transcript]);
  const cues = segments ?? [];
  const lines = speakerCues(cues, clip.people);
  const [tab, setTab] = useState<"transcript" | "next">(
    !hasCues && related.length > 0 ? "next" : "transcript",
  );
  function highlightCue(time: number) {
    let index = cues.length - 1;
    while (index >= 0 && cues[index].t > time) index--;
    setActiveCue(index);
  }
  function seek(t: number) {
    track("transcript_seek", { clip_id: clip.id, video_current_time: Math.round(t) });
    position.current = t;
    highlightCue(t);
    setFallback(false);
    setAutoStart(true);
    playback.current.playing = true;
    if (video.current) {
      if (video.current.readyState >= 1) video.current.currentTime = t;
      void video.current.play().catch(() => {});
    }
  }
  const title = displayTitle(clip);
  // The tab and history show the open clip; closing it restores the page title.
  useEffect(() => {
    if (standby) return;
    document.title = title + " — Founder Prism";
    return () => {
      document.title = ROUTE_META["/"].title;
    };
  }, [standby, title]);
  // GA4's video fields, so clips report like any other video.
  const videoInfo = (media?: HTMLVideoElement | null) => ({
    video_title: title,
    video_url: location.origin + "/?clip=" + clip.id,
    video_provider: "founder_prism",
    video_duration: Math.round(media?.duration || clip.seconds || 0),
    clip_id: clip.id,
    founder: clip.people.join(" & "),
  });
  const progress = useRef({ started: false, ended: false, done: false });
  const [watch] = useState(watchProgress);
  useEffect(() => {
    watch.interrupt();
    document.addEventListener("visibilitychange", watch.interrupt);
    return () => document.removeEventListener("visibilitychange", watch.interrupt);
  }, [watch, standby, source.id, attempt]);
  function measure(media: HTMLVideoElement) {
    if (standby || document.hidden || media.seeking || media.paused || media.readyState < 2) {
      watch.interrupt();
      return;
    }
    for (const mark of watch.sample(media.currentTime, performance.now(), media.playbackRate, media.duration)) {
      track("video_progress", {
        ...videoInfo(media), ...watch.stats(media.duration),
        video_percent: mark, video_current_time: Math.round(media.currentTime),
      });
    }
  }
  useEffect(() => {
    if (standby) return;
    track("clip_open", {
      clip_id: clip.id,
      video_title: title,
      founder: clip.people.join(" & "),
      from: window.history.state?.fromCard ? "library" : "link",
    });
    // Once per opened clip.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [standby]);
  const [shareNote, setShareNote] = useState("");
  function appLink(at: number) {
    const url = new URL("https://open.founderprism.app/watch");
    url.searchParams.set("clip", clip.id);
    if (Number.isFinite(at) && at > 0) url.searchParams.set("t", String(Math.floor(at * 100) / 100));
    return url.href;
  }
  async function share() {
    const at = Math.floor(video.current?.currentTime ?? 0);
    const url = location.origin + "/?clip=" + clip.id + (at >= 3 ? "&t=" + at : "");
    const by = clip.people.join(" & ");
    const note = (text: string) => {
      setShareNote(text);
      setTimeout(() => setShareNote(""), 2200);
    };
    try {
      if (navigator.share) {
        await navigator.share({ title, text: by ? by + ": " + title : title, url });
        track("share", { method: "web_share", content_type: "clip", item_id: clip.id });
        return;
      }
      await navigator.clipboard.writeText(url);
      track("share", { method: "clipboard", content_type: "clip", item_id: clip.id });
      note("Link copied");
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(url);
        track("share", { method: "clipboard", content_type: "clip", item_id: clip.id });
        note("Link copied");
      } catch {
        note("Copy failed");
      }
    }
  }
  // Keyboard playback shortcuts while the dialog is open.
  const next = related[0]?.id;
  useEffect(() => {
    if (standby) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest('[role="menu"], [role="listbox"], [role="combobox"]')) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const media = video.current;
      if (!media) return;
      const k = e.key.toLowerCase();
      if (k === "k" || (e.key === " " && tag !== "BUTTON" && tag !== "A")) {
        e.preventDefault();
        if (media.paused) void media.play().catch(() => {});
        else media.pause();
      } else if (k === "j" || (e.key === "ArrowLeft" && tag !== "BUTTON")) {
        e.preventDefault();
        media.currentTime = Math.max(0, media.currentTime - 5);
      } else if (k === "l" || (e.key === "ArrowRight" && tag !== "BUTTON")) {
        e.preventDefault();
        media.currentTime = Math.min(media.duration || media.currentTime + 5, media.currentTime + 5);
      } else if (k === "m") {
        e.preventDefault();
        media.muted = !media.muted;
      } else if (k === "c" && media.textTracks[0]) {
        e.preventDefault();
        media.textTracks[0].mode = media.textTracks[0].mode === "showing" ? "hidden" : "showing";
      } else if (k === "n" && next && openRelated) {
        e.preventDefault();
        openRelated(next, false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [standby, next, openRelated]);

  // Lock screen and Control Center show the clip and can skip to the next one.
  useEffect(() => {
    if (standby || !("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;
    session.metadata = new MediaMetadata({
      title,
      artist: clip.people.join(" & ") || "Founder Prism",
      album: "Founder Prism",
      artwork: clip.poster ? [{ src: location.origin + still(clip), type: "image/webp" }] : [],
    });
    const skip = next && openRelated ? () => openRelated(next, false) : null;
    try {
      session.setActionHandler("nexttrack", skip);
    } catch {
      /* unsupported action */
    }
    return () => {
      session.metadata = null;
      try {
        session.setActionHandler("nexttrack", null);
      } catch {
        /* unsupported action */
      }
    };
  }, [standby, clip, title, next, openRelated]);
  return (
    <Dialog
      open={!standby || (expanded && new URLSearchParams(location.search).get("clip") === clip.id)}
      onOpenChange={(open) => {
        if (!open && (!standby || expanded)) {
          if (expanded) showDetails();
          else close();
        }
      }}
    >
      <DialogContent
        keepMounted={startedOnShelf}
        className={
          "clip-dialog" +
          (expanded
            ? " watch-mode top-0 left-0 translate-x-0 translate-y-0"
            : "")
        }
        aria-label={title}
        showCloseButton={!expanded}
        finalFocus={false}
        // Start on the scrolling details, not a ring around the first button.
        initialFocus={() => (copy.current?.offsetParent ? copy.current : true)}
      >
        {!expanded && (
          <div className="clip-bar">
            <button type="button" onClick={close} aria-label="Close clip">
              <ChevronDown size={26} strokeWidth={2} />
            </button>
            <button type="button" onClick={share} aria-label="Share clip">
              {shareNote ? <Check size={21} /> : <Share size={21} />}
            </button>
            {shareNote && (
              <span className="clip-toast" role="status">
                {shareNote}
              </span>
            )}
          </div>
        )}
        <div
          className="player-pane"
          ref={pane}
          style={{ "--ratio": ratio } as CSSProperties}
        >
          {expanded && (
            <>
              <button className="watch-details" onClick={showDetails}>
                <ChevronDown size={18} /> Clip details
              </button>
              <button className="watch-close" onClick={close} aria-label="Close clip">
                <X size={20} />
              </button>
            </>
          )}
          {fallback ? (
            <iframe
              key={source.id}
              src={source.archiveUrl.replace(/\/view$/, "/preview")}
              allow="autoplay; encrypted-media; fullscreen"
              allowFullScreen
              title={"Archive player for " + title}
            />
          ) : (
            <video
              key={source.id + "/" + attempt}
              ref={attachVideo}
              src={standby && useProxy ? undefined :
                (!useProxy && (prepared || source.playbackUrl)) || "/api/video?format=avc&id=" +
                (source.platform === "TikTok" ? "tt-" : "ig-") +
                source.id
              }
              poster={clip.poster ? still(clip) : undefined}
              controls
              autoPlay={!standby && autoStart}
              playsInline
              preload={standby ? "metadata" : "auto"}
              aria-label={title}
              onPointerDown={() => {
                tappedVideo.current = video.current?.paused ?? false;
              }}
              onPlay={(e) => {
                if (!standby && !progress.current.started) {
                  progress.current.started = true;
                  track("video_start", videoInfo(e.currentTarget));
                }
                if (
                  tappedVideo.current &&
                  !hasExpanded.current &&
                  usesMobilePlayer()
                )
                  expand();
                tappedVideo.current = false;
                playback.current.playing = true;
              }}
              onLoadStart={standby ? undefined : startWait}
              onSeeking={watch.interrupt}
              onWaiting={(e) => {
                watch.interrupt();
                if (!e.currentTarget.paused) startWait();
              }}
              onPlaying={(e) => {
                clearWait();
                measure(e.currentTarget);
              }}
              onCanPlay={clearWait}
              onPause={(e) => {
                watch.interrupt();
                if (!e.currentTarget.error) playback.current.playing = false;
                clearWait();
              }}
              onEnded={(e) => {
                clearWait();
                if (!standby && !progress.current.done) {
                  const stats = watch.stats(e.currentTarget.duration);
                  if (!progress.current.ended) track("video_end", { ...videoInfo(e.currentTarget), ...stats });
                  progress.current.ended = true;
                  if (stats.watched_percent >= 95) {
                    progress.current.done = true;
                    track("video_complete", { ...videoInfo(e.currentTarget), ...stats, video_percent: stats.watched_percent });
                  }
                }
              }}
              onError={(e) => {
                const media = e.currentTarget;
                clearWait();
                const wasPlaying = playback.current.playing;
                if (media.readyState >= 1) remember(media);
                if (standby) {
                  setUseProxy(true);
                  return;
                }
                if (source.playbackUrl && !useProxy) {
                  track("video_delivery_fallback", { clip_id: clip.id, error_code: media.error?.code });
                  setUseProxy(true);
                  setAutoStart(wasPlaying);
                  setAttempt((n) => n + 1);
                  return;
                }
                if (media.error?.code === 2 && !retried.current) {
                  retried.current = true;
                  setAutoStart(wasPlaying);
                  setAttempt((n) => n + 1);
                  return;
                }
                setFallback(true);
              }}
              onTimeUpdate={(event) => {
                const media = event.currentTarget;
                measure(media);
                if (media.readyState >= 1 && !media.error) {
                  position.current = media.currentTime;
                  highlightCue(media.currentTime);
                  const now = performance.now();
                  if (!standby && now - lastSavedAt.current > 2000) {
                    lastSavedAt.current = now;
                    rememberWatched(clip.id, media.currentTime, media.duration || clip.seconds);
                  }
                }
              }}
              onLoadedMetadata={(e) => {
                if (trySafariOnLoad.current) {
                  trySafariOnLoad.current = false;
                  try {
                    video.current?.webkitEnterFullscreen?.();
                  } catch {
                    /* viewport player is open */
                  }
                }
                const media = e.currentTarget;
                if (media.videoWidth && media.videoHeight)
                  setRatio(media.videoWidth / media.videoHeight);
                const saved = playback.current;
                media.playbackRate = saved.rate;
                if (media.volume !== saved.volume) media.volume = saved.volume;
                media.muted = saved.muted;
                if (saved.captions !== undefined && media.textTracks[0])
                  media.textTracks[0].mode = saved.captions;
                if (position.current > 0)
                  e.currentTarget.currentTime = Math.min(
                    position.current,
                    e.currentTarget.duration || position.current,
                  );
              }}
            >
              {hasCues && (
                <track
                  kind="captions"
                  src={transcript + ".vtt"}
                  srcLang="en"
                  label="Archive transcript"
                />
              )}
            </video>
          )}
          {(fallback || slow) && (
            <div className="playback-recovery">
              {slow && <span role="status">Taking longer to load</span>}
              <button type="button" onClick={retry}>
                <RotateCw size={15} /> Retry video
              </button>
            </div>
          )}
        </div>
        <div className="clip-copy" ref={copy} tabIndex={-1}>
          <DialogTitle className="detail-heading">{title}</DialogTitle>
          <div className="clip-meta">
            <span>
              {[clip.seconds > 0 ? clock(clip.seconds) : "", shortDate(source.date || clip.date)]
                .filter(Boolean)
                .join(" · ")}
            </span>
            {clip.tags?.includes("Popular") && (
              <span className="detail-popular">Popular</span>
            )}
            {clip.sources.length > 1 && (
              <VideoVersionPicker
                sources={clip.sources}
                source={source}
                onChange={(next) => {
                  remember(video.current);
                  setAutoStart(playback.current.playing);
                  clearWait();
                  setUseProxy(false);
                  retried.current = false;
                  setSource(next);
                  setFallback(false);
                }}
              />
            )}
          </div>
          {clip.people.length > 0 && (
            <div className="credits">
              {clip.people.map((name) => {
                const portrait = portraitCredits.get(name)?.image;
                const company = companies.get(name)?.company;
                return (
                  <button
                    key={name}
                    onClick={() => founder(name)}
                    aria-label={"More clips from " + name}
                  >
                    {portrait ? (
                      <img src={portrait} alt="" loading="lazy" />
                    ) : (
                      <span className="credit-initial" aria-hidden="true">
                        {name.charAt(0)}
                      </span>
                    )}
                    <span className="credit-name">
                      <strong>{name}</strong>
                      {company && <small>{company}</small>}
                    </span>
                    <ChevronRight size={18} className="credit-go" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          )}
          {(() => {
            const clipTopics = topicsFor(clip.id)?.s ? topicsFor(clip.id)?.t ?? [] : [];
            if (!clipTopics.length || !onSelectTopic) return null;
            return (
              <div className="clip-topics" aria-label="Clip topics">
                {clipTopics.map((tid) => (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => onSelectTopic(tid)}
                  >
                    {TOPIC_LABELS[tid] ?? tid}
                  </button>
                ))}
              </div>
            );
          })()}
          <div className="clip-actions">
            <button className="share-clip" onClick={share}>
              {shareNote ? <Check size={16} /> : <Share size={16} />}
              <span aria-live="polite">{shareNote || "Share"}</span>
            </button>
            {/iPhone/.test(navigator.userAgent) && (
              <a href={appLink(initial)}
                onClick={event => {
                  const media = video.current;
                  event.currentTarget.href = appLink(media && media.readyState >= 1 ? media.currentTime : position.current);
                }}>
                <Smartphone size={16} /> Open in iPhone app
              </a>
            )}
            <AskAi
              clip={clip}
              title={title}
              cues={segments}
              currentTime={() =>
                video.current && video.current.readyState >= 1
                  ? video.current.currentTime
                  : position.current
              }
            />
            <button className="phone-expand" onClick={() => expand()}>
              <Maximize size={16} /> Full screen
            </button>
            <div className="clip-downloads">
              <a
                href={source.downloadUrl}
                download
                aria-label="Download video"
                data-file={clip.id + ".mp4"}
              >
                <Download size={16} />
                Download video
              </a>
              {hasCues && (
                <a href={transcript + ".txt"} download aria-label="Download transcript">
                  <FileText size={16} />
                  Download transcript
                </a>
              )}
            </div>
          </div>
          <div
            className="clip-tabs"
            role="tablist"
            aria-label="Clip sections"
            onKeyDown={(e) => {
              if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
              if (!related.length || !openRelated) return;
              const nextTab = tab === "transcript" ? "next" : "transcript";
              setTab(nextTab);
              document.getElementById("clip-tab-" + nextTab)?.focus();
            }}
          >
            <button
              id="clip-tab-transcript"
              role="tab"
              aria-selected={tab === "transcript"}
              aria-controls="clip-panel-transcript"
              tabIndex={tab === "transcript" ? 0 : -1}
              onClick={() => {
                setTab("transcript");
                track("clip_tab", { tab: "transcript", clip_id: clip.id });
              }}
            >
              Transcript
            </button>
            {related.length > 0 && openRelated && (
              <button
                id="clip-tab-next"
                role="tab"
                aria-selected={tab === "next"}
                aria-controls="clip-panel-next"
                tabIndex={tab === "next" ? 0 : -1}
                onClick={() => {
                  setTab("next");
                  track("clip_tab", { tab: "up_next", clip_id: clip.id });
                }}
              >
                Up next
              </button>
            )}
          </div>
          {tab === "transcript" ? (
            <div
              id="clip-panel-transcript"
              role="tabpanel"
              aria-labelledby="clip-tab-transcript"
              className="clip-panel"
            >
              {!segments ? (
                <p className="transcript-empty" role="status">Loading transcript…</p>
              ) : segments.length === 0 ? (
                <p className="transcript-empty">No spoken transcript for this clip.</p>
              ) : (
                <div className="cues" data-moment-tick={momentTick}>
                  {lines.map((s, i) => {
                    const bookmarked = hasMoment(clip.id, s.t);
                    return (
                      <div
                        className="cue-item"
                        key={i}
                        ref={(el) => {
                          cueRefs.current[i] = el;
                        }}
                        aria-current={activeCue === i ? "time" : undefined}
                      >
                        <button
                          className="cue-row"
                          type="button"
                          aria-label={`Play from ${clock(s.t)}: ${s.text}`}
                          onClick={() => seek(s.t)}
                        >
                          <time>{clock(s.t)}</time>
                          <span>
                            {s.label && <b className="cue-speaker">{s.label}</b>}
                            {s.text}
                          </span>
                        </button>
                        <span className="cue-tools">
                          <button
                            type="button"
                            className="cue-tool"
                            aria-label={`Copy quote at ${clock(s.t)}`}
                            title="Copy quote and link"
                            onClick={() => {
                              const url =
                                location.origin +
                                "/?clip=" +
                                clip.id +
                                (Math.floor(s.t) > 0 ? "&t=" + Math.floor(s.t) : "");
                              const by = s.speaker || "Clip credit · " + (clip.people.join(" & ") || "Unattributed");
                              const quote = `"${s.text}" — ${by} (${clock(s.t)}) ${url}`;
                              void navigator.clipboard
                                ?.writeText(quote)
                                .then(() => {
                                  setCopiedCue(i);
                                  track("share", { method: "cue_quote", item_id: clip.id });
                                  setTimeout(() => setCopiedCue((curr) => (curr === i ? -1 : curr)), 1600);
                                })
                                .catch(() => {});
                            }}
                          >
                            {copiedCue === i ? <Check size={13} /> : <Copy size={13} />}
                          </button>
                          <button
                            type="button"
                            className="cue-tool"
                            aria-pressed={bookmarked}
                            aria-label={bookmarked ? `Remove bookmark at ${clock(s.t)}` : `Bookmark moment at ${clock(s.t)}`}
                            title={bookmarked ? "Bookmarked" : "Bookmark moment"}
                            onClick={() => {
                              const added = toggleMoment({
                                clipId: clip.id,
                                t: s.t,
                                text: s.text,
                                founder: s.speaker || "Clip credit · " + (clip.people.join(" & ") || "Unattributed"),
                                title,
                              });
                              if (added) track("passage_save", { clip_id: clip.id, item: "transcript" });
                            }}
                          >
                            <Bookmark size={13} fill={bookmarked ? "currentColor" : "none"} />
                          </button>
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div
              id="clip-panel-next"
              role="tabpanel"
              aria-labelledby="clip-tab-next"
              className="clip-panel up-next"
            >
              <ul>
                {related.map((c) => (
                  <li key={c.id}>
                    <button
                      onClick={() => {
                        track("select_up_next", { clip_id: c.id, from_clip: clip.id });
                        openRelated?.(c.id);
                      }}
                    >
                      <span className="up-next-art">
                        <CoverArt clip={c} />
                        {c.seconds > 0 && <span className="duration">{clock(c.seconds)}</span>}
                      </span>
                      <span className="up-next-copy">
                        <strong>{displayTitle(c)}</strong>
                        {c.people.length > 0 && <small>{c.people.join(" & ")}</small>}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
