import { reviewedDecision, decisionContext, guidanceFor } from "./reviewed-decisions.mjs";
import { createHash } from "node:crypto";
import { playbackUrls } from "./playback.mjs";
import { readFileSync } from "node:fs";
import { catalog } from "./catalog.mjs";
import {
  matchesSource,
  mostViewedSource,
  popularThreshold,
} from "../shared/popularity.mjs";
import { coverage, createIndex, fold, inferTopics, parseQuery as parse, relatedTerms } from "./search.mjs";
import { semanticIndex } from "./semantic.mjs";
import { slugify } from "../shared/slug.mjs";

export { fold, slugify };
const read = (name) =>
  JSON.parse(
    readFileSync(new URL("../public/data/" + name, import.meta.url), "utf8"),
  );
const companies = read("founder-companies.json");
const estimates = read("net-worth.json");
const topicData = read("topics.json");
const picks = read("everyone.json");
const quotes = read("quotes.json");
const portraits = read("portraits.json");

export const clips = [...catalog].sort(
  (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id),
);
export const snapshot = clips[0]?.date ?? "2026-11-27";
export const byId = new Map(clips.map((c) => [c.id, c]));
export const topics = topicData.topics;
export const topicIds = topics.map((t) => t.id);
const topicTitle = new Map(topics.map((t) => [t.id, t.title]));
const meta = (c) => topicData.clips[c.id] ?? { t: [], s: 1, h: "" };
const pickTitle = new Map(picks.map((p) => [p.clipId, p.title]));
export const views = (c, platform) =>
  mostViewedSource(c.sources, platform)?.views ?? 0;
// The lesson a clip teaches: the hand-written pick title, else the headline
// written from the transcript. Promos and film scenes (usefulness 0) have none.
export const lessonOf = (c) =>
  pickTitle.get(c.id) ?? (meta(c).s >= 1 ? meta(c).h : null);
// Transcript cues carry "Name:" or "Speaker B (unidentified):" prefixes.
export const spoken = (text) => text.replace(/^[^:]{2,60}:\s+/, "");
const speakerOf = (text) => /^([^:]{2,60}):\s+/.exec(text)?.[1] ?? null;
// A credit is not evidence of who spoke. Preserve cue labels as supplied.
export function attributionFor(clip, text) {
  if (/unidentified|unassigned speaker/i.test(text)) return "Includes unidentified speech";
  const labels = clip.people.filter(person => text.startsWith(person + ": ") || text.includes(" " + person + ": "));
  return labels.length ? "Transcript labels · " + labels.join(" & ") : "Speaker not identified in this passage";
}

export const stamp = (s) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");

// ---------- Directory ----------
const directory = new Map();
for (const c of clips)
  for (const person of new Set(c.people))
    directory.set(person, (directory.get(person) ?? 0) + 1);
const soloPreviews = new Map();
for (const clip of clips)
  if (clip.poster && clip.people.length === 1 && !soloPreviews.has(clip.people[0]))
    soloPreviews.set(clip.people[0], clip.id);

export const people = [...directory]
  .sort((a, b) => a[0].localeCompare(b[0]))
  .map(([name, count]) => {
    const credit = companies[name];
    return {
      name,
      slug: slugify(name),
      clips: count,
      previewClipId: soloPreviews.get(name) ?? null,
      ...(credit && { company: credit.company, source: credit.source }),
      companies: credit
        ? [
            { company: credit.company, source: credit.source },
            ...(credit.additional ?? []),
          ]
        : [],
      netWorth: estimates[name] ?? null,
    };
  });
const personByName = new Map(people.map((p) => [fold(p.name), p]));
export const personBySlug = new Map(people.map((p) => [p.slug, p]));
const companyToPeople = new Map();
for (const p of people) {
  for (const c of p.companies) {
    const key = fold(c.company).trim();
    if (!key) continue;
    const list = companyToPeople.get(key) ?? [];
    if (!list.includes(p)) list.push(p);
    companyToPeople.set(key, list);
  }
}

function editDistance(a, b, maxDist = 2) {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const prev = new Int16Array(b.length + 1);
  const curr = new Int16Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxDist) return maxDist + 1;
    prev.set(curr);
  }
  return prev[b.length];
}

// Resolve "chesky", "Brian Chesky", "Airbnb" or minor typos ("Jenson Huang")
// to one directory name.
export function resolveFounder(input) {
  const q = fold(input.trim());
  if (!q) return { matches: [] };
  if (q === "unattributed") return { name: "Unattributed", matches: [] };
  const exact = personByName.get(q);
  if (exact) return { name: exact.name, matches: [exact] };
  const bySlug = personBySlug.get(slugify(q));
  if (bySlug) return { name: bySlug.name, matches: [bySlug] };
  const parts = q.split(/\s+/);
  const matches = people.filter((p) => {
    const name = fold(p.name);
    return parts.every((part) => name.split(/\s+/).some((w) => w.startsWith(part)));
  });
  if (matches.length === 1) return { name: matches[0].name, matches };
  if (matches.length > 1)
    return { matches: matches.sort((a, b) => b.clips - a.clips).slice(0, 8) };
  // Company name lookup (e.g. "Airbnb" -> Brian Chesky, "Apple" -> candidates).
  const byCompany = companyToPeople.get(q);
  if (byCompany?.length === 1) return { name: byCompany[0].name, matches: byCompany };
  if (byCompany && byCompany.length > 1)
    return { matches: [...byCompany].sort((a, b) => b.clips - a.clips).slice(0, 8), byCompany: true };
  // Fuzzy typo fallback (e.g. "Jenson Huang" -> "Jensen Huang").
  if (q.length >= 4) {
    const limit = q.length >= 7 ? 2 : 1;
    let bestDist = limit + 1;
    let fuzzy = [];
    for (const p of people) {
      const full = fold(p.name);
      let d = editDistance(q, full, limit);
      if (parts.length === 1) {
        for (const w of full.split(/\s+/))
          if (w.length >= 4) d = Math.min(d, editDistance(q, w, limit));
      }
      if (d < bestDist) {
        bestDist = d;
        fuzzy = [p];
      } else if (d === bestDist && d <= limit) {
        fuzzy.push(p);
      }
    }
    if (fuzzy.length === 1) return { name: fuzzy[0].name, matches: fuzzy };
    if (fuzzy.length > 1)
      return { matches: fuzzy.sort((a, b) => b.clips - a.clips).slice(0, 6), fuzzy: true };
  }
  return { matches: [] };
}

