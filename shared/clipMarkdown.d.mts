export type MarkdownCue = { t: number; text: string };
export type SpeakerLine = MarkdownCue & { speaker: string | null; label: string | null };
export type MarkdownClip = {
  id: string;
  people: string[];
  date: string;
  seconds: number;
  credit?: string;
  review?: string;
  sources: { platform: string; url?: string }[];
};
export function clock(seconds: number): string;
export function speakerLines(cues: MarkdownCue[], isSpeaker: (name: string) => boolean): SpeakerLine[];
export function clipUrl(base: string, id: string, at?: number): string;
export function markdownUrl(base: string, id: string, at?: number): string;
export function momentOf(lines: SpeakerLine[], at?: number): SpeakerLine[] | null;
export function clipMarkdown(input: {
  clip: MarkdownClip;
  title: string;
  cues: MarkdownCue[];
  base: string;
  at?: number;
  companyOf?: (name: string) => string | undefined;
}): string;
