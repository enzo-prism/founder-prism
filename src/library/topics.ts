import type { Clip } from "../types";

// Topic rows for the library. Each clip in public/data/topics.json carries up
// to three topic ids (most relevant first), a usefulness score from 0 to 3 and
// a short headline that states the lesson.
export type TopicId =
  | "ideas"
  | "product"
  | "growth"
  | "hiring"
  | "leadership"
  | "fundraising"
  | "strategy"
  | "resilience"
  | "mindset"
  | "ai"
  | "wealth"
  | "life"
  | "stories";
export type Topic = { id: TopicId; title: string; label: string; note: string };
export type ClipTopics = { t: TopicId[]; s: number; h: string };
export type TopicData = { topics: Topic[]; clips: Record<string, ClipTopics> };

const empty: TopicData = { topics: [], clips: {} };
let current = empty;

export async function loadTopics() {
  const response = await fetch("/data/topics.json");
  if (!response.ok) throw Error("topics");
  current = (await response.json()) as TopicData;
  return current;
}
export const topicsFor = (id: string) => current.clips[id];
// Clips that teach nothing (promos, film scenes) keep their original caption.
export const hookFor = (id: string) => {
  const meta = current.clips[id];
  return meta && meta.s >= 1 ? meta.h : undefined;
};

export const clipViews = (clip: Clip) =>
  Math.max(0, ...clip.sources.map((source) => source.views ?? 0));

// Strongest lessons first, then reach, then recency.
export function rank(clips: Clip[], topic?: TopicId) {
  const weight = (clip: Clip) => {
    const meta = current.clips[clip.id];
    if (!meta) return 0;
    return meta.s * 2 + (topic && meta.t[0] === topic ? 1 : 0);
  };
  return [...clips].sort(
    (a, b) =>
      weight(b) - weight(a) ||
      clipViews(b) - clipViews(a) ||
      b.date.localeCompare(a.date),
  );
}

export function topicSize(catalog: Clip[], topic: TopicId) {
  return catalog.filter((clip) => {
    const meta = current.clips[clip.id];
    return meta && meta.s >= 1 && meta.t.includes(topic);
  }).length;
}

export function inTopic(clip: Clip, topic: TopicId) {
  const meta = current.clips[clip.id];
  return !!meta && meta.s >= 1 && meta.t.includes(topic);
}

// Rows lead with clips whose main subject is the topic, then add strong clips
// that also teach it. No founder appears twice in a row of three cards.
export function topicRow(
  catalog: Clip[],
  topic: TopicId,
  limit = 24,
  used = new Set<string>(),
) {
  const primary = catalog.filter((clip) => {
    const meta = current.clips[clip.id];
    return meta && meta.t[0] === topic && meta.s >= 1;
  });
  const secondary = catalog.filter((clip) => {
    const meta = current.clips[clip.id];
    return meta && meta.t[0] !== topic && meta.t.includes(topic) && meta.s >= 2;
  });
  const fresh = (clips: Clip[]) => clips.filter((clip) => !used.has(clip.id));
  const row = diversify([...fresh(rank(primary, topic)), ...fresh(rank(secondary, topic))], limit);
  for (const clip of row) used.add(clip.id);
  return row;
}

export function diversify(clips: Clip[], limit: number) {
  const pool = [...clips];
  const out: Clip[] = [];
  const seen = new Set<string>();
  while (out.length < limit && pool.length) {
    const recent = out.slice(-2).flatMap((clip) => clip.people);
    let index = pool.findIndex(
      (clip) => !clip.people.some((person) => recent.includes(person)),
    );
    if (index < 0) index = 0;
    const [clip] = pool.splice(index, 1);
    // The same recording can be archived twice (reposts): same people, same length.
    const key = clip.people.join("+") + ":" + clip.seconds;
    if (seen.has(clip.id) || seen.has(key)) continue;
    seen.add(clip.id);
    seen.add(key);
    out.push(clip);
  }
  return out;
}