// ---------- Records ----------
export function summary(c, base) {
  const m = meta(c);
  const top = mostViewedSource(c.sources);
  return {
    id: c.id,
    title: c.title,
    lesson: lessonOf(c),
    people: c.people,
    topics: m.t,
    usefulness: m.s,
    date: c.date,
    seconds: c.seconds,
    views: top?.views ?? null,
    viewsAsOf: top?.viewsAsOf ?? null,
    tags: c.tags ?? [],
    platforms: [...new Set(c.sources.map((s) => s.platform))],
    credit: c.credit,
    review: c.review,
    url: base + "/?clip=" + c.id,
  };
}
export function detail(c, base) {
  return {
    ...summary(c, base),
    creditSources: c.creditSources,
    sources: c.sources.map((source) => ({
      ...source,
      playbackUrl: playbackUrls(source, base).video,
    })),
    transcript: {
      text: base + "/transcripts/" + c.id + ".txt",
      json: base + "/transcripts/" + c.id + ".json",
      webvtt: base + "/transcripts/" + c.id + ".vtt",
      cueCount: c.segments.length,
    },
    poster: c.poster ? base + "/stills/" + c.id + ".webp" : null,
  };
}
export function transcriptText(c) {
  return c.segments.map((s) => "[" + stamp(s.t) + "] " + s.text).join("\n");
}
export function paginate(arr, offset, limit) {
  return {
    total: arr.length,
    offset,
    nextOffset: offset + limit < arr.length ? offset + limit : null,
    items: arr.slice(offset, offset + limit),
  };
}

// ---------- Filters ----------
function filterFor({ founder, topic, platform, category, maxSeconds, excludeIds }) {
  const name = founder ? resolveFounder(founder).name : undefined;
  if (founder && !name) return { error: founderError(founder) };
  const excluded = excludeIds?.length ? new Set(excludeIds) : null;
  return {
    name,
    test: (c) =>
      (!excluded || !excluded.has(c.id)) &&
      (!name ||
        (name === "Unattributed"
          ? c.people.length === 0
          : c.people.includes(name))) &&
      (!topic || (meta(c).s >= 1 && meta(c).t.includes(topic))) &&
      (!maxSeconds || (c.seconds > 0 && c.seconds <= maxSeconds)) &&
      matchesSource(c.sources, platform, category),
  };
}
function founderError(founder) {
  const { matches, byCompany } = resolveFounder(founder);
  return matches.length
    ? (byCompany
        ? "Multiple founders are credited for " + JSON.stringify(founder) + ": "
        : "More than one person matches " + JSON.stringify(founder) + ": ") +
        matches.map((m) => m.name).join(", ") +
        ". Pass one exact name."
    : "No person named " +
        JSON.stringify(founder) +
        " is in the archive. Find the exact name with list_founders.";
}

// ---------- Indexes ----------
const clipIndex = createIndex(
  clips.map((c) => ({
    fields: [
      [lessonOf(c) ?? "", 3],
      [c.title, 2],
      [c.people.join(" "), 2],
      [meta(c).t.map((t) => topicTitle.get(t)).join(" "), 1],
      [c.segments.map((s) => spoken(s.text)).join(" "), 1],
    ],
  })),
);
// Passages are windows of consecutive cues long enough to hold a thought.
export const windows = [];
export const windowsOf = new Map();
clips.forEach((c, clipIndexNo) => {
  const list = [];
  for (let i = 0; i < c.segments.length; i++) {
    let j = i;
    let count = spoken(c.segments[i].text).split(/\s+/).length;
    while (j + 1 < c.segments.length && j - i < 2 && count < 28) {
      j++;
      count += spoken(c.segments[j].text).split(/\s+/).length;
    }
    const text = c.segments
      .slice(i, j + 1)
      .map((s) => spoken(s.text))
      .join(" ");
    list.push(windows.length);
    windows.push({ clip: clipIndexNo, from: i, to: j, text, folded: fold(text) });
    if (j === c.segments.length - 1) break;
  }
  windowsOf.set(clipIndexNo, list);
});
const passageIndex = createIndex(
  windows.map((w) => ({ fields: [[w.text, 1]] })),
  { b: 0.5 },
);

// Questions each clip answers, written ahead of time from its lesson in
// data/questions.json. People ask questions, so a question often sits closer
// to another question than to the words a founder used in reply. Clips without
// any still rank by their transcript. `asked` holds each wording once, with
// the clips it belongs to in `askedOf`.
const askedOf = new Map();
for (const [id, list] of Object.entries(JSON.parse(readFileSync(new URL("./data/questions.json", import.meta.url), "utf8")))) {
  const ci = clips.findIndex((c) => c.id === id);
  if (ci < 0) continue;
  for (const question of list) askedOf.set(question, [...(askedOf.get(question) ?? []), ci]);
}
const asked = [...askedOf.keys()];
const askedTexts = {
  questions: asked,
  questionsFingerprint: createHash("sha256").update(JSON.stringify(asked)).digest("hex").slice(0, 32),
};

// The texts embedded for meaning-based search, in index order, and a
// fingerprint that tells when stored vectors no longer match the catalog.
let texts;
export function embeddingTexts() {
  if (texts) return texts;
  const lessons = clips.map((c) => [lessonOf(c) ?? "", c.title].filter(Boolean).join(". "));
  const whole = clips.map((c, i) => lessons[i] + ". " + c.segments.map((s) => spoken(s.text)).join(" "));
  const windowTexts = windows.map((w) => w.text);
  const fingerprint = createHash("sha256")
    .update(JSON.stringify([windowTexts, lessons, whole]))
    .digest("hex")
    .slice(0, 32);
  return (texts = { windows: windowTexts, lessons, clips: whole, fingerprint, ...askedTexts });
}

const parseQuery = (query) => {
  const parsed = parse(query);
  return { ...parsed, topics: inferTopics(parsed.terms, clipIndex.idf) };
};

// Usefulness, topic fit and reach nudge the text score.
function prior(c, query, weight = 1) {
  const m = meta(c);
  let p = 0.55 + 0.15 * m.s;
  if (query.topics.length) {
    if (query.topics.includes(m.t[0])) p *= 1.3;
    else if (m.t.some((t) => query.topics.includes(t))) p *= 1.12;
  }
  p *= 1 + 0.025 * Math.log10(1 + views(c));
  return 1 + (p - 1) * weight;
}

