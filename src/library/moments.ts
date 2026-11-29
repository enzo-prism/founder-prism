// Bookmarked transcript moments stored locally in this browser (no login).
// Exportable as Markdown for Notion, Claude, Codex, or any personal Second Brain.
import { clock } from "../types";

const KEY = "founder-prism:moments";
const EVENT = "fp-moments-change";

export type SavedMoment = {
  clipId: string;
  t: number;
  text: string;
  founder: string;
  title: string;
  savedAt: number;
};

const momentKey = (clipId: string, t: number) => clipId + "@" + Math.floor(t);

export function readMoments(): SavedMoment[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (m): m is SavedMoment =>
        !!m &&
        typeof m.clipId === "string" &&
        typeof m.t === "number" &&
        typeof m.text === "string",
    );
  } catch {
    return [];
  }
}

export function hasMoment(clipId: string, t: number): boolean {
  const key = momentKey(clipId, t);
  return readMoments().some((m) => momentKey(m.clipId, m.t) === key);
}

export function toggleMoment(moment: Omit<SavedMoment, "savedAt">): boolean {
  const key = momentKey(moment.clipId, moment.t);
  const current = readMoments();
  const exists = current.some((m) => momentKey(m.clipId, m.t) === key);
  const next = exists
    ? current.filter((m) => momentKey(m.clipId, m.t) !== key)
    : [{ ...moment, t: Math.floor(moment.t), savedAt: Date.now() }, ...current].slice(0, 100);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    /* storage blocked */
  }
  return !exists;
}

export function onMomentsChange(listener: () => void) {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

export function exportMomentsMarkdown(origin: string): string {
  const moments = readMoments();
  const lines = [
    "# Saved Founder Prism Moments",
    "",
    `${moments.length} saved quote${moments.length === 1 ? "" : "s"} from Founder Prism (${origin}).`,
    "",
  ];
  for (const m of moments) {
    const url = origin + "/?clip=" + m.clipId + (m.t > 0 ? "&t=" + m.t : "");
    lines.push(
      `## ${m.title}${m.founder ? ` — ${m.founder}` : ""}`,
      `> "${m.text}"`,
      `Watch at [${clock(m.t)}](${url}) · [Transcript](${origin}/clips/${m.clipId}.md?t=${m.t})`,
      "",
    );
  }
  return lines.join("\n");
}
