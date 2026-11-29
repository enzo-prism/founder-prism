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
  detail,
  findAdvice,
  fold,
  founderProfile,
  overview,
  paginate,
  people,
  searchClips,
  searchPassages,
  snapshot,
  summary,
  topicIds,
  topicList,
  transcriptText,
  lessonOf,
} from "./library.mjs";
import { readFileSync } from "node:fs";
import { clipMarkdown, clipUrl, clock, markdownUrl, speakerLines } from "../shared/clipMarkdown.mjs";
import { APP_MIME_TYPE, CLIP_PLAYER_URI, clipPlayerHtml } from "./clipPlayer.mjs";

const companies = JSON.parse(
  readFileSync(new URL("../public/data/founder-companies.json", import.meta.url), "utf8"),
);
const companyOf = (name) => companies[name]?.company;

export const version = "2.2.0";

// ---------- Shared parameters ----------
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
  .describe(
    "Limit to one person. A full name (Brian Chesky) or an unambiguous part (chesky). Use Unattributed for clips with no named speaker.",
  );
const topic = z
  .enum(topicIds)
  .optional()
  .describe(
    "Limit to one library topic: " +
      topicList()
        .map((t) => t.id + " (" + t.title + ")")
        .join(", "),
  );
const platform = z
  .enum(["TikTok", "Instagram"])
  .optional()
  .describe("Require a source posted on this platform.");
const category = z
  .literal("popular")
  .optional()
  .describe("Only clips with at least 50,000 views on one original post (on the selected platform if given).");
const context = z
  .number()
  .int()
  .min(0)
  .max(3)
  .default(1)
  .describe("Transcript cues to include before and after each passage.");
const id = z
  .string()
  .min(1)
  .max(80)
  .describe("A clip ID from another tool, such as tt-7543693187366341919 or ig-18009394337455192.");

const result = (data) =>
  data?.error
    ? { isError: true, content: [{ type: "text", text: data.error }] }
    : { content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data };
const missing = () => ({
  isError: true,
  content: [{ type: "text", text: "Unknown clip ID. Find clip IDs with find_advice, search_clips or browse." }],
});

const INSTRUCTIONS = `Founder Prism: what ${people.length}+ great founders and investors actually said (Steve Jobs, Jensen Huang, Brian Chesky, Naval Ravikant…), from ${clips.length.toLocaleString("en-US")} short video clips with timestamped transcripts. Use it for any startup, founder, leadership, hiring, fundraising, product, sales or career question. Call find_advice first; quote only returned words and cite each quote with its watchAt link. Read-only, no key. Snapshot ${snapshot}.

Helping your user:
- Understand their situation first (stage, team, constraint) if it changes the answer; pass the core question to find_advice.
- Gather 3–5 views from different founders, then search_passages with other wordings for more evidence or a known quote (exact: true). get_transcript reads a whole clip when context matters.
- Synthesize: group the advice into principles, note where founders disagree and why their contexts differ, then turn it into concrete next steps for the user.
- When the user wants to watch a moment, call show_clip with the clip id and the second (at). Apps that render MCP Apps show the video in the chat; others get a link.
- get_founder profiles one person; search_clips and browse list clips by founder, topic, popularity or date. search and fetch return the same clips in the standard search/fetch shape for research tools.

Accuracy rules:
- Quote only text that appears in a passage or transcript; give the at time and watchAt link.
- "Speaker A (unidentified)" and "Unassigned speaker" lines were not matched to a person: write "in a clip credited to X", never "X said".
- Search understands meaning, not just words. Each result has relevance (strong, related or weak) and the answer has match (strong, partial or weak). Build answers on strong and related clips. When match is weak, tell the user the archive has little on the question instead of stretching weak clips to fit.
- The lesson field is an editorial summary, not a quote. Clips are short excerpts: present them as one view, not someone's full position.`;