function rankClips(query, test) {
  const hits = clipIndex.score(query.terms, (i) => test(clips[i]));
  return [...hits]
    .map(([i, hit]) => {
      const c = clips[i];
      const phrase =
        query.phrase.length > 6 &&
        fold([lessonOf(c) ?? "", c.title].join(" ")).includes(query.phrase)
          ? 1.4
          : 1;
      return {
        i,
        c,
        matched: hit.matched,
        score: hit.score * coverage(hit.matched, query.core, clipIndex.idf) * prior(c, query) * phrase,
      };
    })
    .sort((a, b) => b.score - a.score);
}

// Best passage windows inside the given clips.
function rankWindows(query, allowClip, exact) {
  const out = [];
  if (exact) {
    windows.forEach((w, wi) => {
      if (allowClip(w.clip) && w.folded.includes(query.phrase))
        out.push({ wi, w, score: 1 + prior(clips[w.clip], query, 0.5) });
    });
  } else {
    const hits = passageIndex.score(query.terms, (wi) => allowClip(windows[wi].clip));
    for (const [wi, hit] of hits) {
      const w = windows[wi];
      out.push({
        wi,
        w,
        score:
          hit.score *
          coverage(hit.matched, query.core, passageIndex.idf) *
          prior(clips[w.clip], query, 0.5) *
          (query.phrase.length > 4 && w.folded.includes(query.phrase) ? 1.6 : 1),
      });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

// Cues often begin or end mid-sentence. Widen a passage by up to two cues on
// each side so it starts and ends on a sentence boundary, and drop a leading
// cue that is only filler ("Uh.").
const ends = (text) => /[.?!…]["”’)]?\s*$/.test(text);
const filler = /^(?:(?:uh|um|so|and|in|yeah|okay|ok|like|you know|i mean)[\s,.]*)+$/i;
function sentenceBounds(c, from, to) {
  const s = c.segments;
  const words = () => s.slice(from, to + 1).reduce((n, cue) => n + spoken(cue.text).split(/\s+/).length, 0);
  for (let k = 0; k < 2 && from > 0 && !ends(spoken(s[from - 1].text)) && words() < 90; k++) from--;
  for (let k = 0; k < 2 && to < s.length - 1 && !ends(spoken(s[to].text)) && words() < 90; k++) to++;
  while (from < to && filler.test(spoken(s[from].text).trim())) from++;
  return [from, to];
}

function passage(c, from, to, context, base, exactRange = false) {
  if (!exactRange) [from, to] = sentenceBounds(c, from, to);
  const before = c.segments.slice(Math.max(0, from - context), from);
  const after = c.segments.slice(to + 1, to + 1 + context);
  const cues = c.segments.slice(from, to + 1);
  const start = cues[0].t;
  const next = c.segments[to + 1];
  const speakers = [...new Set(cues.map((s) => speakerOf(s.text)).filter(Boolean))];
  return {
    cueIndex: from,
    secondsIntoClip: start,
    endSeconds: next ? next.t : c.seconds || null,
    at: stamp(start),
    speakers,
    attribution: attributionFor(c, cues.map(s => s.text).join(" ")),
    passage: cues.map((s) => s.text).join(" "),
    ...(context > 0 && {
      before: before.map((s) => s.text).join(" ") || null,
      after: after.map((s) => s.text).join(" ") || null,
    }),
    watchAt: base + "/?clip=" + c.id + "&t=" + start,
  };
}

// ---------- Search ----------
export async function searchClips(args, base) {
  const { query = "", sort = "relevance", offset, limit } = args;
  const filter = filterFor(args);
  if (filter.error) return filter;
  const parsed = parseQuery(query);
  let ranked;
  if (query.trim())
    ranked = relevantClips(parsed, filter.test, await meaningOf(query), { strict: sort !== "relevance" });
  else ranked = clips.filter(filter.test);
  if (sort === "views" || (sort === "relevance" && !query.trim() && args.category === "popular"))
    ranked = [...ranked].sort((a, b) => views(b, args.platform) - views(a, args.platform));
  else if (sort === "recent")
    ranked = [...ranked].sort((a, b) => b.date.localeCompare(a.date));
  else if (sort === "usefulness" || (sort === "relevance" && !query.trim() && args.topic))
    ranked = [...ranked].sort(
      (a, b) => meta(b).s - meta(a).s || views(b) - views(a),
    );
  const page = paginate(ranked, offset, limit);
  return {
    ...(query.trim() && { interpretedAs: interpretation(parsed) }),
    ...page,
    items: page.items.map((c) => summary(c, base)),
  };
}

// Every clip that matches a query, best first: the blended ranking for clips
// that match by keyword or clearly by meaning, then the remaining keyword hits.
// A clip that only shares a common word with the question ("people" in "firing
// people") is not a result, so keyword hits also need most of the question's
// distinctive words or some closeness in meaning.
// loose keeps every keyword hit, for the "closest matches" of a weak question.
// When strict is true (non-relevance sorts), require a direct core-term match
// or semantic match so weak synonym noise cannot float to the top by views.
function relevantClips(parsed, test, meaning, { strict = false, loose = false } = {}) {
  if (!meaning) {
    const hits = rankClips(parsed, test);
    return (strict ? hits.filter((h) => h.matched.size > 0) : hits).map((h) => h.c);
  }
  const near = TUNING.related - 0.04;
  const relevant = (h) =>
    meaning.clip[h.i] >= TUNING.related ||
    (loose && h.matched.size > 0) ||
    (h.score > 0 && meaning.clip[h.i] >= near) ||
    (h.matched.size > 0 && coverage(h.matched, parsed.core, clipIndex.idf) >= TUNING.covered);
  const blended = hybridClips(parsed, test, meaning).filter((h) =>
    strict ? h.meaning >= TUNING.related || (h.matched.size > 0 && h.meaning >= near) : relevant(h),
  );
  if (strict) return blended.map((h) => h.c);
  const seen = new Set(blended.map((h) => h.i));
  const rest = parsed.terms.size
    ? rankClips(parsed, test).filter((h) => !seen.has(h.i) && relevant(h))
    : [];
  return [...blended, ...rest].map((h) => h.c);
}

export async function searchPassages(args, base, clipIDs) {
  const { query, exact = false, context = 1, perClip = 2, offset, limit } = args;
  const filter = filterFor(args);
  if (filter.error) return filter;
  const parsed = parseQuery(query);
  const meaning = exact ? null : await meaningOf(query);
  const allow = ci => (!clipIDs || clipIDs.has(clips[ci].id)) && filter.test(clips[ci]);
  const ranked = meaning
    ? blendedWindows(parsed, allow, meaning)
    : rankWindows(parsed, allow, exact);
  // Keep the best non-overlapping windows of each clip.
  const taken = new Map();
  const hits = [];
  for (const hit of ranked) {
    const list = taken.get(hit.w.clip) ?? [];
    if (list.length >= perClip) continue;
    if (list.some((w) => hit.w.from <= w.to && w.from <= hit.w.to)) continue;
    list.push(hit.w);
    taken.set(hit.w.clip, list);
    hits.push(hit);
  }
  const page = paginate(hits, offset, limit);
  return {
    interpretedAs: interpretation(parsed, exact),
    ...page,
    items: page.items.map(({ w, wi }) => {
      const c = clips[w.clip];
      const s = summary(c, base);
      return {
        id: c.id,
        title: s.title,
        lesson: s.lesson,
        people: s.people,
        topics: s.topics,
        credit: s.credit,
        review: s.review,
        views: s.views,
        url: s.url,
        ...(meaning && { relevance: label(meaning.windows[wi]), similarity: +meaning.windows[wi].toFixed(3) }),
        ...passage(c, w.from, w.to, context, base),
      };
    }),
  };
}

// Passage windows ranked by keywords and meaning together.
function blendedWindows(parsed, allowClip, meaning) {
  const keyword = parsed.terms.size ? rankWindows(parsed, allowClip, false) : [];
  const topKeyword = keyword[0]?.score || 1;
  const byIndex = new Map(keyword.map((h) => [h.wi, h.score]));
  const pool = new Set(keyword.slice(0, 600).map((h) => h.wi));
  const order = [];
  meaning.windows.forEach((v, wi) => {
    if (allowClip(windows[wi].clip)) order.push(wi);
  });
  order.sort((a, b) => meaning.windows[b] - meaning.windows[a]);
  for (const wi of order.slice(0, 600)) pool.add(wi);
  return [...pool]
    .map((wi) => {
      const m = unit(meaning.windows[wi]);
      const k = (byIndex.get(wi) ?? 0) / topKeyword;
      return {
        wi,
        w: windows[wi],
        score: TUNING.keyword * k * Math.min(1, m / TUNING.gateAt) + TUNING.meaning * m * prior(clips[windows[wi].clip], parsed, 0.5),
      };
    })
    .filter((h) => byIndex.has(h.wi) || meaning.windows[h.wi] >= TUNING.related)
    .sort((a, b) => b.score - a.score);
}

// ---------- Meaning ----------
// Blend weights, tuned with scripts/search-eval. low and high map cosine
// similarity onto 0..1 on a fixed scale, so a question the archive cannot
// answer scores low everywhere instead of being stretched up to its best weak
// match. strong and related label each result for agents.
export const TUNING = {
  keyword: 0.35,
  meaning: 0.65,
  gateAt: 0.5, // keyword weight is scaled down for clips whose meaning score is below this
  lesson: 0.3, // share of a clip's meaning score from its lesson headline
  whole: 0.2, // and from the whole transcript; the rest is its best passage
  low: 0.45,
  high: 0.8,
  strong: 0.7,
  related: 0.61,
  covered: 0.75, // coverage() a keyword hit needs when it is not close in meaning
  pool: 100,
  windowMeaning: 0.7, // passage choice: meaning vs keyword share
  asked: 0.5, // added for a clip written up as answering this same question
  askedLow: 0.7, // similarity between two questions, mapped onto 0..1; unrelated ones reach about 0.7
  askedHigh: 0.95,
  tail: 0.5, // blended score a result past the third needs
  askedCopy: Infinity, // the eval lowers this to ignore wordings it shares with questions.json
};
const unit = (v) => Math.max(0, Math.min(1, (v - TUNING.low) / (TUNING.high - TUNING.low)));

// Meaning scores for a question, or null when semantic search is off.
export async function meaningOf(question) {
  const index = await semanticIndex(embeddingTexts());
  if (!index) return null;
  const s = await index.score(question);
  const best = new Int32Array(clips.length).fill(-1);
  const bestScore = new Float32Array(clips.length).fill(-1);
  s.windows.forEach((v, wi) => {
    const ci = windows[wi].clip;
    if (v > bestScore[ci]) {
      bestScore[ci] = v;
      best[ci] = wi;
    }
  });
  const clip = new Float32Array(clips.length);
  const share = 1 - TUNING.lesson - TUNING.whole;
  for (let ci = 0; ci < clips.length; ci++)
    clip[ci] = share * (best[ci] < 0 ? s.clips[ci] : bestScore[ci]) + TUNING.lesson * s.lessons[ci] + TUNING.whole * s.clips[ci];
  // How close the question is to the nearest one each clip answers, 0..1.
  const answers = new Float32Array(clips.length);
  s.questions?.forEach((v, qi) => {
    if (v > TUNING.askedCopy) return;
    const near = Math.min(1, (v - TUNING.askedLow) / (TUNING.askedHigh - TUNING.askedLow));
    for (const ci of askedOf.get(asked[qi])) if (near > answers[ci]) answers[ci] = near;
  });
  return { windows: s.windows, best, bestScore, clip, answers };
}

// Clips ranked by keywords and meaning together. Without meaning scores this
// is the keyword ranking alone.
function hybridClips(parsed, test, meaning) {
  const keyword = parsed.terms.size ? rankClips(parsed, test) : [];
  if (!meaning) return keyword.map((h) => ({ ...h, final: h.score }));
  const topKeyword = keyword[0]?.score || 1;
  const byIndex = new Map(keyword.map((h) => [h.i, h]));
  const pool = new Set(keyword.slice(0, TUNING.pool).map((h) => h.i));
  const allowed = [];
  for (let ci = 0; ci < clips.length; ci++) if (test(clips[ci])) allowed.push(ci);
  allowed.sort((a, b) => meaning.clip[b] - meaning.clip[a]);
  for (const ci of allowed.slice(0, TUNING.pool)) pool.add(ci);
  for (const ci of allowed) if (meaning.answers[ci] > 0) pool.add(ci);
  return [...pool]
    .map((ci) => {
      const k = byIndex.get(ci);
      const m = unit(meaning.clip[ci]);
      const gate = Math.min(1, m / TUNING.gateAt);
      return {
        i: ci,
        c: clips[ci],
        matched: k?.matched ?? new Set(),
        score: k?.score ?? 0,
        meaning: meaning.clip[ci],
        answers: meaning.answers[ci],
        final:
          TUNING.keyword * ((k?.score ?? 0) / topKeyword) * gate +
          TUNING.meaning * m * prior(clips[ci], parsed, 0.5) +
          TUNING.asked * meaning.answers[ci],
      };
    })
    .sort((a, b) => b.final - a.final);
}

// The passage window in each clip that best answers the question.
function bestWindows(parsed, clipSet, meaning) {
  const keyword = new Map();
  let topKeyword = 1e-9;
  for (const hit of rankWindows(parsed, (ci) => clipSet.has(ci), false)) {
    keyword.set(hit.wi, hit.score);
    topKeyword = Math.max(topKeyword, hit.score);
  }
  const best = new Map();
  for (const ci of clipSet)
    for (const wi of windowsOf.get(ci) ?? []) {
      const score = meaning
        ? TUNING.windowMeaning * unit(meaning.windows[wi]) + (1 - TUNING.windowMeaning) * ((keyword.get(wi) ?? 0) / topKeyword)
        : (keyword.get(wi) ?? 0) / topKeyword;
      if (!best.has(ci) || score > best.get(ci).score) best.set(ci, { wi, w: windows[wi], score });
    }
  return best;
}

// People a question names: a full name, a unique/rare first or last name, or
// a distinctive company name from founder-companies.json (so "Airbnb founder"
// or "Stripe" boosts the right founder while common words like "scale" never do).
const nameKeys = new Map();
const companyKeys = new Map();
const explicitCompanyKeys = new Map();
{
  const counts = new Map();
  for (const p of people)
    for (const part of new Set(fold(p.name).split(/\s+/)))
      counts.set(part, (counts.get(part) ?? 0) + 1);
  const folded = clips.map((c) => " " + fold(c.title + " " + c.segments.map((s) => s.text).join(" ")).replace(/[^\p{L}\p{N}]+/gu, " ") + " ");
  for (const p of people) {
    nameKeys.set(fold(p.name), p.name);
    for (const part of fold(p.name).split(/\s+/)) {
      if (part.length < 4 || counts.get(part) > 1) continue;
      let mentions = 0;
      folded.forEach((text, i) => {
        if (!clips[i].people.includes(p.name) && text.includes(" " + part + " ")) mentions++;
      });
      if (mentions <= Math.max(8, p.clips / 2)) nameKeys.set(part, p.name);
    }
  }
  const commonCompanyWords = new Set(["scale", "square", "meta", "frame", "ramp", "linear", "prism", "apple", "amazon", "google", "uber", "facebook", "microsoft", "twitter", "tesla"]);
  for (const [companyKey, founders] of companyToPeople) {
    if (companyKey.length < 4) continue;
    const names = founders.map((p) => p.name);
    explicitCompanyKeys.set(companyKey, names);
    if (commonCompanyWords.has(companyKey)) continue;
    let mentions = 0;
    const founderSet = new Set(names);
    folded.forEach((text, i) => {
      if (!clips[i].people.some((n) => founderSet.has(n)) && text.includes(" " + companyKey + " ")) mentions++;
    });
    if (mentions <= 8) companyKeys.set(companyKey, names);
  }
}
export function namedPeople(question) {
  const q = " " + fold(question).replace(/[^\p{L}\p{N}.\s-]/gu, " ").replace(/\s+/g, " ") + " ";
  const found = new Set();
  for (const [key, name] of nameKeys) if (q.includes(" " + key + " ")) found.add(name);
  for (const [key, names] of companyKeys)
    if (q.includes(" " + key + " ")) for (const name of names) found.add(name);
  for (const [key, names] of explicitCompanyKeys) {
    if (
      q.includes(" " + key + " founder ") ||
      q.includes(" " + key + " cofounder ") ||
      q.includes(" " + key + " ceo ") ||
      q.includes(" founder of " + key + " ") ||
      q.includes(" ceo of " + key + " ")
    ) {
      for (const name of names) found.add(name);
    }
  }
  return found;
}

// A clip written up as answering this question is related even when the
// founder's own words are far from it.
const label = (v, answers = 0) =>
  v >= TUNING.strong ? "strong" : v >= TUNING.related || answers >= 0.8 ? "related" : "weak";

// How well the archive covers a question, judged by the closest clip. A
// question whose key words mostly never occur in any clip ("Kubernetes
// autoscaling") is off-archive even when its phrasing resembles advice; one
// that names a founder whose clips came back is at least a partial match.
function matchOf(parsed, items, named, hits) {
  if (!items.length) return "weak";
  const top = label(Math.max(...items.map((it) => it.similarity)), Math.max(...hits.map((h) => h.answers ?? 0)));
  // "Burnout" is never spoken, but the archive covers it as stress and exhaustion.
  const unknown = parsed.core.filter((term) => clipIndex.df(term) === 0 && !relatedTerms(term).some((t) => clipIndex.df(t) > 0)).length;
  if (top !== "strong" && unknown && unknown * 2 >= parsed.core.length) return "weak";
  if (top === "weak" && items.some((it) => it.people.some((p) => named.has(p)))) return "related";
  return top;
}

// A cross-post may have a different ID and slightly different captioning.
const recordingWords = new Map();
function wordsOf(c) {
  let words = recordingWords.get(c.id);
  if (!words) recordingWords.set(c.id, (words = new Set(c.segments.flatMap(s => fold(spoken(s.text)).match(/[a-z0-9]+/g) ?? []))));
  return words;
}
function sameRecording(a, b) {
  if (a.people[0] !== b.people[0] || Math.abs(a.seconds - b.seconds) > 3) return false;
  const left = wordsOf(a), right = wordsOf(b);
  if (Math.min(left.size, right.size) < 10) return false;
  let overlap = 0;
  for (const word of left) if (right.has(word)) overlap++;
  return overlap / (left.size + right.size - overlap) >= 0.8;
}

// The one call for a question: the strongest clips, each with the passage
// that answers it, spread across different founders. Each result says how
// closely it matches, and match says whether the archive covers the question.
export async function findAdvice(args, base, { meaning: useMeaning = true, keepWeak = false, scores } = {}) {
  const { question, limit = 5, context = 1 } = args;
  const filter = filterFor(args);
  if (filter.error) return filter;
  const parsed = parseQuery(question);
  // A null score set is the keyword-only fallback. Reuse it just like a successful embedding.
  const meaning = scores !== undefined ? scores : useMeaning ? await meaningOf(question) : null;
  // A question that names someone ("Naval on getting rich") wants their clips
  // first, and more than one of them. When multiple people are named, balance
  // slots across them so one person cannot crowd out the others.
  const named = args.founder ? new Set() : namedPeople(question);
  const perFounder =
    args.perFounder ??
    (named.size > 1 ? Math.max(1, Math.ceil(limit / named.size)) : named.size === 1 ? limit : 1);
  if (!parsed.terms.size && !meaning)
    return { error: "Ask a question with at least one meaningful word." };
  let ranked;
  if (meaning) ranked = hybridClips(parsed, filter.test, meaning).slice(0, 120);
  else {
    // Keyword ranking, with each clip's best passage counting toward its rank.
    const clipHits = rankClips(parsed, filter.test).slice(0, 80);
    const wins = bestWindows(parsed, new Set(clipHits.map((h) => h.i)), null);
    const top = clipHits[0]?.score || 1;
    ranked = clipHits
      .map((h) => ({ ...h, final: h.score / top + 0.6 * (wins.get(h.i)?.score ?? 0) }))
      .sort((a, b) => b.final - a.final);
  }
  // Keep curator commentary from crowding out credited founders on general questions.
  if (!args.founder && !named.has("Enzo Sison"))
    ranked = ranked
      .map((h) =>
        h.c.people.length === 1 && h.c.people[0] === "Enzo Sison"
          ? { ...h, final: h.final * 0.85 }
          : h,
      )
      .sort((a, b) => b.final - a.final);
  if (named.size)
    ranked = ranked
      .map((h) => (h.c.people.some((p) => named.has(p)) ? { ...h, final: h.final * 1.6 + 0.2 } : h))
      .sort((a, b) => b.final - a.final);
  const decision = decisionContext(question);
  const contextual = !named.size && !args.founder && !args.topic && decision.constraint && decision.item;
  const editorial = contextual || (!named.size && !decision.constraint && decision.item);
  if (parsed.pricing && !named.size) {
    // Avoid treating an agency, its headcount or a funding round as the subject.
    const priority = h => {
      const title = lessonOf(h.c) ?? "";
      if (/fundrais|valuation|investor/i.test(title)) return -1;
      return /\b(?:price|prices|pricing|raise rates|fees?)\b/i.test(title) && h.meaning >= TUNING.related ? 1 : 0;
    };
    ranked.sort((a, b) => priority(b) - priority(a));
  }
  // Editorial pair for the homepage prompt. Keep filters, other search
  // questions and transcript attribution independent of these selections.
  const productPrompt = !args.founder && !args.topic &&
    /^how (?:do|can) (?:i|we) (?:build|make) a product people love[?.!]*$/i.test(question.trim());
  const evidence = editorial?.evidence ?? (productPrompt ? [
    { clipId: "tt-7614947020607884558", t: 8.7, lastCueAt: 22.9 },
    { clipId: "tt-7700064137501560078", t: 0, lastCueAt: 8.06 },
  ] : []);
  const selectedEvidence = new Map(evidence.map(e => [e.clipId, e]));
  if (evidence.length) {
    const head = evidence.flatMap(e => {
      const c = byId.get(e.clipId);
      if (!c || !filter.test(c)) return [];
      const i = clips.indexOf(c);
      return [{ c, i, meaning: meaning?.clip[i] }];
    });
    ranked = [...head, ...ranked.filter(h => !selectedEvidence.has(h.c.id) && h.c.id !== editorial?.runnerUp.clipId)];
  }
  const perPerson = new Map();
  const chosen = [];
  const chosenIds = new Set();
  // When comparing 2+ named founders, reserve at least one top slot per founder first.
  if (named.size > 1) {
    for (const target of named) {
      const hit = ranked.find(
        (h) => !chosenIds.has(h.c.id) && h.c.people.includes(target),
      );
      if (hit && chosen.length < limit) {
        chosen.push(hit);
        chosenIds.add(hit.c.id);
        const key = hit.c.people[0] ?? "unattributed:" + hit.c.id;
        perPerson.set(key, (perPerson.get(key) ?? 0) + 1);
      }
    }
  }
  for (const h of ranked) {
    if (chosen.length >= limit) break;
    if (chosenIds.has(h.c.id)) continue;
    const key = h.c.people[0] ?? "unattributed:" + h.c.id;
    if ((perPerson.get(key) ?? 0) >= perFounder) continue;
    if (perPerson.has(key) && chosen.some(other => sameRecording(other.c, h.c))) continue;
    perPerson.set(key, (perPerson.get(key) ?? 0) + 1);
    chosen.push(h);
    chosenIds.add(h.c.id);
  }
  const wins = bestWindows(parsed, new Set(chosen.map((h) => h.i)), meaning);
  let items = chosen.map((h, index) => {
    const c = h.c;
    const w = wins.get(h.i)?.w ?? windows[windowsOf.get(h.i)?.[0]];
    const reviewed = selectedEvidence.get(c.id);
    const from = reviewed ? c.segments.findIndex(s => s.t === reviewed.t && (!reviewed.transcript || reviewed.transcript.startsWith(s.text))) : -1;
    const to = from < 0 ? -1 : c.segments.findIndex((s, i) => i >= from && s.t === reviewed.lastCueAt && (!reviewed.transcript || reviewed.transcript.endsWith(s.text)));
    const exact = from >= 0 && to >= from;
    const s = summary(c, base);
    return {
      rank: index + 1,
      id: c.id,
      lesson: s.lesson ?? c.title,
      people: c.people,
      company: c.people[0] ? companies[c.people[0]]?.company ?? null : null,
      topics: s.topics,
      ...(meaning && { relevance: exact ? (contextual ? "related" : "strong") : label(h.meaning, h.answers), similarity: +h.meaning.toFixed(3) }),
      seconds: c.seconds,
      views: s.views,
      credit: c.credit,
      review: c.review,
      url: s.url,
      ...(exact ? passage(c, from, to, context, base, true) : w && passage(c, w.from, w.to, context, base)),
    };
  });
  const analogy = contextual && items.some(item => selectedEvidence.has(item.id));
  const match = analogy ? "related" : meaning ? matchOf(parsed, items, named, chosen) : "unrated";
  // Three clips that answer beat five with padding: past the third, a clip needs
  // a solid score of its own. Named-founder answers stay whole.
  if (meaning && !keepWeak && match !== "weak" && named.size === 0 && !args.founder) {
    const solid = items.filter((it, i) =>
      (it.relevance !== "weak" || it.similarity >= 0.55) && (i < 3 || (chosen[i].final ?? 1) >= TUNING.tail));
    if (solid.length >= Math.min(3, limit))
      items = solid.map((it, i) => ({ ...it, rank: i + 1 }));
  }
  return {
    question,
    match: match === "related" ? "partial" : match,
    ...(analogy && { guidance: guidanceFor(contextual, decision.constraint) }),
    interpretedAs: interpretation(parsed),
    items,
    next:
      match === "weak"
        ? "The archive has little on this question. Tell the user so, and don't present these clips as answers."
        : "For more evidence, call search_passages with other wordings, pass excludeIds for fresh clips, or narrow with topic or founder.",
  };
}

// Compare 2-5 named founders (or top contrasting founders automatically) on one subject.
export async function compareFounders({ subject, founders, clipsPerFounder = 2, context = 0 }, base) {
  if (founders?.length) {
    const viewsList = [];
    const unresolved = [];
    let scores;
    for (const raw of founders.slice(0, 5)) {
      const resolved = resolveFounder(raw);
      if (!resolved.name || resolved.name === "Unattributed") {
        unresolved.push({ query: raw, error: founderError(raw) });
        continue;
      }
      if (scores === undefined) scores = await meaningOf(subject);
      const res = await findAdvice(
        { question: subject, founder: resolved.name, limit: clipsPerFounder, perFounder: clipsPerFounder, context },
        base, { scores },
      );
      const person = personByName.get(fold(resolved.name));
      viewsList.push({
        founder: resolved.name,
        company: person?.company ?? null,
        match: res.match ?? "weak",
        clips: res.items ?? [],
      });
    }
    if (!viewsList.length)
      return { error: unresolved.map((u) => u.error).join(" ") || "Provide at least one founder name." };
    const topMatch = viewsList.some((v) => v.match === "strong")
      ? "strong"
      : viewsList.some((v) => v.match === "partial")
        ? "partial"
        : "weak";
    return {
      subject,
      match: topMatch,
      founders: viewsList,
      ...(unresolved.length && { unresolved }),
      next:
        topMatch === "weak"
          ? "These founders have little on this subject in the archive. Say so instead of stretching weak clips."
          : "Contrast where these founders agree, where they diverge, and why their contexts differ. Cite every quote with watchAt.",
    };
  }
  const broad = await findAdvice(
    { question: subject, limit: Math.min(8, Math.max(4, clipsPerFounder * 3)), perFounder: 1, context },
    base,
  );
  if (broad.error) return broad;
  return {
    subject,
    match: broad.match,
    founders: (broad.items ?? []).map((item) => ({
      founder: item.people[0] ?? "Unattributed",
      company: item.company,
      match: item.relevance === "strong" ? "strong" : item.relevance === "related" ? "partial" : "weak",
      clips: [item],
    })),
    next:
      broad.match === "weak"
        ? broad.next
        : "Contrast these perspectives, note disagreements, and cite each quote with its watchAt link.",
  };
}

// The website's search box: every matching clip in relevance order, with the
// best passage and its start time for the strongest ones, plus honest coverage
// signaling and diversified top answers for question-style searches.
export async function siteSearch(query, { limit = 400, passages = 60, founder } = {}, base = "") {
  const scope = filterFor({ founder });
  if (scope.error) return { query, match: "weak", total: 0, items: [], advice: [] };
  const parsed = parseQuery(query);
  const meaning = await meaningOf(query);
  if (!parsed.terms.size && !meaning) return { query, match: "weak", total: 0, items: [], advice: [] };
  const adviceRes = await findAdvice({ question: query, founder, limit: 4, context: 0, ...(founder && { perFounder: 4 }) }, base, { scores: meaning });
  const match = adviceRes.match ?? "unrated";
  let ranked = meaning
    ? relevantClips(parsed, scope.test, meaning, { loose: match === "weak" })
    : rankClips(parsed, scope.test).filter((h) => h.matched.size > 0).map((h) => h.c);
  if (match === "weak") ranked = ranked.slice(0, 12);
  const index = new Map(clips.map((c, i) => [c.id, i]));
  const lead = new Set(ranked.slice(0, passages).map((c) => index.get(c.id)));
  const best = bestWindows(parsed, lead, meaning);
  const advice =
    match === "weak"
      ? []
      : (adviceRes.items ?? [])
          .filter((it) => it.relevance !== "weak" && it.passage)
          .slice(0, 4)
          .map((it) => ({
            id: it.id,
            lesson: it.lesson,
            people: it.people,
            attribution: it.attribution,
            review: it.review,
            company: it.company,
            relevance: it.relevance ?? null,
            at: it.at ?? "0:00",
            t: it.secondsIntoClip ?? 0,
            passage: it.passage,
            watchAt: it.watchAt ?? "/?clip=" + it.id,
          }));
  const reviewed = adviceRes.guidance ? undefined : reviewedDecision(query);
  const picked = new Map(advice.map(item => [item.id, item]));
  // Preserve every searchable alternate, but list cross-posts after everything else.
  const leading = advice.map(item => byId.get(item.id));
  const alternates = [];
  for (const c of ranked) {
    if (picked.has(c.id)) continue;
    (leading.some(p => sameRecording(p, c)) ? alternates : leading).push(c);
  }
  ranked = [...leading, ...alternates];
  return {
    query,
    match,
    total: ranked.length,
    ...(reviewed?.evidence.some(e => picked.has(e.clipId)) && { decisionId: reviewed.id }),
    ...(adviceRes.guidance && { guidance: adviceRes.guidance }),
    advice,
    items: ranked.slice(0, limit).map((c) => {
      const preferred = picked.get(c.id);
      if (preferred) return { id: c.id, t: preferred.t, passage: preferred.passage, attribution: preferred.attribution, review: preferred.review };
      const w = best.get(index.get(c.id))?.w;
      if (!w) return { id: c.id };
      return { id: c.id, t: c.segments[w.from].t, passage: w.text, attribution: attributionFor(c, w.text), review: c.review };
    }),
  };
}

function interpretation(parsed, exact) {
  return exact
    ? { exactPhrase: parsed.phrase }
    : {
        keywords: parsed.core,
        relatedTerms: [...parsed.terms].filter(([, w]) => w < 1).map(([t]) => t).slice(0, 8),
        topics: parsed.topics,
      };
}

// ---------- Collections ----------
export const collections = ["handpicked", "popular", "recent", "short", "top_rated", "quotes"];
export function browse(args, base) {
  const { collection, offset, limit } = args;
  const filter = filterFor(args);
  if (filter.error) return filter;
  if (collection === "quotes") {
    const list = quotes
      .filter((q) => {
        const c = byId.get(q.clipId);
        return c && filter.test(c);
      })
      .map((q) => ({
        founder: q.founder,
        text: q.text,
        clipId: q.clipId,
        lesson: lessonOf(byId.get(q.clipId)),
        at: stamp(q.at),
        secondsIntoClip: q.at,
        endSeconds: q.end,
        watchAt: base + q.url,
      }));
    return { collection, about: "Verbatim, word-aligned founder quotes chosen by hand.", ...paginate(list, offset, limit) };
  }
  let list;
  let about;
  if (collection === "handpicked") {
    list = picks.map((p) => byId.get(p.clipId)).filter((c) => c && filter.test(c));
    about = "One lesson per founder, chosen by hand.";
  } else if (collection === "popular") {
    list = clips
      .filter((c) => filter.test(c) && matchesSource(c.sources, args.platform, "popular"))
      .sort((a, b) => views(b, args.platform) - views(a, args.platform));
    about = "Most watched clips, at least " + popularThreshold.toLocaleString("en-US") + " views on one original post.";
  } else if (collection === "recent") {
    list = clips.filter((c) => filter.test(c) && meta(c).s >= 1);
    about = "Newest clips first.";
  } else if (collection === "short") {
    list = clips
      .filter((c) => filter.test(c) && c.seconds > 0 && c.seconds <= 45 && meta(c).s >= 2)
      .sort((a, b) => meta(b).s - meta(a).s || views(b) - views(a));
    about = "Strong lessons under 45 seconds.";
  } else {
    list = clips
      .filter((c) => filter.test(c) && meta(c).s >= 1)
      .sort(
        (a, b) =>
          meta(b).s - meta(a).s ||
          Number(args.topic ? meta(b).t[0] === args.topic : 0) -
            Number(args.topic ? meta(a).t[0] === args.topic : 0) ||
          views(b) - views(a),
      );
    about = "Most useful lessons first, then reach.";
  }
  const page = paginate(list, offset, limit);
  return { collection, about, ...page, items: page.items.map((c) => summary(c, base)) };
}

// ---------- Founder profile ----------
export function founderProfile({ name, limit = 8 }, base) {
  const resolved = resolveFounder(name);
  if (!resolved.name || resolved.name === "Unattributed")
    return { error: founderError(name), candidates: resolved.matches.map((m) => m.name) };
  const person = personByName.get(fold(resolved.name));
  const own = clips.filter((c) => c.people.includes(person.name));
  const topicCounts = {};
  for (const c of own)
    if (meta(c).s >= 1)
      for (const t of meta(c).t) topicCounts[t] = (topicCounts[t] ?? 0) + 1;
  const best = [...own]
    .sort((a, b) => meta(b).s - meta(a).s || views(b) - views(a))
    .slice(0, limit)
    .map((c) => summary(c, base));
  const pick = picks.find((p) => p.founder === person.name);
  const quote = quotes.find((q) => q.founder === person.name);
  const portrait = portraits[person.name];
  return {
    ...person,
    portrait: portrait ? { image: base + portrait.image, credit: portrait.credit, license: portrait.license ?? null, source: portrait.source } : null,
    soloClips: own.filter((c) => c.people.length === 1).length,
    sharedClips: own.filter((c) => c.people.length > 1).length,
    totalViews: own.reduce((n, c) => n + views(c), 0),
    firstClipDate: own.at(-1)?.date ?? null,
    latestClipDate: own[0]?.date ?? null,
    topics: Object.entries(topicCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([id, clips]) => ({ id, title: topicTitle.get(id), clips })),
    handpicked: pick ? { lesson: pick.title, ...summary(byId.get(pick.clipId), base) } : null,
    featuredQuote: quote
      ? { text: quote.text, clipId: quote.clipId, at: stamp(quote.at), watchAt: base + quote.url }
      : null,
    bestClips: best,
    allClips:
      own.length > limit
        ? "Call search_clips with founder " + JSON.stringify(person.name) + " to page through all " + own.length + "."
        : null,
  };
}

// ---------- Overview ----------
export function topicList() {
  return topics.map((t) => ({
    id: t.id,
    title: t.title,
    about: t.note,
    clips: clips.filter((c) => meta(c).s >= 1 && meta(c).t.includes(t.id)).length,
    mainSubjectOf: clips.filter((c) => meta(c).s >= 1 && meta(c).t[0] === t.id).length,
  }));
}
export function overview(base) {
  return {
    name: "Founder Prism",
    snapshot,
    clips: clips.length,
    sourceVideos: clips.reduce((n, c) => n + c.sources.length, 0),
    namedPeople: people.length,
    transcriptWords: clips.reduce(
      (n, c) => n + c.segments.reduce((m, s) => m + spoken(s.text).split(/\s+/).length, 0),
      0,
    ),
    popularClips: clips.filter((c) => matchesSource(c.sources, "", "popular")).length,
    popularThreshold,
    unattributedClips: clips.filter((c) => !c.people.length).length,
    timedTranscripts: clips.filter((c) => c.segments.length).length,
    topics: topicList(),
    collections,
    howToUse: [
      "find_advice answers a founder question in one call: the best clips, each with the passage that answers it.",
      "search_passages finds every passage on a subject; pass exact: true to locate a known quote.",
      "get_founder profiles one person; search_clips and browse list clips by founder, topic, popularity or date.",
      "get_transcript returns a whole clip as timestamped text for full context.",
      "Cite each claim with watchAt (the clip at the exact second) and keep the credit and review fields.",
    ],
    popularCategory: base + "/library?category=popular",
    catalog: base + "/data/catalog.json",
    topicsData: base + "/data/topics.json",
    previewFrameTimes: base + "/data/preview-frames.json",
    portraitCredits: base + "/data/portraits.json",
    founderDirectory: base + "/data/founders.json",
    founderCompanies: base + "/data/founder-companies.json",
    everyonePicks: base + "/data/everyone.json",
    featuredQuotes: base + "/data/quotes.json",
    agentGuide: base + "/agents",
    mcp: base + "/mcp",
    attribution:
      "Named credits can include guests. A line marked 'Speaker B (unidentified)' was not matched to a person, so do not attribute it to the credited founder. Check each clip's credit and review fields.",
  };
}
