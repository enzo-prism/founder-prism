import { cancelPreparation, preparePlayback } from "../preparePlayback";
import { Play, TrendingUp } from "lucide-react";
import { CoverArt } from "../CoverArt";
import { companies } from "../companyCredits";
import { displayTitle } from "../discovery";
import { clock, type Clip } from "../types";

export function Card({
  c,
  curated,
  hit,
  open,
}: {
  c: Clip;
  curated: boolean;
  hit?: { t?: number; passage?: string };
  open: () => void;
}) {
  const title = displayTitle(c);
  const source = c.sources[0];
  return (
    <article className="clip-card">
      <button
        className="card-open" onClick={open} data-glow
        data-prime-clip={source.standbyBytes ? c.id : undefined}
        data-prime-bytes={source.standbyBytes}
        onPointerEnter={() => preparePlayback(source)} onFocus={() => preparePlayback(source)}
        onPointerLeave={() => cancelPreparation(source.playbackUrl)} onBlur={() => cancelPreparation(source.playbackUrl)}
      >
        <div className="card-image">
          <CoverArt
            key={curated ? "portrait" : "still"}
            clip={c}
            curated={curated}
          />
          {c.tags?.includes("Popular") && (
            <span className="popular-tag">
              <TrendingUp size={12} /> Popular
            </span>
          )}
          {c.seconds > 0 && (
            <span className="duration">{clock(c.seconds)}</span>
          )}
          <span className="card-play">
            <Play size={12} fill="currentColor" />
            <span className="card-play-label" aria-hidden="true">
              Play
            </span>
          </span>
        </div>
        <h3>{title}</h3>
        {c.people.length > 0 && (
          <p className="card-person">
            {c.people.map((name) => {
              const credit = companies.get(name);
              return (
                <span className="card-byline" key={name}>
                  {name}
                  {credit && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="sr-only">, founder of </span>
                      {credit.company}
                    </>
                  )}
                </span>
              );
            })}
          </p>
        )}
        {hit?.passage && (
          <p className="card-passage">
            <span className="card-at">
              <Play size={9} fill="currentColor" /> {clock(hit.t ?? 0)}
            </span>
            “{hit.passage}”
          </p>
        )}
      </button>
    </article>
  );
}