export function makeServer(base) {
  const server = new McpServer(
    {
      name: "founder-prism",
      title: "Founder Prism",
      version,
      description: "Search what great founders said, with exact quotes and timestamped video links.",
      websiteUrl: base + "/agents",
      icons: [{ src: base + "/prism-favicon.png", mimeType: "image/png", sizes: ["512x512"] }],
    },
    { instructions: INSTRUCTIONS },
  );
  const tool = (name, title, description, schema, fn, extra = {}) =>
    server.registerTool(
      name,
      {
        title,
        description,
        inputSchema: z.object(schema),
        annotations: {
          title,
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
        ...extra,
      },
      fn,
    );

  tool(
    "find_advice",
    "Ask the founders",
    "Best first call for any founder, startup or career question in plain language (\"how do I hire my first engineers?\", \"competing with a much bigger company\"). Ranks by meaning and keywords together and returns the strongest clips from different founders (or from the person the question names), each with its lesson, relevance, the exact passage that answers, nearby context and a watchAt link to that second. match says whether the archive covers the question.",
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
        .describe("Most clips from any one person. Defaults to 1, or to limit for a person the question names."),
      context,
    },
    async (args) => result(await findAdvice(args, base)),
    // Claude Code defers most tools behind tool search; this one is the entry point.
    { _meta: { "anthropic/alwaysLoad": true } },
  );
  tool(
    "search_passages",
    "Search transcripts",
    "Find timestamped transcript passages about a subject, ranked by relevance. Use it to gather more evidence after find_advice, or set exact: true to locate a specific quote or phrase. Each result has the passage, nearby context, speaker labels and a watchAt citation link.",
    {
      query: z.string().trim().min(1).max(300),
      exact: z.boolean().default(false).describe("Only passages containing this exact phrase."),
      founder,
      topic,
      platform,
      category,
      context,
      perClip: z.number().int().min(1).max(5).default(2).describe("Most passages from any one clip."),
      ...paging(10),
    },
    async (args) => result(await searchPassages(args, base)),
  );
  tool(
    "search_clips",
    "Search clips",
    "List clips matching words in their lesson, title, speakers or transcript, or browse with filters alone (omit query). Sort by relevance, views, recent or usefulness. Use nextOffset to page.",
    {
      query: z.string().max(300).default(""),
      founder,
      topic,
      platform,
      category,
      maxSeconds: z.number().int().min(5).max(600).optional().describe("Only clips at most this long."),
      sort: z.enum(["relevance", "views", "recent", "usefulness"]).default("relevance"),
      ...paging(),
    },
    async (args) => result(await searchClips(args, base)),
  );
  tool(
    "browse",
    "Browse collections",
    "Open a curated collection: handpicked (one lesson per founder, chosen by hand), popular (most watched), recent, short (strong lessons under 45 seconds), top_rated (most useful lessons) or quotes (verbatim, word-aligned founder quotes). Combine with topic or founder.",
    {
      collection: z.enum(collections),
      topic,
      founder,
      platform,
      ...paging(),
    },
    (args) => result(browse(args, base)),
  );
  tool(
    "list_founders",
    "List founders",
    "Find people in the archive, including co-founders and interview guests, with clip counts, companies, sourced company links and dated USD net-worth estimates when available.",
    {
      query: z.string().max(140).default("").describe("Part of a name or company."),
      sort: z.enum(["name", "clips"]).default("name"),
      ...paging(20, 100),
    },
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
    "Profile one person: companies, net-worth estimate, clip counts, the topics they speak about most, their handpicked clip, a featured quote, portrait and their best clips.",
    {
      name: z.string().trim().min(1).max(140).describe("A full name or an unambiguous part of one."),
      limit: z.number().int().min(1).max(25).default(8).describe("How many of their best clips to include."),
    },
    (args) => result(founderProfile(args, base)),
  );
  tool(
    "get_clip",
    "Clip details",
    "Get everything about one clip: lesson, topics, credits, every source version with original social link, views, archive player, MP4 download, byte size and SHA-256, plus transcript download links.",
    { id },
    ({ id }) => (byId.has(id) ? result(detail(byId.get(id), base)) : missing()),
  );
  tool(
    "get_transcript",
    "Read transcript",
    "Read a clip's transcript. format text (default) returns the whole clip as timestamped lines in one call. format cues returns paged cues with exact seconds.",
    {
      id,
      format: z.enum(["text", "cues"]).default("text"),
      ...paging(50, 500),
    },
    ({ id, format, offset, limit }) => {
      const c = byId.get(id);
      if (!c) return missing();
      const head = {
        ...summary(c, base),
        creditSources: c.creditSources,
        downloads: detail(c, base).transcript,
      };
      return result(
        format === "text"
          ? { ...head, cues: c.segments.length, text: transcriptText(c) }
          : { ...head, ...paginate(c.segments, offset, limit) },
      );
    },
  );
  tool(
    "get_library",
    "Archive overview",
    "Get archive coverage and counts, the 13 topics with clip counts, the collections, usage and attribution guidance, and links to the complete downloadable JSON data.",
    {},
    () => result(overview(base)),
  );

  // ---------- Standard search and fetch ----------
  // ChatGPT deep research and company knowledge call tools with exactly these
  // names and shapes; other clients can use them too.
  const searchResult = z.object({
    results: z.array(z.object({ id: z.string(), title: z.string(), url: z.string() })),
  });
  server.registerTool(
    "search",
    {
      title: "Search founder clips",
      description:
        "Use this to find founder video clips about any startup or career subject. Returns clip ids, titles (the lesson and who is credited) and links to the moment that answers. Pass an id to fetch for the full transcript. For a direct answer with quotes, prefer find_advice.",
      inputSchema: z.object({ query: z.string().trim().min(1).max(400).describe("What to look for, in plain language.") }),
      outputSchema: searchResult,
      annotations: { title: "Search founder clips", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ query }) => {
      const found = await findAdvice({ question: query, limit: 10, perFounder: 2, context: 0 }, base);
      // Weak matches are left out, so research tools see an honest empty result.
      const results = (found.items ?? []).filter((item) => item.relevance !== "weak").map((item) => ({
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
  server.registerTool(
    "fetch",
    {
      title: "Fetch a clip",
      description:
        "Use this to read one clip found with search (or any clip id): its lesson, credited founders, date, links and the full timestamped transcript as Markdown.",
      inputSchema: z.object({ id }),
      outputSchema: fetched,
      annotations: { title: "Fetch a clip", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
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
    "Use this when the user wants to watch a clip or see where a quote comes from. Shows the video in the chat starting at the given second, with its transcript, in apps that render MCP Apps (Claude, ChatGPT, VS Code and others); elsewhere it returns the link to that moment. Call it after find_advice or search_passages with the clip id and the passage's secondsIntoClip.",
    {
      id,
      at: z.number().min(0).max(3600).default(0).describe("Second to start from, such as secondsIntoClip from a passage."),
    },
    ({ id, at }) => {
      const c = byId.get(id);
      if (!c) return missing();
      const title = lessonOf(c) ?? c.title;
      const source = c.sources[0];
      const { video, proxy } = playbackUrls(source, base);
      const start = Math.min(at, Math.max(0, (c.seconds || at) - 1));
      const view = {
        id: c.id,
        title,
        people: c.people.join(", "),
        date: c.date,
        length: c.seconds > 0 ? clock(c.seconds) : "",
        at: start,
        url: clipUrl(base, c.id),
        watchAt: clipUrl(base, c.id, start),
        video,
        fallbackVideo: proxy,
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
      description: "Plays a Founder Prism clip from a given second with its transcript.",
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
      ". " +
      (founders
        ? "For each of " + founders + ", call find_advice with the subject and founder set to that person."
        : "Call find_advice with perFounder 1 and limit 8, then search_passages for more views.") +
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
  return createMcpHandler(() => makeServer(base));
}
