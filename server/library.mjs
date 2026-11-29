import { readFileSync } from "node:fs";
import { catalog } from "./catalog.mjs";
import {
  matchesSource,
  mostViewedSource,
  popularThreshold,
} from "../shared/popularity.mjs";
import { coverage, createIndex, fold, inferTopics, parseQuery as parse } from "./search.mjs";

export { fold };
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

export const snapshot = "2026-11-27";
export const clips = [...catalog].sort(
  (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id),
);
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
const spoken = (text) => text.replace(/^[^:]{2,60}:\s+/, "");
const speakerOf = (text) => /^([^:]{2,60}):\s+/.exec(text)?.[1] ?? null;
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

// Resolve "chesky", "brian chesky" or "Brian Chesky" to one directory name.
export function resolveFounder(input) {
  const q = fold(input.trim());
  if (!q) return { matches: [] };
  if (q === "unattributed") return { name: "Unattributed", matches: [] };
  const exact = personByName.get(q);
  if (exact) return { name: exact.name, matches: [exact] };
  const parts = q.split(/\s+/);
  const matches = people.filter((p) => {
    const name = fold(p.name);
    return parts.every((part) => name.split(/\s+/).some((w) => w.startsWith(part)));
  });
  return matches.length === 1
    ? { name: matches[0].name, matches }
    : { matches: matches.sort((a, b) => b.clips - a.clips).slice(0, 8) };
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
      playbackUrl:
        base +
        "/api/video?format=avc&id=" +
        (source.platform === "TikTok" ? "tt-" : "ig-") +
        source.id,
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
function filterFor({ founder, topic, platform, category, maxSeconds }) {
  const name = founder ? resolveFounder(founder).name : undefined;
  if (founder && !name) return { error: founderError(founder) };
  return {
    name,
    test: (c) =>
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
  const { matches } = resolveFounder(founder);
  return matches.length
    ? "More than one person matches " +
        JSON.stringify(founder) +
        ": " +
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
const windows = [];
const windowsOf = new Map();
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
    windows.push({ clip: clipIndexNo, from: i, to: j, folded: fold(text) });
    if (j === c.segments.length - 1) break;
  }
  windowsOf.set(clipIndexNo, list);
});
const passageIndex = createIndex(
  windows.map((w) => ({
    fields: [
      [
        clips[w.clip].segments
          .slice(w.from, w.to + 1)
          .map((s) => spoken(s.text))
          .join(" "),
        1,
      ],
    ],
  })),
  { b: 0.5 },
);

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

function passage(c, from, to, context, base) {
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
    passage: cues.map((s) => s.text).join(" "),
    ...(context > 0 && {
      before: before.map((s) => s.text).join(" ") || null,
      after: after.map((s) => s.text).join(" ") || null,
    }),
    watchAt: base + "/?clip=" + c.id + "&t=" + start,
  };
}

// ---------- Search ----------
export function searchClips(args, base) {
  const { query = "", sort = "relevance", offset, limit } = args;
  const filter = filterFor(args);
  if (filter.error) return filter;
  const parsed = parseQuery(query);
  let ranked;
  if (query.trim() && parsed.terms.size) {
    ranked = rankClips(parsed, filter.test).map((h) => h.c);
  } else ranked = clips.filter(filter.test);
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

export function searchPassages(args, base) {
  const { query, exact = false, context = 1, perClip = 2, offset, limit } = args;
  const filter = filterFor(args);
  if (filter.error) return filter;
  const parsed = parseQuery(query);
  const ranked = rankWindows(parsed, (ci) => filter.test(clips[ci]), exact);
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
    items: page.items.map(({ w }) => {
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
        ...passage(c, w.from, w.to, context, base),
      };
    }),
  };
}

// The one call for a question: the strongest clips, each with the passage
// that answers it, spread across different founders.
export function findAdvice(args, base) {
  const { question, limit = 5, perFounder = 1, context = 1 } = args;
  const filter = filterFor(args);
  if (filter.error) return filter;
  const parsed = parseQuery(question);
  if (!parsed.terms.size)
    return { error: "Ask a question with at least one meaningful word." };
  const allHits = rankClips(parsed, filter.test);
  const matching = allHits.filter((h) => h.matched.size > 0).length;
  const clipHits = allHits.slice(0, 80);
  const candidates = new Set(clipHits.map((h) => h.i));
  const best = new Map();
  for (const hit of rankWindows(parsed, (ci) => candidates.has(ci), false))
    if (!best.has(hit.w.clip)) best.set(hit.w.clip, hit);
  const top = clipHits[0]?.score || 1;
  const topWindow = Math.max(1e-9, ...[...best.values()].map((h) => h.score));
  const scored = clipHits
    .map((h) => {
      const win = best.get(h.i);
      return {
        ...h,
        win,
        final: h.score / top + (win ? (0.6 * win.score) / topWindow : 0),
      };
    })
    .sort((a, b) => b.final - a.final);
  const perPerson = new Map();
  const items = [];
  for (const h of scored) {
    const key = h.c.people[0] ?? "unattributed:" + h.c.id;
    if ((perPerson.get(key) ?? 0) >= perFounder) continue;
    perPerson.set(key, (perPerson.get(key) ?? 0) + 1);
    const c = h.c;
    const w = h.win?.w ?? windows[windowsOf.get(h.i)?.[0]];
    const s = summary(c, base);
    items.push({
      rank: items.length + 1,
      id: c.id,
      lesson: s.lesson ?? c.title,
      people: c.people,
      company: c.people[0] ? companies[c.people[0]]?.company ?? null : null,
      topics: s.topics,
      seconds: c.seconds,
      views: s.views,
      credit: c.credit,
      review: c.review,
      url: s.url,
      ...(w && passage(c, w.from, w.to, context, base)),
    });
    if (items.length >= limit) break;
  }
  return {
    question,
    interpretedAs: interpretation(parsed),
    matchingClips: matching,
    items,
    next:
      allHits.length > items.length
        ? "For more evidence, call search_passages with the same words, or narrow with topic or founder."
        : null,
  };
}

// The website's search box: every matching clip in relevance order, with the
// best passage and its start time for the strongest ones. Filters run in the
// browser, so this ranks the whole archive.
export function siteSearch(query, { limit = 400, passages = 60 } = {}) {
  const parsed = parseQuery(query);
  if (!parsed.terms.size) return { query, total: 0, items: [] };
  const hits = rankClips(parsed, () => true).filter((h) => h.matched.size > 0);
  const lead = new Set(hits.slice(0, passages).map((h) => h.i));
  const best = new Map();
  for (const hit of rankWindows(parsed, (ci) => lead.has(ci), false))
    if (!best.has(hit.w.clip)) best.set(hit.w.clip, hit.w);
  return {
    query,
    total: hits.length,
    items: hits.slice(0, limit).map(({ i, c }) => {
      const w = best.get(i);
      if (!w) return { id: c.id };
      return {
        id: c.id,
        t: c.segments[w.from].t,
        passage: c.segments
          .slice(w.from, w.to + 1)
          .map((s) => spoken(s.text))
          .join(" "),
      };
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
    popularCategory: base + "/?category=popular",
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
