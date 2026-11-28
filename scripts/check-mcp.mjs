import assert from "node:assert/strict";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
const endpoint = new URL(process.argv[2] || "http://127.0.0.1:4398/mcp");
const client = new Client({ name: "founder-prism-verifier", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(endpoint));
const { tools } = await client.listTools();
assert.equal(tools.length, 6);
const call = async (name, args = {}) => {
  const r = await client.callTool({ name, arguments: args });
  assert(!r.isError, JSON.stringify(r.content));
  return r.structuredContent ?? JSON.parse(r.content[0].text);
};
const scope = await call("get_library");
assert.equal(new URL(scope.featuredQuotes).pathname, "/data/quotes.json");
assert.equal(scope.popularThreshold, 50_000);
const popular = await call("search_clips", { category: "popular", limit: 1 });
assert.equal(popular.total, scope.popularClips);
for (const platform of ["Instagram", "TikTok"]) {
  const ranked = await call("search_clips", {
    category: "popular",
    platform,
    limit: 2,
  });
  assert(ranked.items.length);
  for (const item of ranked.items) {
    assert(item.tags.includes("Popular"));
    const clip = await call("get_clip", { id: item.id });
    assert(
      clip.sources.some((s) => s.platform === platform && s.views >= 50_000),
    );
  }
}
const people = await call("list_founders", { query: "chesky" });
const chesky = people.items.find((p) => p.name === "Brian Chesky");
assert.equal(chesky?.company, "Airbnb");
assert.match(chesky.source, /^https:/);
assert.equal(chesky.companies[0].company, "Airbnb");
assert(chesky.netWorth.usd > 0 && chesky.netWorth.asOf && chesky.netWorth.source);
assert.equal(new URL(scope.founderDirectory).pathname, "/data/founders.json");
const clips = await call("search_clips", { founder: "Brian Chesky", limit: 1 });
assert(clips.total > 1 && clips.nextOffset === 1);
const next = await call("search_clips", {
  founder: "Brian Chesky",
  limit: 1,
  offset: 1,
});
assert.notEqual(next.items[0].id, clips.items[0].id);
const hits = await call("search_passages", {
  founder: "Brian Chesky",
  query: "hundred people",
  limit: 3,
});
assert(hits.items[0].watchAt.includes("&t="));
const { id } = hits.items[0];
const clip = await call("get_clip", { id });
assert.match(clip.sources[0].sha256, /^[a-f0-9]{64}$/);
assert(clip.sources[0].downloadUrl && clip.transcript.text);
const transcript = await call("get_transcript", { id, limit: 1 });
assert(transcript.items.length === 1 && transcript.total > 1);
const result = await client.callTool({
  name: "get_clip",
  arguments: { id: "missing" },
});
assert(result.isError);
assert(
  (await client.listResources()).resources.some(
    (r) => r.uri === "founder-prism://archive/overview",
  ),
);
assert((await client.listResourceTemplates()).resourceTemplates.length);
const resource = await client.readResource({
  uri: "founder-prism://clips/" + id + "/transcript",
});
assert(
  JSON.parse(resource.contents[0].text).segments.length === transcript.total,
);
const prompt = await client.getPrompt({
  name: "research_lessons",
  arguments: { topic: "customer focus" },
});
assert(prompt.messages[0].content.text.includes("customer focus"));
console.log(
  "Remote MCP passed tools, search, pagination, downloads, transcript resources and the research prompt for",
  scope.clips,
  "clips.",
);
await client.close();
