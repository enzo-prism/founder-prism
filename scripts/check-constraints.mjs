// Start npm run mcp first. Exercise the actual POST handler and MCP transport.
import assert from "node:assert/strict";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import fixtures from "./constraint-cases.json" with { type: "json" };
import { decisionById, decisionContext } from "../server/reviewed-decisions.mjs";
import { briefSchema } from "../server/decision-brief.mjs";
import { writeFile } from "node:fs/promises";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:4398");
const mcp = new Client({name:"founder-prism-verifier",version:"2.0.0"});
const results = [];
const required = {
  "product-or-distribution": /qualified prospects.*repeat use/i,
  "first-customers": /introductions.*meet/i,
  "hire-an-operator": /temporary.*recurring/i,
  "bootstrap-or-raise": /minimum milestone.*funding/i,
  "price-a-service": /existing commitments.*new prospects.*renewal/i,
  "choose-a-niche": /acquisition.*before dropping/i,
  "run-an-experiment": /commitments.*delivery.*promised scope/i,
  "automate-a-workflow": /required work running.*parallel/i,
  "delegate-to-agents": /synthetic.*local/i,
  "ship-or-polish": /pause.*fix.*verify.*before release/i,
};
assert.equal(fixtures.length, 10);
assert.equal(new Set(fixtures.map(f => f.caseId)).size, 10);
await mcp.connect(new StreamableHTTPClientTransport(new URL("/mcp", base)));
try {
  for (const {caseId, inputs, check} of fixtures) {
    const example = decisionById.get(caseId);
    assert.equal(inputs.length, 3);
    let canonical;
    for (const input of inputs) {
      const response = await fetch(new URL("/api/decision",base), {
        method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(input),
      });
      assert.equal(response.status, 200);
      assert.match(response.headers.get("cache-control"), /no-store/);
      const web = briefSchema.parse(await response.json());
      const answer = await mcp.callTool({name:"decision_brief", arguments:input});
      assert(!answer.isError);
      const tool = briefSchema.parse(answer.structuredContent);
      assert.deepEqual(web, tool);
      assert.equal(web.question, inputs[2].question);
      assert.equal(web.constraint, inputs[2].constraint);
      assert.equal(web.coverage, "related");
      assert.equal(web.id, null);
      assert.equal(web.publicUrl, null);
      assert.notEqual(web.nextStep, example.nextStep);
      assert.match(web.nextStep, required[caseId]);
      assert.match(web.unresolved, /\?$/);
      assert.deepEqual(web.evidence.map(e=>e.clipId),example.evidence.map(e=>e.clipId));
      assert(web.evidence.every(e=>e.attribution && e.review && e.watchAt.includes("&t=")));
      // Search clients (including iPhone) have one field. Append any
      // separate constraint, and verify they see the same decision guidance.
      const q = [input.question,input.constraint].filter(Boolean).join(" ");
      const url = new URL("/api/search", base);
      url.searchParams.set("q", q);
      const search = await (await fetch(url)).json();
      assert.equal(search.decisionId, undefined);
      assert.equal(search.match, "partial", caseId);
      assert.equal(search.guidance?.question, web.unresolved, caseId);
      assert.equal(search.guidance?.test, web.nextStep, caseId);
      assert(search.advice.some(a => a.id === web.evidence[0].clipId && a.attribution && a.review), caseId);
      const advice = await mcp.callTool({name:"find_advice", arguments:{question:q}});
      assert(!advice.isError);
      assert.equal(advice.structuredContent.match, "partial");
      assert.deepEqual(advice.structuredContent.guidance, search.guidance);
      assert(advice.structuredContent.items[0].attribution && advice.structuredContent.items[0].review);
      canonical ??= web;
      assert.deepEqual(web, canonical);
      results.push({caseId,input,check,web:"pass",mcp:"pass",findAdvice:"pass",searchAPI:"pass",coverage:web.coverage,
        returnedConstraint:web.constraint,clarification:web.unresolved,nextStep:web.nextStep,
        clips:web.evidence.map(e=>e.clipId)});
    }
  }
} finally { await mcp.close(); }
const q = "Should I raise the price of my service?";
assert.equal(decisionContext("My margin is 1.5%. " + q + " Renewal is soon.", "No upsells.").constraint,
  "My margin is 1.5%. Renewal is soon. No upsells.");
assert.equal(decisionContext(q + " Should I narrow my target market?").item, undefined);
assert.equal(decisionContext("Should I not raise the price of my service?").item, undefined);
if (process.argv[3]) await writeFile(process.argv[3],JSON.stringify({scope:"Local web POST, MCP decision_brief and find_advice, and shared iPhone/web search API. Synthetic inputs. Compared constraints, coverage, attribution, proposed tests and semantic equivalence.",results},null,2)+"\n");
console.log(results.length + " original inputs passed on web, MCP and the shared search API.");
