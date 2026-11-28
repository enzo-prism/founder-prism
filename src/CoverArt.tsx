import { useState } from "react";
import { Film } from "lucide-react";
import { clipPortrait } from "./portraitCredits";
import { still, type Clip } from "./types";

export function CoverArt({
  clip,
  curated = false,
}: {
  clip: Clip;
  curated?: boolean;
}) {
  const portrait = curated ? clipPortrait(clip.people) : undefined;
  const [failed, setFailed] = useState<"portrait" | "still" | null>(null);
  const painted = portrait && !failed;
  if (failed === "still" || (!painted && !clip.poster))
    return <Film aria-hidden="true" />;
  const url = painted ? portrait.image : still(clip);
  return (
    <span className="cover-art" aria-hidden="true">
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
