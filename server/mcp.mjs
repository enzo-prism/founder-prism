import {
  createMcpHandler,
  McpServer,
  ResourceTemplate,
} from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import {
  byId,
  detail,
  fold,
  overview,
  paginate,
  people,
  searchClips,
  searchPassages,
} from "./library.mjs";

const paging = {
  offset: z.number().int().min(0).default(0),
  limit: z.number().int().min(1).max(50).default(12),
};
const filters = {
  founder: z
    .string()
    .trim()
    .min(1)
    .max(140)
    .optional()
    .describe("Exact directory name, or Unattributed"),
  platform: z.enum(["TikTok", "Instagram"]).optional(),
  category: z
    .literal("popular")
    .optional()
    .describe(
      "At least 50,000 views on one original post, on the selected platform if supplied.",
    ),
};
const id = z
  .string()
  .min(1)
  .max(80)
  .describe("A clip ID from search_clips, such as tt-7543693187366341919");
const result = (data) => ({
  content: [{ type: "text", text: JSON.stringify(data) }],
  structuredContent: data,
});
const missing = () => ({
  isError: true,
  content: [
    {
      type: "text",
      text: "Unknown clip ID. Find its exact ID with search_clips.",
    },
  ],
});
export function makeServer(base) {
  const server = new McpServer(
    {
      name: "founder-prism",
      title: "Founder Prism",
      version: "1.0.0",
      websiteUrl: base,
    },
    {
      instructions:
        "Browse founders and search real spoken passages. Cite the clip URL and timestamp. Preserve transcript review status and uncertain speaker attribution. The public catalog contains all clip metadata and cues.",
    },
  );
  function tool(name, description, schema, fn) {
    server.registerTool(
      name,
      {
        description,
        inputSchema: z.object(schema),
        annotations: {
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      fn,
    );
  }
  tool(
    "get_library",
    "Get archive coverage, attribution guidance, and the complete downloadable JSON catalog.",
    {},
    () => result(overview(base)),
  );
  tool(
    "list_founders",
    "Browse named people, including co-founders and interview guests, with clip counts, companies founded and dated, sourced USD net-worth estimates when available.",
    { query: z.string().max(140).default(""), ...paging },
    ({ query, offset, limit }) =>
      result(
        paginate(
          people.filter((p) =>
            fold(
              [p.name, ...p.companies.map((c) => c.company)].join(" "),
            ).includes(fold(query)),
          ),
          offset,
          limit,
        ),
      ),
  );
  tool(
    "search_clips",
    "Browse the full library or search titles, names, and transcript text. All query words must match. Use nextOffset to continue.",
    { query: z.string().max(300).default(""), ...filters, ...paging },
    (args) => result(searchClips(args, base)),
  );
  tool(
    "search_passages",
    "Find timestamped passages that contain every query term. Exact phrases rank first. Results include source links suitable for citations.",
    { query: z.string().trim().min(1).max(300), ...filters, ...paging },
    (args) => result(searchPassages(args, base)),
  );
  tool(
    "get_clip",
    "Get every source version, original social link, archive player, public MP4 download, byte size, SHA-256, transcript downloads, and attribution for a clip.",
    { id },
    ({ id }) => (byId.has(id) ? result(detail(byId.get(id), base)) : missing()),
  );
  tool(
    "get_transcript",
    "Read timestamped transcript cues with review status and complete text, WebVTT and JSON download links.",
    { id, ...paging },
    ({ id, offset, limit }) => {
      const c = byId.get(id);
      if (!c) return missing();
      return result({
        id,
        title: c.title,
        people: c.people,
        credit: c.credit,
        creditSources: c.creditSources,
        review: c.review,
        downloads: detail(c, base).transcript,
        ...paginate(c.segments, offset, limit),
      });
    },
  );
  server.registerResource(
    "archive",
    "founder-prism://archive/overview",
    {
      mimeType: "application/json",
      description: "Collection scope and bulk download",
    },
    (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(overview(base)),
        },
      ],
    }),
  );
  server.registerResource(
    "clip-transcript",
    new ResourceTemplate("founder-prism://clips/{id}/transcript", {
      list: undefined,
    }),
    {
      mimeType: "application/json",
      description:
        "Read the complete timestamped transcript and its attribution",
    },
    (uri, { id }) => {
      const c = byId.get(id);
      if (!c) throw new Error("Clip not found");
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify({ ...detail(c, base), segments: c.segments }),
          },
        ],
      };
    },
  );
  server.registerPrompt(
    "research_lessons",
    {
      description: "Build a cited synthesis from clips about a topic.",
      argsSchema: z.object({ topic: z.string().trim().min(1).max(240) }),
    },
    ({ topic }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text:
              "Use Founder Prism to research " +
              topic +
              ". Search several wordings with search_passages and search_clips. Read surrounding cues with get_transcript. Summarize distinct lessons, disagreements, and practical examples. Link each point to its clip and time. Distinguish the words of a speaker from your interpretation, and retain attribution uncertainty.",
          },
        },
      ],
    }),
  );
  return server;
}
export function handler(base) {
  return createMcpHandler(() => makeServer(base));
}
