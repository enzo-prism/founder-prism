import { decisionBrief, decisionInput, briefSchema } from "./decision-brief.mjs";
import { playbackOrigin, playbackUrls } from "./playback.mjs";
import {
  completable,
  createMcpHandler,
  McpServer,
  ResourceTemplate,
} from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import {
  browse,
  byId,
  clips,
  collections,
  compareFounders,
  detail,
  findAdvice,
  fold,
  founderProfile,
  overview,
  paginate,
  people,
  searchClips,
  searchPassages,
  slugify,
  snapshot,
  stamp,
  summary,
  topicIds,
  topicList,
  transcriptText,
  lessonOf,
} from "./library.mjs";
import { readFileSync } from "node:fs";
import { clipMarkdown, clipUrl, clock, markdownUrl, speakerLines } from "../shared/clipMarkdown.mjs";
import { APP_MIME_TYPE, CLIP_PLAYER_URI, clipPlayerHtml } from "./clipPlayer.mjs";
import { emitMetric } from "./metrics.mjs";

const companies = JSON.parse(
  readFileSync(new URL("../public/data/founder-companies.json", import.meta.url), "utf8"),
);
const companyOf = (name) => companies[name]?.company;

export const version = "2.4.0";

// ---------- Shared input parameters ----------
const paging = (fallback = 12, max = 50) => ({
  offset: z.number().int().min(0).default(0).describe("Skip this many results. Use nextOffset from the previous page."),
  limit: z.number().int().min(1).max(max).default(fallback),
});
const founder = z
  .string()
  .trim()
  .min(1)
  .max(140)
  .optional()
  .describe("Person name, company (Airbnb), unambiguous part (chesky), or Unattributed.");
const topic = z
  .enum(topicIds)
  .optional()
  .describe("Filter by one of the 13 topic IDs (e.g. hiring, product, growth, fundraising).");
const platform = z
  .enum(["TikTok", "Instagram"])
  .optional()
  .describe("Require a source posted on this platform.");
const category = z
  .literal("popular")
  .optional()
  .describe("Only clips with >=50,000 views on one original post.");
const context = z
  .number()
  .int()
  .min(0)
  .max(3)
  .default(1)
  .describe("Transcript cues before and after each passage (0-3).");
const excludeIds = z
  .array(z.string().min(1).max(80))
  .max(50)
  .optional()
  .describe("Clip IDs to skip when gathering additional perspectives.");
const id = z
  .string()
  .min(1)
  .max(80)
  .describe("Clip ID (e.g. tt-7543693187366341919 or ig-18009394337455192).");

// ---------- Shared output schemas (concise to keep tools/list compact) ----------
const anyRecord = z.record(z.string(), z.unknown());
const adviceItemSchema = z.object({
  rank: z.number(),
  id: z.string(),
  lesson: z.string(),
  people: z.array(z.string()),
  company: z.string().nullable(),
  relevance: z.enum(["strong", "related", "weak"]).optional(),
  passage: z.string().optional(),
  attribution: z.string().optional(),
  review: z.string().optional(),
  at: z.string().optional(),
  watchAt: z.string().optional(),
}).passthrough();
const findAdviceOutput = z.object({
  question: z.string(),
  match: z.enum(["strong", "partial", "weak", "unrated"]),
  items: z.array(adviceItemSchema),
  next: z.string(),
}).passthrough();
const compareFoundersOutput = z.object({
  subject: z.string(),
  match: z.enum(["strong", "partial", "weak", "unrated"]),
  founders: z.array(
    z.object({
      founder: z.string(),
      company: z.string().nullable(),
      match: z.enum(["strong", "partial", "weak", "unrated"]),
      clips: z.array(adviceItemSchema),
    }),
  ),
  next: z.string(),
}).passthrough();
const searchPassagesOutput = z.object({
  total: z.number(),
  offset: z.number(),
  nextOffset: z.number().nullable(),
  items: z.array(anyRecord),
}).passthrough();
const pagedClipsOutput = z.object({
  total: z.number(),
  offset: z.number(),
  nextOffset: z.number().nullable(),
  items: z.array(anyRecord),
}).passthrough();
const listFoundersOutput = pagedClipsOutput;
const founderProfileOutput = z.object({
  name: z.string(),
  slug: z.string(),
  clips: z.number(),
  bestClips: z.array(anyRecord),
}).passthrough();
const clipDetailOutput = z.object({
  id: z.string(),
  title: z.string(),
  people: z.array(z.string()),
  sources: z.array(anyRecord),
  transcript: anyRecord,
}).passthrough();
const transcriptOutput = z.object({
  id: z.string(),
  title: z.string(),
  text: z.string().optional(),
  items: z.array(anyRecord).optional(),
}).passthrough();
const libraryOutput = anyRecord;
const showClipOutput = z.object({
  id: z.string(),
  title: z.string(),
  at: z.number(),
  watchAt: z.string(),
  video: z.string(),
  cues: z.array(anyRecord),
}).passthrough();

