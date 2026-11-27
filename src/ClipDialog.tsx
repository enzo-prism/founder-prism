import { useRef, useState } from "react";
import {
  ArrowUpRight,
  Bookmark,
  Download,
  FileText,
  Play,
  MonitorPlay,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { clock, dateLabel, still, type Clip } from "./types";

export function ClipDialog({
  clip,
  saved,
  toggle,
  close,
  founder,
}: {
  clip: Clip;
  saved: boolean;
  toggle: () => void;
  close: () => void;
  founder: (name: string) => void;
}) {
  const [source, setSource] = useState(clip.sources[0]);
  const [fallback, setFallback] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const initial = Number(new URLSearchParams(location.search).get("t"));
  const position = useRef(Number.isFinite(initial) ? Math.max(0, initial) : 0);
  const transcript = "/transcripts/" + clip.id;
  function seek(t: number) {
    position.current = t;
    setFallback(false);
    if (video.current) {
      video.current.currentTime = t;
      void video.current.play().catch(() => {});
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="clip-dialog">
        <div className="player-pane">
          {fallback ? (
            <iframe
              key={source.id}
              src={source.archiveUrl.replace(/\/view$/, "/preview")}
              allow="autoplay; encrypted-media; fullscreen"
              allowFullScreen
              title={"Archive player for " + clip.title}
            />
          ) : (
            <video
              key={source.id}
              ref={video}
              src={
                "/api/video?id=" +
                (source.platform === "TikTok" ? "tt-" : "ig-") +
                source.id
              }
              poster={clip.poster ? still(clip) : undefined}
              controls
              autoPlay
              playsInline
              preload="metadata"
              aria-label={clip.title}
              onError={() => setFallback(true)}
              onLoadedMetadata={(e) => {
                if (position.current > 0)
                  e.currentTarget.currentTime = Math.min(
                    position.current,
                    e.currentTarget.duration || position.current,
                  );
              }}
            >
              {clip.segments.length > 0 && (
                <track
                  kind="captions"
                  src={transcript + ".vtt"}
                  srcLang="en"
                  label="Archive transcript"
                />
              )}
            </video>
          )}
          <div className="source-bar">
            <button onClick={() => setFallback(!fallback)}>
              <MonitorPlay size={14} />{" "}
              {fallback ? "Standard player" : "Alternate player"}
            </button>
            <a href={source.archiveUrl} target="_blank" rel="noreferrer">
              Open video <ArrowUpRight size={12} />
            </a>
          </div>
        </div>
        <div className="clip-copy">
          <div className="eyebrow">
            From the archive{clip.tags?.includes("Popular") && " · Popular"}
          </div>
          <DialogTitle className="detail-heading">{clip.title}</DialogTitle>
          <DialogDescription>
            {dateLabel(clip.date)} · {clock(clip.seconds)}
          </DialogDescription>
          <div className="credits">
            {clip.people.map((p) => (
              <button key={p} onClick={() => founder(p)}>
                {p}
              </button>
            ))}
          </div>
          {clip.credit && <p className="detail-note">{clip.credit}</p>}
          {clip.creditSources && (
            <details className="credit-sources">
              <summary>Attribution sources</summary>
              <ul>
                {clip.creditSources.map((url) => (
                  <li key={url}>
                    <a href={url} target="_blank" rel="noreferrer">
                      {new URL(url).hostname.replace(/^www\./, "")}{" "}
                      <ArrowUpRight size={12} />
                    </a>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <div className="clip-actions">
            <a href={source.downloadUrl} download>
              <Download size={15} />
              Download video
            </a>
            <Button variant="outline" onClick={toggle} aria-pressed={saved}>
              <Bookmark fill={saved ? "currentColor" : "none"} />
              {saved ? "Saved" : "Save"}
            </Button>
            {clip.sources.length > 1 && (
              <select
                aria-label="Video version"
                value={source.id}
                onChange={(e) => {
                  setSource(clip.sources.find((s) => s.id === e.target.value)!);
                  setFallback(false);
                  position.current = 0;
                }}
              >
                {clip.sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.platform} version
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="originals">
            {clip.sources
              .filter((s) => s.url)
              .map((s) => (
                <a key={s.id} href={s.url} target="_blank" rel="noreferrer">
                  {s.platform}
                  {s.slide ? " · slide " + s.slide : ""}
                  {s.views != null && (
                    <span title={`Views as of ${s.viewsAsOf}`}>
                      {" · "}
                      {s.views.toLocaleString("en-US")}{" "}
                      {s.carousel ? "post views" : "views"}
                    </span>
                  )}
                  <ArrowUpRight size={12} />
                </a>
              ))}
          </div>
          <div className="transcript-head">
            <h3>Transcript</h3>
            <a className="transcript-link" href={transcript + ".txt"} download>
              <FileText size={14} />
              Download TXT
            </a>
          </div>
          <p className="detail-note">{clip.review}</p>
          {clip.segments.length > 0 && (
            <div className="cues">
              {clip.segments.map((s, i) => (
                <p key={i}>
                  <time>
                    <button
                      onClick={() => seek(s.t)}
                      aria-label={"Play from " + clock(s.t)}
                    >
                      <Play size={9} />
                      {clock(s.t)}
                    </button>
                  </time>
                  <span>{s.text}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
