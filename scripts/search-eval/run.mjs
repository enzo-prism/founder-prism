// Scores find_advice against hand-judged answers. Each question in
// questions.json has judged clips in judgments.json: 2 = directly answers it,
// 1 = related and partly useful, 0 = off-topic. Unjudged results count as 0
// and are listed, so new rankings get their new clips judged.
//
//   node scripts/search-eval/run.mjs            summary table
//   node scripts/search-eval/run.mjs --verbose  every question's top five
//   node scripts/search-eval/run.mjs --json     machine-readable totals
//   node scripts/search-eval/run.mjs --keyword  keyword search only, for comparison
//   node scripts/search-eval/run.mjs --as-served  see below
//
// server/data/questions.json holds written questions that clips answer, and
// some use nearly the same words as the test questions. Those are ignored here,
// so the score shows how new wordings do. --as-served keeps them, as the live
// server does, and scores higher.
//
// Exits non-zero when the totals fall below the floors in judgments.json.

import { readFileSync } from "node:fs";

const here = (name) => new URL(name, import.meta.url);
const questions = JSON.parse(readFileSync(here("questions.json"), "utf8"));
const { floors, judgments } = JSON.parse(readFileSync(here("judgments.json"), "utf8"));
const { findAdvice, TUNING } = await import(process.env.SEARCH_LIBRARY ?? "../../server/library.mjs");
const keywordOnly = process.argv.includes("--keyword");
if (!process.argv.includes("--as-served")) TUNING.askedCopy = 0.93;
const verbose = process.argv.includes("--verbose");
const asJson = process.argv.includes("--json");

const dcg = (gains) => gains.reduce((sum, g, i) => sum + (2 ** g - 1) / Math.log2(i + 2), 0);

const rows = [];
for (const { id, q, expectNone } of questions) {
  const answer = await findAdvice({ question: q }, "", { meaning: !keywordOnly });
  const judged = judgments[id] ?? {};
  const items = answer.items ?? [];
  if (expectNone) {
    rows.push({ id, expectNone, match: answer.match, ok: answer.match === "none" || answer.match === "weak" });
    if (verbose) console.log(`\n${id}: ${q}\n  match ${answer.match}${items[0] ? ", top " + items[0].relevance : ""}`);
    continue;
  }
  const gains = items.slice(0, 5).map((it) => judged[it.id] ?? 0);
  const unjudged = items.slice(0, 5).filter((it) => !(it.id in judged)).map((it) => it.id);
  const ideal = dcg(Object.values(judged).sort((a, b) => b - a).slice(0, 5));
  rows.push({
    id,
    ndcg: ideal ? dcg(gains) / ideal : 0,
    precision: gains.filter((g) => g >= 1).length / 5,
    strongFirst: gains[0] === 2 ? 1 : 0,
    shown: gains.length,
    offTopic: gains.filter((g) => g === 0).length,
    match: answer.match,
    unjudged,
  });
  if (verbose) {
    console.log(`\n${id}: ${q}  (match ${answer.match})`);
    items.slice(0, 5).forEach((it, i) =>
      console.log(`  ${gains[i] ?? "?"} ${it.id in judged ? " " : "*"} ${it.people.join(", ")} | ${it.lesson} | ${it.relevance ?? ""}`),
    );
  }
}

const graded = rows.filter((r) => !r.expectNone);
const mean = (key) => graded.reduce((s, r) => s + r[key], 0) / graded.length;
const totals = {
  questions: graded.length,
  ndcg5: +mean("ndcg").toFixed(3),
  precision5: +mean("precision").toFixed(3),
  strongFirst: +mean("strongFirst").toFixed(3),
  // Share of the clips actually returned that are on topic; short answers are fine.
  onTopicShare: +(1 - mean("offTopic") / mean("shown")).toFixed(3),
  offTopicPerQuestion: +mean("offTopic").toFixed(2),
  noAnswerFlagged: rows.filter((r) => r.expectNone && r.ok).length + "/" + rows.filter((r) => r.expectNone).length,
  answerableFlaggedWeak: graded.filter((r) => r.match === "weak" || r.match === "none").map((r) => r.id),
  unjudged: graded.reduce((n, r) => n + r.unjudged.length, 0),
};

if (asJson) console.log(JSON.stringify(totals));
else {
  console.log("\nquestion             nDCG@5  P@5  strong#1  off-topic  match");
  for (const r of graded)
    console.log(
      r.id.padEnd(20),
      r.ndcg.toFixed(2).padStart(6),
      r.precision.toFixed(1).padStart(4),
      String(r.strongFirst).padStart(8),
      String(r.offTopic).padStart(10),
      " " + r.match,
      r.unjudged.length ? ` (${r.unjudged.length} unjudged)` : "",
    );
  console.log("\n" + JSON.stringify(totals, null, 1));
}

const failures = [];
if (totals.ndcg5 < floors.ndcg5) failures.push(`nDCG@5 ${totals.ndcg5} < ${floors.ndcg5}`);
if (totals.onTopicShare < floors.onTopicShare) failures.push(`on-topic share ${totals.onTopicShare} < ${floors.onTopicShare}`);
if (rows.some((r) => r.expectNone && !r.ok)) failures.push("an unanswerable question was not flagged weak");
if (failures.length) {
  console.error("\nSearch quality fell below the floor: " + failures.join("; "));
  process.exit(1);
}