// ---------- Compact payload shaping & citation-ready Markdown ----------
const hasUnidentified = (items) =>
  items.some((item) =>
    (item.speakers ?? []).some((s) => /unidentified|Unassigned speaker/i.test(s)),
  );
const UNIDENTIFIED_NOTE =
  "Some passages contain unidentified speaker labels; attribute those lines as \"in a clip credited to X\" rather than \"X said\".";

function slimAdviceItem(item) {
  const { credit: _credit, ...rest } = item;
  return rest;
}

function formatAdviceMarkdown(data) {
  const lines = [`Match: ${data.match} · ${data.items.length} clips for "${data.question}"`];
  if (data.guidance) lines.push(data.guidance.question, "Conditional test · " + data.guidance.test);
  for (const item of data.items) {
    const who = item.people.join(", ") || "Unattributed";
    const meta = ["Clip credit · " + who, item.company, item.relevance].filter(Boolean).join(" · ");
    lines.push(
      `\n${item.rank}. **${item.lesson}** (${meta})`,
      ...(item.passage ? [`${item.attribution} · ${item.review}`, `> "${item.passage}"`] : []),
      `Watch: ${item.watchAt ?? item.url} (${item.at ?? "0:00"}) · id: \`${item.id}\``,
    );
  }
  if (data.attributionNote) lines.push(`\nNote: ${data.attributionNote}`);
  lines.push(`\nNext: ${data.next}`);
  return lines.join("\n");
}

function formatCompareMarkdown(data) {
  const lines = [`Comparison (${data.match}): "${data.subject}"`];
  for (const group of data.founders) {
    lines.push(`\n## ${group.founder}${group.company ? ` (${group.company})` : ""} [${group.match}]`);
    for (const item of group.clips) {
      lines.push(
        `- **${item.lesson}**`,
        ...(item.passage ? [`  ${item.attribution} · ${item.review}`, `  > "${item.passage}"`] : []),
        `  Watch: ${item.watchAt ?? item.url} (${item.at ?? "0:00"}) · id: \`${item.id}\``,
      );
    }
  }
  if (data.unresolved?.length)
    lines.push(`\nUnresolved: ${data.unresolved.map((u) => `${u.query} (${u.error})`).join("; ")}`);
  if (data.attributionNote) lines.push(`\nNote: ${data.attributionNote}`);
  lines.push(`\nNext: ${data.next}`);
  return lines.join("\n");
}

function formatPassagesMarkdown(data) {
  const lines = [`Passages: ${data.items.length} of ${data.total} (offset ${data.offset})`];
  for (const item of data.items) {
    const who = item.people.join(", ") || "Unattributed";
    lines.push(
      `\n- Clip credit · **${who}** — ${item.lesson ?? item.title}${item.relevance ? ` (${item.relevance})` : ""}`,
      `  ${item.attribution} · ${item.review}`,
      `  > "${item.passage}"`,
      `  Watch: ${item.watchAt} (${item.at}) · id: \`${item.id}\``,
    );
  }
  if (data.attributionNote) lines.push(`\nNote: ${data.attributionNote}`);
  return lines.join("\n");
}

