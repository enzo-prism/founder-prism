import { playbackOrigin, playbackUrls } from "../server/playback.mjs";
import { byId } from "../server/library.mjs";
import assert from "node:assert/strict";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
const endpoint = new URL(process.argv[2] || "http://127.0.0.1:4398/mcp");
const client = new Client({ name: "founder-prism-verifier", version: "2.0.0" });
await client.connect(new StreamableHTTPClientTransport(endpoint));

const expected = [
  "decision_brief",
  "find_advice",
  "compare_founders",
  "search_passages",
  "search_clips",
  "browse",
  "list_founders",
  "get_founder",
  "get_clip",
  "get_transcript",
  "get_library",
  "search",
  "fetch",
  "show_clip",
];
const { tools } = await client.listTools();
assert.deepEqual(tools.map((t) => t.name).sort(), [...expected].sort());
assert.equal(tools[0].name, "find_advice", "clients that show or try the first tool should reach find_advice");
for (const t of tools) {
  assert(t.title && t.description, t.name + " needs a title and description");
  assert(t.outputSchema, t.name + " needs an outputSchema");
  assert.equal(t.annotations?.readOnlyHint, true, t.name + " must be read-only");
}
assert.match(client.getInstructions() ?? "", /find_advice/);

const call = async (name, args = {}) => {
  const r = await client.callTool({ name, arguments: args });
  assert(!r.isError, name + ": " + JSON.stringify(r.content));
  return r.structuredContent ?? JSON.parse(r.content[0].text);
};

// Overview
const scope = await call("get_library");
assert.equal(new URL(scope.featuredQuotes).pathname, "/data/quotes.json");
assert.equal(scope.popularThreshold, 50_000);
assert.equal(scope.topics.length, 13);
assert(scope.topics.every((t) => t.clips > 0));

// Plain-language questions return relevant founders, each with a cited passage.
const brief = await call("decision_brief", { caseId: "hire-an-operator" });
assert.equal(brief.coverage, "reviewed");
assert.equal(brief.evidence[0].at, 10.18);
const hiring = await call("find_advice", { question: "how do I hire my first engineers?" });
assert.equal(hiring.items.length, 5);
assert(hiring.interpretedAs.topics.includes("hiring"));
assert(hiring.items.every((i) => i.passage && i.watchAt.includes("&t=") && i.lesson));
assert.equal(new Set(hiring.items.map((i) => i.people[0])).size, 5, "one clip per founder");
assert(hiring.items.filter((i) => i.topics.includes("hiring")).length >= 3);
for (const question of ["fundraising advice", "dealing with failure", "competing with a much bigger company"]) {
  const r = await call("find_advice", { question, limit: 3 });
  assert.equal(r.items.length, 3, question);
}
const scoped = await call("find_advice", { question: "design", founder: "chesky", limit: 3 });
assert(scoped.items.length && scoped.items.every((i) => i.people.includes("Brian Chesky")));
const typo = await client.callTool({ name: "find_advice", arguments: { question: "hiring", founder: "Nobody Atall" } });
assert(typo.isError && /list_founders/.test(typo.content[0].text));

// Meaning-based search: each result says how well it matches, a question the
// archive cannot answer is flagged weak, and a named founder's clips come first.
assert(["strong", "partial"].includes(hiring.match), "hiring is covered: " + hiring.match);
assert(hiring.items.every((i) => ["strong", "related", "weak"].includes(i.relevance) && i.similarity > 0));
const offTopic = await call("find_advice", { question: "what flour ratio should I use for a sourdough starter" });
assert.equal(offTopic.match, "weak");
assert(/little on this/.test(offTopic.next));
const firing = await call("find_advice", { question: "when should I fire someone", limit: 3 });
assert.notEqual(firing.items[0].relevance, "weak", "firing finds advice about letting people go");
const naval = await call("find_advice", { question: "Naval on how to get rich" });
assert(naval.items.filter((i) => i.people.includes("Naval Ravikant")).length >= 3, "named founder first");
const emptyResearch = await call("search", { query: "what does GDPR require for a cookie banner" });
assert.equal(emptyResearch.results.length, 0, "weak matches are left out of search");

// Result counts mean something: a common word like "people" is not a match on
// its own, and searching a name still returns every one of that person's clips.
for (const [query, most] of [["firing people", 120], ["how do I build a product people love?", 500]]) {
  const { total } = await call("search_clips", { query, limit: 1 });
  assert(total > 0 && total <= most, query + ": " + total);
}
const byName = await call("search_clips", { query: "Naval Ravikant", limit: 1 });
const credited = await call("search_clips", { founder: "Naval Ravikant", limit: 1 });
assert(byName.total >= credited.total, "a name search covers that person's clips");
const burnout = await call("find_advice", { question: "burnout" });
assert.notEqual(burnout.match, "weak", "burnout is covered through related words");

