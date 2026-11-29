import { clipUrl, clock } from "../shared/clipMarkdown.mjs";
import { SITE_ORIGIN } from "../shared/seo.mjs";
import { playbackUrls } from "./playback.mjs";

// The watch page and its video sitemap entry must describe the same rendition.
export function videoDetails(clip, title) {
  const people = clip.people.join(", ");
  const description = title + " · " + clock(clip.seconds) +
    (people ? " video credited to " + people : " archive video") +
    (clip.segments.length ? ", with a timestamped transcript." : ".");
  return {
    name: title,
    description,
    url: clipUrl(SITE_ORIGIN, clip.id),
    contentUrl: playbackUrls(clip.sources[0], SITE_ORIGIN).video,
    ...(clip.poster && { thumbnailUrl: SITE_ORIGIN + "/stills/" + clip.id + ".webp" }),
  };
}