function formatFounderMarkdown(p) {
  const lines = [
    `# ${p.name}${p.company ? ` (${p.company})` : ""}`,
    `Clips: ${p.clips} (${p.soloClips} solo, ${p.sharedClips} shared) · Topics: ${p.topics.slice(0, 5).map((t) => `${t.id} (${t.clips})`).join(", ")}`,
  ];
  if (p.netWorth) lines.push(`Est. net worth: $${p.netWorth.usd.toLocaleString("en-US")} (as of ${p.netWorth.asOf})`);
  if (p.featuredQuote) lines.push(`Featured quote: "${p.featuredQuote.text}" (${p.featuredQuote.watchAt})`);
  lines.push("\nBest clips:");
  for (const c of p.bestClips) lines.push(`- ${c.lesson ?? c.title} — ${c.url} (id: \`${c.id}\`)`);
  if (p.allClips) lines.push(`\n${p.allClips}`);
  return lines.join("\n");
}

const result = (data, text) =>
  data?.error
    ? { isError: true, content: [{ type: "text", text: data.error }] }
    : {
        content: [{ type: "text", text: text ?? JSON.stringify(data) }],
        structuredContent: data,
      };
const missing = () => ({
  isError: true,
  content: [{ type: "text", text: "Unknown clip ID. Find clip IDs with find_advice, search_clips or browse." }],
});

const INSTRUCTIONS = `Founder Prism: what ${people.length}+ great founders and investors actually said (Steve Jobs, Jensen Huang, Brian Chesky, Naval Ravikant…), from ${clips.length.toLocaleString("en-US")} short video clips with timestamped transcripts. Use it for any startup, founder, leadership, hiring, fundraising, product, sales or career question. Call find_advice first (or compare_founders to contrast founders); quote only returned words and cite each quote with its watchAt link. Read-only, no key. Snapshot ${snapshot}.

Helping your user:
- For a decision between alternatives use decision_brief. Keep private operating details in the assistant. Distinguish editorial inference from cited words. Reviewed means the example was curated. It does not certify transcript quality or applicability. Read attribution and review on each passage. Never infer a speaker from clip credits alone.
- Understand their situation first (stage, team, constraint) if it changes the answer; pass the core question to find_advice.
- Use compare_founders to contrast 2–5 founders (names or company names like Airbnb) on one subject in a single call.
- Gather more evidence with search_passages (exact: true locates a known quote) or pass excludeIds to avoid repeats. get_transcript reads a whole clip or a time window (fromSeconds/toSeconds).
- Synthesize: group advice into principles, note disagreements and differing contexts, then turn it into concrete next steps.
- When the user wants to watch a moment, call show_clip with the clip id and secondsIntoClip. Apps supporting MCP Apps render the video player inline; others get the link.
- get_founder profiles one person (accepts names, company names, or minor typos); search_clips and browse filter by founder, topic, popularity or date. Reserve search/fetch for hosts expecting the standard ChatGPT research shape.

Accuracy rules:
- Quote only text that appears in a passage or transcript; give the at time and watchAt link.
- "Speaker A (unidentified)" and "Unassigned speaker" lines were not matched to a person: write "in a clip credited to X", never "X said".
- Each result has relevance (strong, related or weak) and the answer has match (strong, partial or weak). Build answers on strong and related clips. When match is weak, tell the user the archive has little on the question instead of stretching weak clips to fit.
- The lesson field is an editorial summary, not a quote. Clips are short excerpts: present them as one view, not someone's full position.`;