// Passages: ranked by default, exact phrase on request.
const ranked = await call("search_passages", { query: "fundraising advice", limit: 5 });
assert(ranked.total > 5 && ranked.items[0].passage);
const exact = await call("search_passages", {
  founder: "Brian Chesky",
  query: "hundred people",
  exact: true,
  limit: 3,
});
assert(exact.items.length && exact.items.every((i) => i.passage.toLowerCase().includes("hundred people")));
assert(exact.items[0].watchAt.includes("&t="));
const { id } = exact.items[0];

// Clips, popularity and paging
const popular = await call("search_clips", { category: "popular", limit: 1 });
assert.equal(popular.total, scope.popularClips);
for (const platform of ["Instagram", "TikTok"]) {
  const top = await call("search_clips", { category: "popular", platform, limit: 2 });
  assert(top.items.length);
  for (const item of top.items) {
    assert(item.tags.includes("Popular"));
    const clip = await call("get_clip", { id: item.id });
    assert(clip.sources.some((s) => s.platform === platform && s.views >= 50_000));
  }
}
const chesky = await call("search_clips", { founder: "Brian Chesky", limit: 1 });
assert(chesky.total > 1 && chesky.nextOffset === 1);
const next = await call("search_clips", { founder: "Brian Chesky", limit: 1, offset: 1 });
assert.notEqual(next.items[0].id, chesky.items[0].id);
const topical = await call("search_clips", { topic: "fundraising", sort: "usefulness", limit: 5 });
assert(topical.items.every((i) => i.topics.includes("fundraising")));
const short = await call("search_clips", { maxSeconds: 30, limit: 5 });
assert(short.items.every((i) => i.seconds <= 30));

// Collections
for (const collection of ["handpicked", "popular", "recent", "short", "top_rated", "quotes"]) {
  const page = await call("browse", { collection, limit: 3 });
  assert(page.items.length === 3, collection);
}
const quotes = await call("browse", { collection: "quotes", limit: 2 });
assert(quotes.items[0].text && quotes.items[0].watchAt.includes("&t="));

// People
const people = await call("list_founders", { query: "chesky" });
const person = people.items.find((p) => p.name === "Brian Chesky");
assert.equal(person?.company, "Airbnb");
assert.match(person.source, /^https:/);
assert(person.netWorth.usd > 0 && person.netWorth.asOf && person.netWorth.source);
const busiest = await call("list_founders", { sort: "clips", limit: 2 });
assert(busiest.items[0].clips >= busiest.items[1].clips);
const profile = await call("get_founder", { name: "chesky" });
assert.equal(profile.name, "Brian Chesky");
assert(profile.bestClips.length && profile.topics.length && profile.portrait?.image);
const byCompany = await call("get_founder", { name: "Airbnb" });
assert.equal(byCompany.name, "Brian Chesky");
const byTypo = await call("get_founder", { name: "Jenson Huang" });
assert.equal(byTypo.name, "Jensen Huang");
const compared = await call("compare_founders", {
  subject: "product focus",
  founders: ["Airbnb", "Steve Jobs"],
});
assert.equal(compared.founders.length, 2);
assert(compared.founders.every((f) => f.clips.length >= 1));
const excluded = await call("find_advice", {
  question: "how do I hire my first engineers?",
  excludeIds: [hiring.items[0].id],
  limit: 3,
});
assert(excluded.items.every((i) => i.id !== hiring.items[0].id));
const hiringByViews = await call("search_clips", { query: "hiring", sort: "views", limit: 3 });
assert(hiringByViews.items.length > 0 && hiringByViews.total < 180);
assert.equal(new URL(scope.founderDirectory).pathname, "/data/founders.json");

// Clip detail and transcript
const clip = await call("get_clip", { id });
assert.match(clip.sources[0].sha256, /^[a-f0-9]{64}$/);
assert(clip.sources[0].downloadUrl && clip.transcript.text);
const text = await call("get_transcript", { id });
assert(text.text.startsWith("[0:") && text.cues > 1);
const cues = await call("get_transcript", { id, format: "cues", limit: 1 });
assert(cues.items.length === 1 && cues.total === text.cues && cues.items[0].watchAt.includes(id));
const sliced = await call("get_transcript", { id, format: "cues", fromSeconds: 5, toSeconds: 20 });
assert(sliced.items.every((c) => c.t >= 5 && c.t <= 20));
const missing = await client.callTool({ name: "get_clip", arguments: { id: "missing" } });
assert(missing.isError);

const emptyBrief = await client.callTool({ name: "decision_brief", arguments: {} });
assert(emptyBrief.isError && /hire-an-operator/.test(emptyBrief.content[0].text), "an empty brief lists the examples");

