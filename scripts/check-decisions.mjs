import assert from "node:assert/strict";
import { byId, findAdvice, siteSearch } from "../server/library.mjs";
import {
  decisionCases,
  reviewedDecision,
} from "../server/reviewed-decisions.mjs";
import { decisionBrief, briefSchema } from "../server/decision-brief.mjs";
import { scorePilot } from "./score-decision-pilot.mjs";
import index from "../shared/decision-index.json" with { type: "json" };
import { randomUUID } from "node:crypto";

const base = "https://founderprism.app";
assert.deepEqual(
  index,
  decisionCases.map(({ id, question, constraint }) => ({
    id,
    question,
    constraint,
  })),
);
assert.equal(new Set(index.map((d) => d.id)).size, index.length);
for (const item of decisionCases) {
  assert.match(item.id, /^[a-z0-9-]+$/);
  const brief = briefSchema.parse(
    await decisionBrief({ caseId: item.id }, base),
  );
  assert(brief.evidence.length >= 2 && brief.evidence.length <= 3);
  assert.equal(
    new Set(item.evidence.map((e) => e.clipId)).size,
    brief.evidence.length,
  );
  assert(byId.has(item.runnerUp.clipId));
  for (const phrase of [item.question, ...item.aliases])
    assert.equal(reviewedDecision(phrase)?.id, item.id);
  for (const [i, e] of item.evidence.entries()) {
    const clip = byId.get(e.clipId);
    const start = clip.segments.findIndex(
      (c) => c.t === e.t && e.transcript.startsWith(c.text),
    );
    const end = clip.segments.findIndex(
      (c, i) =>
        i >= start && c.t === e.lastCueAt && e.transcript.endsWith(c.text),
    );
    assert(start >= 0 && end >= start, item.id + " has a stale timestamp");
    assert.equal(
      clip.segments
        .slice(start, end + 1)
        .map((c) => c.text)
        .join(" "),
      e.transcript,
    );
    assert(clip.sources.some((s) => s.url === brief.evidence[i].source));
    assert.equal(
      new URL(brief.evidence[i].watchAt).searchParams.get("t"),
      String(e.t),
    );
  }
}
if (process.argv.includes("--catalog-only")) {
  console.log(
    "Verified all reviewed decision excerpts against their source cues and timestamps.",
  );
} else {
  const query = "How do I get my first 100 customers?";
  const advice = await findAdvice({ question: query }, base);
  const site = await siteSearch(query, {}, base);
  assert.equal(advice.items[0].id, "tt-7650369876355222798");
  assert.equal(site.advice[0].t, 11.02);
  assert.equal(site.items[0].t, 11.02);
  assert.equal(site.decisionId, "first-customers");
  const adapted = await decisionBrief(
    { question: query, constraint: "I have one week" },
    base,
  );
  assert.equal(adapted.coverage, "related");
  assert.match(adapted.nextStep, /Answer this question first/);
  const product = await siteSearch("How do I build a product people love?", {}, base);
  assert.deepEqual(product.advice.slice(0, 2).map(a => [a.id, a.t]), [
    ["tt-7614947020607884558", 8.7], ["tt-7700064137501560078", 0],
  ]);
  assert.match(product.advice[0].passage, /go deep and narrow/);
  assert.match(product.advice[1].passage, /experience of just one person/);
  assert.match(product.advice[1].attribution, /not identified/);
  assert.equal(new Set(product.advice.map(a => a.people[0])).size, product.advice.length);
  assert.equal(adapted.evidence[0].at, 11.02);
  assert.equal(adapted.constraint, "I have one week");
  assert.equal(adapted.publicUrl, null);
  const restricted = await findAdvice(
    { question: query, excludeIds: [advice.items[0].id] },
    base,
  );
  assert(restricted.items.every((x) => x.id !== advice.items[0].id));
  const founder = await siteSearch(query, { founder: "Steve Jobs" }, base);
  assert(
    founder.items.every((x) => byId.get(x.id).people.includes("Steve Jobs")),
  );
  assert.equal(
    reviewedDecision(
      "How can we acquire our first one hundred paying customers?",
    )?.id,
    "first-customers",
  );
  assert.equal(
    reviewedDecision("How do I make my first 100 videos?"),
    undefined,
  );
  const none = await decisionBrief(
    { question: "What flour ratio should I use for sourdough starter?" },
    base,
  );
  assert.equal(none.coverage, "insufficient");
  assert.deepEqual(none.evidence, []);
  assert((await decisionBrief({ caseId: "missing" }, base)).error);
  assert((await decisionBrief({}, base)).error);
  assert((await decisionBrief({ caseId: "missing", constraint: "two people" }, base)).error);
  // Extra fields beside a real question do not turn it away.
  const own = "Should I raise venture capital or bootstrap?";
  assert.deepEqual(
    await decisionBrief({ caseId: decisionCases[0].id, question: own }, base),
    await decisionBrief({ question: own }, base),
  );
  assert.equal((await decisionBrief({ caseId: decisionCases[0].id, constraint: "two people" }, base)).coverage, "related");
  const t = Date.UTC(2026, 0, 1),
    day = 86400000;
  const row = (p, n, origin) => ({
    id: randomUUID(),
    participant: "P0" + p,
    origin,
    preference: p < 4 ? "grounded" : "usual",
    impact: "Sharpened",
    startedAt: new Date(t + day * n).toISOString(),
    completedAt: new Date(t + day * n + 2000).toISOString(),
  });
  const rows = [];
  for (let p = 1; p <= 5; p++) {
    rows.push(row(p, 0, "invited"), row(p, 1, "invited"));
    if (p <= 3) rows.push(row(p, 4, "independent"));
  }
  rows[rows.length - 1].preference = "grounded";
  const file = { version: 1, records: rows },
    result = scorePilot([file, file], t + 20 * day);
  assert.equal(result.comparisons, 10);
  assert.equal(result.evidencePreferred, 7);
  assert.equal(result.unpromptedReturns, 3);
  assert.equal(result.preferenceResult, "met");
  assert.equal(result.returnResult, "met");
  assert.equal(
    scorePilot([{ version: 1, records: [row(1, 0, "invited")] }], t + day)
      .returnResult,
    "incomplete",
  );
  console.log(
    "Verified decision evidence, ranking, exclusions, weak coverage and pilot scoring.",
  );
}