export function makeServer(base) {
  const server = new McpServer(
    {
      name: "founder-prism",
      title: "Founder Prism",
      version,
      description: "Search what great founders said, with exact quotes and timestamped video links.",
      websiteUrl: base + "/mcp",
      icons: [{ src: base + "/prism-favicon.png", mimeType: "image/png", sizes: ["512x512"] }],
    },
    {
      instructions: INSTRUCTIONS,
      // The archive only changes with a deployment, so there are no list
      // changes to announce and no reason for a client to listen for them.
      capabilities: {
        tools: { listChanged: false },
        resources: { listChanged: false },
        prompts: { listChanged: false },
      },
    },
  );
  const tool = (name, title, description, schema, outputSchema, fn, extra = {}) =>
    server.registerTool(
      name,
      {
        title,
        description,
        inputSchema: z.object(schema),
        outputSchema,
        annotations: {
          title,
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
        ...extra,
      },
      async (args) => {
        const started = performance.now();
        try {
          const out = await fn(args);
          const match = out?.structuredContent?.match ?? out?.structuredContent?.coverage ?? "none";
          const outcome = out?.isError ? "error" : "success";
          emitMetric("mcp.tool_call", 1, { tool: name, outcome, match: String(match) });
          emitMetric("mcp.duration_ms", Math.round(performance.now() - started), {
            method: "tools/call",
            tool: name,
          });
          return out;
        } catch (error) {
          emitMetric("mcp.tool_call", 1, { tool: name, outcome: "exception", match: "none" });
          emitMetric("mcp.duration_ms", Math.round(performance.now() - started), {
            method: "tools/call",
            tool: name,
          });
          throw error;
        }
      },
    );

  tool(
    "find_advice",
    "Ask the founders",
    "Start here for a founder, startup or career question asked in plain language (\"how do I hire my first engineers?\", \"competing with a bigger company\"). Hybrid semantic + keyword search returns the strongest clips across founders (or for named people/companies), with lesson, relevance, verbatim passage, context and watchAt link. Check match for archive coverage.",
    {
      question: z.string().trim().min(2).max(400).describe("The question or subject, in plain language."),
      founder,
      topic,
      limit: z.number().int().min(1).max(10).default(5).describe("How many clips to return."),
      perFounder: z
        .number()
        .int()
        .min(1)
        .max(10)
        .optional()
        .describe("Max clips per person (defaults to 1, balanced when multiple founders are named)."),
      context,
      excludeIds,
    },
    findAdviceOutput,
    async (args) => {
      const raw = await findAdvice(args, base);
      if (raw.error) return result(raw);
      const items = raw.items.map(slimAdviceItem);
      const payload = {
        ...raw,
        items,
        ...(hasUnidentified(items) && { attributionNote: UNIDENTIFIED_NOTE }),
      };
      return result(payload, formatAdviceMarkdown(payload));
    },
    // Claude Code defers most tools behind tool search; this one is the entry point.
    { _meta: { "anthropic/alwaysLoad": true } },
  );

  tool(
    "compare_founders",
    "Compare founders",
    "Contrast how 2–5 founders think about one subject in a single call. Pass founder names or company names (e.g. [\"Brian Chesky\", \"Steve Jobs\"] or [\"Airbnb\", \"Nvidia\"]), or omit founders to automatically pull contrasting views across the archive.",
    {
      subject: z.string().trim().min(2).max(300).describe("Topic or question to compare founders on."),
      founders: z
        .array(z.string().trim().min(1).max(140))
        .min(2)
        .max(5)
        .optional()
        .describe("Optional 2–5 founder or company names to contrast."),
      clipsPerFounder: z.number().int().min(1).max(3).default(2).describe("Clips per founder (1–3)."),
      context: z.number().int().min(0).max(2).default(0).describe("Adjacent cues around each passage."),
    },
    compareFoundersOutput,
    async (args) => {
      const raw = await compareFounders(args, base);
      if (raw.error) return result(raw);
      const allItems = [];
      const founders = raw.founders.map((group) => {
        const clipsList = group.clips.map(slimAdviceItem);
        allItems.push(...clipsList);
        return { ...group, clips: clipsList };
      });
      const payload = {
        ...raw,
        founders,
        ...(hasUnidentified(allItems) && { attributionNote: UNIDENTIFIED_NOTE }),
      };
      return result(payload, formatCompareMarkdown(payload));
    },
  );

  tool(
    "decision_brief", "Prepare a decision brief",
    "For a choice between alternatives, retrieve transcript evidence, its applicability and limits, and a separately labeled suggested experiment. Keep private context in the client. Public examples use /decisions/{caseId}.",
    decisionInput.shape, briefSchema, async args => result(await decisionBrief(args, base)),
  );
  tool(
    "search_passages",
    "Search transcripts",
    "Find ranked timestamped transcript passages on a subject, or set exact: true to locate a specific quote. Returns verbatim passages, context, speaker labels and watchAt links.",
    {
      query: z.string().trim().min(1).max(300),
      exact: z.boolean().default(false).describe("Only passages containing this exact phrase."),
      founder,
      topic,
      platform,
      category,
      context,
      perClip: z.number().int().min(1).max(5).default(2).describe("Max passages per clip."),
      excludeIds,
      ...paging(10),
    },
    searchPassagesOutput,
    async (args) => {
      const raw = await searchPassages(args, base);
      if (raw.error) return result(raw);
      const items = raw.items.map(slimAdviceItem);
      const payload = {
        ...raw,
        items,
        ...(hasUnidentified(items) && { attributionNote: UNIDENTIFIED_NOTE }),
      };
      return result(payload, formatPassagesMarkdown(payload));
    },
  );

  tool(
    "search_clips",
    "Search clips",
    "List clips matching words in their lesson, title, speakers or transcript, or browse with filters alone (omit query). Sort by relevance, views, recent or usefulness.",
    {
      query: z.string().max(300).default(""),
      founder,
      topic,
      platform,
      category,
      maxSeconds: z.number().int().min(5).max(600).optional().describe("Only clips at most this long."),
      sort: z.enum(["relevance", "views", "recent", "usefulness"]).default("relevance"),
      excludeIds,
      ...paging(),
    },
    pagedClipsOutput,
    async (args) => result(await searchClips(args, base)),
  );

  tool(
    "browse",
    "Browse collections",
    "Open a curated collection: handpicked, popular, recent, short (<=45s), top_rated or quotes (word-aligned verbatim quotes). Combine with topic or founder.",
    {
      collection: z.enum(collections),
      topic,
      founder,
      platform,
      ...paging(),
    },
    pagedClipsOutput,
    (args) => result(browse(args, base)),
  );

  tool(
    "list_founders",
    "List founders",
    "Search people in the archive by name or company, with clip counts, sourced company links and dated USD net-worth estimates.",
    {
      query: z.string().max(140).default("").describe("Part of a name or company."),
      sort: z.enum(["name", "clips"]).default("name"),
      ...paging(20, 100),
    },
    listFoundersOutput,
    ({ query, sort, offset, limit }) => {
      const q = fold(query.trim());
      const list = people.filter((p) =>
        fold([p.name, ...p.companies.map((c) => c.company)].join(" ")).includes(q),
      );
      if (sort === "clips") list.sort((a, b) => b.clips - a.clips);
      return result(paginate(list, offset, limit));
    },
  );

  tool(
    "get_founder",
    "Founder profile",
    "Profile one person: companies, net worth, clip counts, top topics, handpicked clip, featured quote, portrait and best clips. Accepts person names, company names (Airbnb) or minor typos.",
    {
      name: z.string().trim().min(1).max(140).describe("Person name, company name (Airbnb), or unambiguous part."),
      limit: z.number().int().min(1).max(25).default(8).describe("How many best clips to include."),
    },
    founderProfileOutput,
    (args) => {
      const profile = founderProfile(args, base);
      return profile.error ? result(profile) : result(profile, formatFounderMarkdown(profile));
    },
  );

  tool(
    "get_clip",
    "Clip details",
    "Get full clip metadata: lesson, topics, credits, every source version with original social link, views, playback URL, MP4 download, byte size, SHA-256 and transcript URLs.",
    { id },
    clipDetailOutput,
    ({ id }) => (byId.has(id) ? result(detail(byId.get(id), base)) : missing()),
  );

  tool(
    "get_transcript",
    "Read transcript",
    "Read a clip's transcript as timestamped text (default) or paged cues with watchAt links. Optionally slice by fromSeconds / toSeconds.",
    {
      id,
      format: z.enum(["text", "cues"]).default("text"),
      fromSeconds: z.number().min(0).max(3600).optional().describe("Only cues at or after this second."),
      toSeconds: z.number().min(0).max(3600).optional().describe("Only cues at or before this second."),
      ...paging(50, 500),
    },
    transcriptOutput,
    ({ id, format, fromSeconds, toSeconds, offset, limit }) => {
      const c = byId.get(id);
      if (!c) return missing();
      const filteredSegments = c.segments.filter(
        (s) =>
          (fromSeconds === undefined || s.t >= fromSeconds) &&
          (toSeconds === undefined || s.t <= toSeconds),
      );
      const head = {
        ...summary(c, base),
        creditSources: c.creditSources,
        downloads: detail(c, base).transcript,
      };
      if (format === "text") {
        const text =
          fromSeconds === undefined && toSeconds === undefined
            ? transcriptText(c)
            : filteredSegments.map((s) => "[" + stamp(s.t) + "] " + s.text).join("\n");
        const payload = { ...head, cues: filteredSegments.length, text };
        return result(
          payload,
          `# ${head.lesson ?? head.title}\nFounders: ${head.people.join(", ") || "Unattributed"} · Watch: ${head.url}\n\n${text}`,
        );
      }
      const paged = paginate(
        filteredSegments.map((s) => ({ ...s, at: stamp(s.t), watchAt: clipUrl(base, c.id, s.t) })),
        offset,
        limit,
      );
      return result({ ...head, ...paged });
    },
  );

  tool(
    "get_library",
    "Archive overview",
    "Get archive coverage and counts, the 13 topics with clip counts, collections, attribution guidance and bulk JSON data links.",
    {},
    libraryOutput,
    () => result(overview(base)),
  );

  // ---------- Standard search and fetch ----------
  // ChatGPT deep research and company knowledge call tools with exactly these
  // names and shapes; other MCP clients should prefer find_advice/get_transcript.
  const searchResult = z.object({
    results: z.array(z.object({ id: z.string(), title: z.string(), url: z.string() })),
  });
  tool(
    "search",
    "Search founder clips (OpenAI research shape)",
    "Search founder clips in the standard search shape used by research clients (returns {results:[{id,title,url}]}).",
    { query: z.string().trim().min(1).max(400).describe("What to look for, in plain language.") },
    searchResult,
    async ({ query }) => {
      const found = await findAdvice({ question: query, limit: 10, perFounder: 2, context: 0 }, base);
      // Weak matches are left out, so research tools see an honest empty result.
      const results = (found.items ?? [])
        .filter((item) => item.relevance !== "weak")
        .map((item) => ({
          id: item.id,
          title: item.lesson + (item.people.length ? " — " + item.people.join(", ") : ""),
          url: item.watchAt ?? item.url,
        }));
      return { content: [{ type: "text", text: JSON.stringify({ results }) }], structuredContent: { results } };
    },
  );
  const fetched = z.object({
    id: z.string(),
    title: z.string(),
    text: z.string(),
    url: z.string(),
    metadata: z.record(z.string(), z.string()).optional(),
  });
  tool(
    "fetch",
    "Fetch a clip (OpenAI research shape)",
    "Standard fetch shape for ChatGPT deep research: returns one clip's lesson, credits, links and timestamped Markdown transcript by id.",
    { id },
    fetched,
    ({ id }) => {
      const c = byId.get(id);
      if (!c) return missing();
      const title = lessonOf(c) ?? c.title;
      const doc = {
        id: c.id,
        title,
        text: clipMarkdown({ clip: c, title, cues: c.segments, base, companyOf }),
        url: clipUrl(base, c.id),
        metadata: {
          founders: c.people.join(", ") || "Unattributed",
          date: c.date,
          length: clock(c.seconds),
          credit: c.credit,
          markdown: markdownUrl(base, c.id),
        },
      };
      return { content: [{ type: "text", text: JSON.stringify(doc) }], structuredContent: doc };
    },
  );

  // ---------- Clip player (MCP App) ----------
  tool(
    "show_clip",
    "Show a clip",
    "Show a video clip inline starting at the given second, with captions, clickable transcript and quote copy, in apps that render MCP Apps (Claude, ChatGPT, VS Code, Goose); elsewhere returns the timestamped watch link.",
    {
      id,
      at: z.number().min(0).max(3600).default(0).describe("Second to start from (e.g. secondsIntoClip)."),
    },
    showClipOutput,
    ({ id, at }) => {
      const c = byId.get(id);
      if (!c) return missing();
      const title = lessonOf(c) ?? c.title;
      const source = c.sources[0];
      const { video, proxy } = playbackUrls(source, base);
      const start = Math.min(at, Math.max(0, (c.seconds || at) - 1));
      const primaryFounder = c.people[0] ?? null;
      const view = {
        id: c.id,
        title,
        people: c.people.join(", "),
        primaryFounder,
        founderSlug: primaryFounder ? slugify(primaryFounder) : null,
        date: c.date,
        length: c.seconds > 0 ? clock(c.seconds) : "",
        at: start,
        url: clipUrl(base, c.id),
        watchAt: clipUrl(base, c.id, start),
        markdown: markdownUrl(base, c.id, start),
        video,
        fallbackVideo: proxy,
        captions: c.segments.length ? base + "/transcripts/" + c.id + ".vtt" : null,
        poster: c.poster ? base + "/stills/" + c.id + ".webp" : null,
        source: source.url ?? null,
        credit: c.credit,
        cues: speakerLines(c.segments, (name) => c.people.includes(name) || !!companyOf(name)).map(
          ({ t, text, label }) => ({ t, text, ...(label && { label }) }),
        ),
      };
      return {
        content: [
          {
            type: "text",
            text:
              "Showing \"" + title + "\"" + (view.people ? " (" + view.people + ")" : "") +
              (start > 0 ? " from " + clock(start) : "") + ". Watch: " + view.watchAt,
          },
        ],
        structuredContent: view,
      };
    },
    {
      _meta: {
        ui: { resourceUri: CLIP_PLAYER_URI },
        "ui/resourceUri": CLIP_PLAYER_URI,
        "openai/outputTemplate": CLIP_PLAYER_URI,
      },
    },
  );
  server.registerResource(
    "clip-player",
    CLIP_PLAYER_URI,
    {
      title: "Clip player",
      description: "Plays a Founder Prism clip from a given second with captions, clickable transcript and quote copy.",
      mimeType: APP_MIME_TYPE,
    },
    (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: APP_MIME_TYPE,
          text: clipPlayerHtml,
          _meta: {
            ui: {
              csp: { resourceDomains: [base, playbackOrigin], connectDomains: [base, playbackOrigin] },
              prefersBorder: true,
            },
          },
        },
      ],
    }),
  );

  // ---------- Resources ----------
  const json = (uri, data) => ({
    contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(data) }],
  });
  server.registerResource(
    "archive",
    "founder-prism://archive/overview",
    { title: "Archive overview", mimeType: "application/json", description: "Coverage, topics, guidance and bulk downloads" },
    (uri) => json(uri, overview(base)),
  );
  server.registerResource(
    "topic",
    new ResourceTemplate("founder-prism://topics/{topic}", {
      list: () => ({
        resources: topicList().map((t) => ({
          uri: "founder-prism://topics/" + t.id,
          name: t.title,
          description: t.about + " (" + t.clips + " clips)",
          mimeType: "application/json",
        })),
      }),
      complete: { topic: (value) => topicIds.filter((t) => t.startsWith(value)) },
    }),
    { title: "Topic", mimeType: "application/json", description: "A library topic and its most useful clips" },
    (uri, { topic }) => {
      const info = topicList().find((t) => t.id === topic);
      if (!info) throw new Error("Unknown topic. Topics: " + topicIds.join(", "));
      return json(uri, { ...info, bestClips: browse({ collection: "top_rated", topic, offset: 0, limit: 25 }, base).items });
    },
  );
  server.registerResource(
    "founder",
    new ResourceTemplate("founder-prism://founders/{name}", {
      list: undefined,
      complete: {
        name: (value) =>
          people
            .filter((p) => fold(p.name).includes(fold(value)))
            .sort((a, b) => b.clips - a.clips)
            .slice(0, 20)
            .map((p) => p.name),
      },
    }),
    { title: "Founder", mimeType: "application/json", description: "One person's profile and best clips" },
    (uri, { name }) => {
      const profile = founderProfile({ name: decodeURIComponent(name), limit: 25 }, base);
      if (profile.error) throw new Error(profile.error);
      return json(uri, profile);
    },
  );
  server.registerResource(
    "clip-transcript",
    new ResourceTemplate("founder-prism://clips/{id}/transcript", { list: undefined }),
    { title: "Clip transcript", mimeType: "application/json", description: "A clip's complete timestamped transcript and attribution" },
    (uri, { id }) => {
      const c = byId.get(id);
      if (!c) throw new Error("Clip not found");
      return json(uri, { ...detail(c, base), segments: c.segments });
    },
  );

  // ---------- Prompts ----------
  const founderName = completable(
    z.string().trim().min(1).max(140).describe("A person in the archive"),
    (value) =>
      people
        .filter((p) => fold(p.name).includes(fold(value ?? "")))
        .sort((a, b) => b.clips - a.clips)
        .slice(0, 20)
        .map((p) => p.name),
  );
  const prompt = (name, title, description, args, text) =>
    server.registerPrompt(name, { title, description, argsSchema: z.object(args) }, (values) => ({
      messages: [{ role: "user", content: { type: "text", text: text(values) } }],
    }));
  const citeRules =
    " Quote only words that appear in the returned passages, cite every quote with its at timestamp and watchAt link, and say \"in a clip credited to X\" when the speaker is unidentified.";
  prompt(
    "ask_the_founders",
    "Ask the founders",
    "Answer a founder question with evidence from the archive, applied to your situation.",
    {
      question: z.string().trim().min(2).max(400).describe("Your question"),
      situation: z.string().trim().max(1200).optional().describe("Optional: your company, stage and constraints"),
    },
    ({ question, situation }) =>
      "Use Founder Prism to answer: " +
      question +
      (situation ? "\n\nMy situation: " + situation : "") +
      "\n\nCall find_advice with the question, then search_passages with one or two other wordings. Group the advice into a few clear principles. Under each, name the founder, give a short quote and link the moment. Note where founders disagree." +
      (situation ? " Finish with concrete next steps for my situation." : " Finish with the three most practical takeaways.") +
      citeRules,
  );
  prompt(
    "founder_playbook",
    "Founder playbook",
    "Distill one founder's principles from their clips in the archive.",
    { founder: founderName },
    ({ founder }) =>
      "Use Founder Prism to build " +
      founder +
      "'s playbook. Call get_founder, then search_clips with founder set to them and sort usefulness, reading transcripts with get_transcript where needed. Write their five to seven core principles, each with a quote and a link to the moment, and list the clips worth watching first." +
      citeRules,
  );
  prompt(
    "compare_founders",
    "Compare founders",
    "Contrast how different founders think about one subject.",
    {
      subject: z.string().trim().min(2).max(240).describe("The subject, such as hiring or fundraising"),
      founders: z.string().trim().max(400).optional().describe("Optional: names separated by commas"),
    },
    ({ subject, founders }) =>
      "Use Founder Prism to compare how founders think about " +
      subject +
      ". Call compare_founders with subject " +
      JSON.stringify(subject) +
      (founders
        ? " and founders " + JSON.stringify(founders.split(",").map((s) => s.trim()).filter(Boolean)) + "."
        : ".") +
      " Show where they agree, where they disagree and why their contexts might differ, with a short quote and link for each view." +
      citeRules,
  );
  prompt(
    "research_lessons",
    "Research a topic",
    "Build a cited synthesis of the archive's lessons on a topic.",
    {
      topic: z.string().trim().min(1).max(240).describe("A subject, such as customer focus"),
    },
    ({ topic }) =>
      "Use Founder Prism to research " +
      topic +
      ". Start with find_advice (limit 8), then search_passages with several wordings and read surrounding context with get_transcript. Summarize distinct lessons, disagreements and practical examples, distinguishing the speakers' words from your interpretation." +
      citeRules,
  );
  return server;
}

export function handler(base) {
  // Refuse subscriptions/listen at once. An accepted stream never has anything
  // to send, so it would hold the function open until the platform stops it.
  return createMcpHandler(() => makeServer(base), { maxSubscriptions: 0 });
}
