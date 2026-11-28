import { useState } from "react";
import { Film } from "lucide-react";
import { portraitCredits } from "./portraitCredits";
import { still, type Clip } from "./types";

export function CoverArt({ clip }: { clip: Clip }) {
  const portrait =
    clip.people.length === 1 ? portraitCredits.get(clip.people[0]) : undefined;
  const [failed, setFailed] = useState<"portrait" | "still" | null>(null);
  const painted = portrait && !failed;
  if (failed === "still" || (!painted && !clip.poster))
    return <Film aria-hidden="true" />;
  const url = painted ? portrait.image : still(clip);
  return (
    <span
      className={"cover-art" + (painted ? "" : " archive-paint")}
      aria-hidden="true"
    >
      <img
        loading="lazy"
        decoding="async"
        src={url}
        alt=""
        onError={() => setFailed(painted ? "portrait" : "still")}
      />
    </span>
  );
}
