export type Platform = "TikTok" | "Instagram";
export type Source = {
  platform: Platform;
  id: string;
  url: string;
  date: string;
  carousel?: boolean;
  slide?: number;
  playbackUrl?: string;
  preloadBytes?: number;
  standbyBytes?: number;
  archiveUrl: string;
  downloadUrl: string;
  bytes: number;
  sha256: string;
  views?: number;
  viewsAsOf?: string;
  viewsPostId?: string;
};
export type Cue = { t: number; text: string };
export type Clip = {
  id: string;
  title: string;
  people: string[];
  topicLabel?: string;
  companyCredits?: Record<string, string>;
  tags?: string[];
  credit: string;
  creditSources?: string[];
  review: string;
  date: string;
  seconds: number;
  sources: Source[];
  // Transcript cues load with the clip; the library list carries only a count.
  segments?: Cue[];
  cues?: number;
  poster: boolean;
};
export function clock(seconds: number) {
  return (
    Math.floor(seconds / 60) +
    ":" +
    String(Math.floor(seconds % 60)).padStart(2, "0")
  );
}
export function still(clip: Clip) {
  return "/stills/" + clip.id + ".webp";
}

export function shortDate(date?: string) {
  if (!date) return "";
  const d = new Date(date + "T12:00:00");
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
