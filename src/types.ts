export type Platform = "TikTok" | "Instagram";
export type Source = {
  platform: Platform;
  id: string;
  url: string;
  date: string;
  carousel?: boolean;
  slide?: number;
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
  tags?: string[];
  credit: string;
  creditSources?: string[];
  review: string;
  date: string;
  seconds: number;
  sources: Source[];
  segments: Cue[];
  poster: boolean;
};
export function clock(seconds: number) {
  return (
    Math.floor(seconds / 60) +
    ":" +
    String(Math.floor(seconds % 60)).padStart(2, "0")
  );
}
export function dateLabel(iso: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(iso));
}
export function still(clip: Clip) {
  return "/stills/" + clip.id + ".webp";
}
