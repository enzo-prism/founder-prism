import { displayTitle } from "./discovery";
import { clipPortrait } from "./portraitCredits";
import { useRef, useState } from "react";
import { Bookmark, Download, FileText, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { clock, still, type Clip } from "./types";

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
  const [activeCue, setActiveCue] = useState(-1);
  function highlightCue(time: number) {
    const index = clip.segments.findLastIndex((cue) => cue.t <= time);
    setActiveCue(index);
  }
  const transcript = "/transcripts/" + clip.id;
  function seek(t: number) {
    position.current = t;
    highlightCue(t);
    setFallback(false);
    if (video.current) {
      video.current.currentTime = t;
      void video.current.play().catch(() => {});
    }
  }
  const title = displayTitle(clip);
  const portrait = clipPortrait(clip.people);
  const poster = portrait?.includeSharedClips
    ? portrait.image
    : clip.poster ? still(clip) : undefined;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="clip-dialog" finalFocus={false}>
        <div className="player-pane">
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
              key={source.id}
              ref={video}
              src={
                "/api/video?id=" +
                (source.platform === "TikTok" ? "tt-" : "ig-") +
                source.id
              }
              poster={poster}
              controls
              autoPlay
              playsInline
              preload="metadata"
              aria-label={title}
              onError={() => {
                setActiveCue(-1);
                setFallback(true);
              }}
              onTimeUpdate={(event) =>
                highlightCue(event.currentTarget.currentTime)
              }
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
        </div>
        <div className="clip-copy">
          <DialogTitle className="detail-heading">{title}</DialogTitle>
          {(clip.people.length > 0 || clip.tags?.includes("Popular")) && (
            <div className="credits">
              {clip.people.map((name) => (
                <button key={name} onClick={() => founder(name)}>
                  {name}
                </button>
              ))}
              {clip.tags?.includes("Popular") && (
                <span className="detail-popular">Popular</span>
              )}
            </div>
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
                  position.current =
                    video.current?.currentTime ?? position.current;
                  setSource(clip.sources.find((s) => s.id === e.target.value)!);
                  setFallback(false);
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
          <div className="transcript-head">
            <h3>Transcript</h3>
            <a className="transcript-link" href={transcript + ".txt"} download>
              <FileText size={14} />
              Download TXT
            </a>
          </div>
          {clip.segments.length === 0 ? (
            <p className="transcript-empty">No spoken transcript available.</p>
          ) : (
            <div className="cues">
              {clip.segments.map((s, i) => (
                <button
                  className="cue-row"
                  key={i}
                  aria-current={activeCue === i ? "time" : undefined}
                  aria-label={`Play from ${clock(s.t)}: ${s.text}`}
                  onClick={() => seek(s.t)}
                >
                  <time>
                    <Play size={9} />
                    {clock(s.t)}
                  </time>
                  <span>{s.text}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