// The archive never changes between deployments. The server says so, and a
// client that asks to listen anyway gets an answer instead of an open stream.
const capabilities = client.getServerCapabilities();
for (const kind of ["tools", "resources", "prompts"]) assert.equal(capabilities[kind].listChanged, false, kind);
const listen = await fetch(endpoint, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": "2026-07-28",
    "mcp-method": "subscriptions/listen",
  },
  body: JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "subscriptions/listen",
    params: {
      notifications: { toolsListChanged: true },
      _meta: {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientInfo": { name: "founder-prism-verifier", version: "2.0.0" },
        "io.modelcontextprotocol/clientCapabilities": {},
      },
    },
  }),
  signal: AbortSignal.timeout(5000),
});
assert.match(await listen.text(), /Subscription limit reached/);

// Resources and prompts
const { resources } = await client.listResources();
assert(resources.some((r) => r.uri === "founder-prism://archive/overview"));
assert(resources.some((r) => r.uri === "founder-prism://topics/hiring"));
assert((await client.listResourceTemplates()).resourceTemplates.length >= 3);
const transcript = await client.readResource({ uri: "founder-prism://clips/" + id + "/transcript" });
assert.equal(JSON.parse(transcript.contents[0].text).segments.length, text.cues);
const topicResource = await client.readResource({ uri: "founder-prism://topics/hiring" });
assert(JSON.parse(topicResource.contents[0].text).bestClips.length);
const founderResource = await client.readResource({ uri: "founder-prism://founders/Brian%20Chesky" });
assert.equal(JSON.parse(founderResource.contents[0].text).name, "Brian Chesky");
const { prompts } = await client.listPrompts();
assert.deepEqual(
  prompts.map((p) => p.name).sort(),
  ["ask_the_founders", "compare_founders", "founder_playbook", "research_lessons"],
);
const prompt = await client.getPrompt({ name: "research_lessons", arguments: { topic: "customer focus" } });
assert(prompt.messages[0].content.text.includes("customer focus"));
const completion = await client.complete({
  ref: { type: "ref/prompt", name: "founder_playbook" },
  argument: { name: "founder", value: "ches" },
});
assert(completion.completion.values.includes("Brian Chesky"));

// Standard search and fetch (ChatGPT deep research and company knowledge)
const found = await call("search", { query: "hiring my first engineers" });
assert(found.results.length >= 5);
assert(found.results.every((r) => r.id && r.title && new URL(r.url).searchParams.get("clip") === r.id));
const doc = await call("fetch", { id: found.results[0].id });
assert.equal(doc.id, found.results[0].id);
assert(doc.text.startsWith("# ") && doc.text.includes("## Transcript") && doc.url.includes(doc.id));
assert.equal(typeof doc.metadata.founders, "string");
// Clip player (MCP App): the tool points at a ui:// resource served as an MCP App.
const show = tools.find((t) => t.name === "show_clip");
assert.equal(show._meta?.ui?.resourceUri, "ui://founder-prism/clip-player.html");
const siteOrigin = new URL(scope.founderDirectory).origin;
const shown = await call("show_clip", { id: hiring.items[0].id, at: hiring.items[0].secondsIntoClip });
assert.equal(shown.video, playbackUrls(byId.get(shown.id).sources[0], siteOrigin).video);
assert(shown.cues.length && shown.watchAt.includes("&t="));
const player = await client.readResource({ uri: "ui://founder-prism/clip-player.html" });
assert.equal(player.contents[0].mimeType, "text/html;profile=mcp-app");
assert(player.contents[0].text.includes("ui/initialize"));
assert.deepEqual(player.contents[0]._meta.ui.csp.resourceDomains, [siteOrigin, playbackOrigin]);
assert.equal(tools.find((t) => t.name === "find_advice")._meta?.["anthropic/alwaysLoad"], true);

// A client that agreed on 2025-11-25 but names its own newer revision in the
// header still gets its tools. Requests that really use the newer revision,
// or ask for one that is malformed, are left to the SDK.
const raw = (method, version, params) => fetch(endpoint, {
  method: "POST",
  headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": version },
  body: JSON.stringify({ jsonrpc: "2.0", ...(method.startsWith("notifications/") ? {} : { id: 1 }), method, params }),
});
assert.equal((await raw("notifications/initialized", "2026-07-28")).status, 202);
const mismatched = await raw("tools/list", "2026-07-28");
assert.equal(mismatched.status, 200);
assert.match(await mismatched.text(), /find_advice/);
assert.equal((await raw("server/discover", "2026-07-28")).status, 400);

console.log(
  "Remote MCP passed",
  tools.length,
  "tools, plain-language advice, ranked and exact passages, filters, collections, founder profiles, transcripts, resources, prompts and completions for",
  scope.clips,
  "clips.",
);
await client.close();
