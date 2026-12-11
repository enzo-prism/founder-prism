import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { z } from "zod/v4";

const receipt = z
  .object({
    id: z.uuid(),
    participant: z.enum(["P01", "P02", "P03", "P04", "P05"]),
    preference: z.enum(["usual", "grounded", "tie"]),
    impact: z.enum(["Changed", "Sharpened", "Confirmed", "No effect"]),
    origin: z.enum(["invited", "independent"]),
    startedAt: z.iso.datetime(),
    completedAt: z.iso.datetime(),
  })
  .refine(
    (r) => Date.parse(r.completedAt) >= Date.parse(r.startedAt),
    "Rating predates comparison",
  );
const batch = z.object({ version: z.literal(1), records: z.array(receipt) });
const fortnight = 14 * 86400000;

export function scorePilot(exports, now = Date.now()) {
  const combined = new Map();
  for (const file of exports) {
    for (const r of batch.parse(file).records) {
      if (Date.parse(r.completedAt) > now)
        throw Error("A rating is dated in the future.");
      if (
        combined.has(r.id) &&
        JSON.stringify(combined.get(r.id)) !== JSON.stringify(r)
      )
        throw Error("Two different ratings use the same trial ID: " + r.id);
      combined.set(r.id, r);
    }
  }
  const records = [...combined.values()].sort((a, b) =>
    a.startedAt.localeCompare(b.startedAt),
  );
  let comparisons = 0,
    preferred = 0,
    returns = 0,
    observed = 0;
  const effects = { Changed: 0, Sharpened: 0, Confirmed: 0, "No effect": 0 };
  for (const code of ["P01", "P02", "P03", "P04", "P05"]) {
    const person = records.filter((r) => r.participant === code);
    const first = person.find((r) => r.origin === "invited");
    if (!first) continue;
    const deadline = Date.parse(first.startedAt) + fortnight;
    const invited = person
      .filter(
        (r) => r.origin === "invited" && Date.parse(r.completedAt) <= deadline,
      )
      .slice(0, 2);
    for (const r of invited) {
      comparisons++;
      preferred += Number(r.preference === "grounded");
      effects[r.impact]++;
    }
    const returned = person.some(
      (r) =>
        r.origin === "independent" &&
        Date.parse(r.startedAt) > Date.parse(first.completedAt) &&
        Date.parse(r.startedAt) <= deadline,
    );
    if (returned) returns++;
    if (returned || now >= deadline) observed++;
  }
  return {
    comparisons,
    plannedComparisons: 10,
    evidencePreferred: preferred,
    preferenceThreshold: 7,
    unpromptedReturns: returns,
    plannedFounders: 5,
    returnThreshold: 3,
    returnWindowsObserved: observed,
    effects,
    preferenceResult:
      comparisons < 10 ? "incomplete" : preferred >= 7 ? "met" : "missed",
    returnResult: returns >= 3 ? "met" : observed < 5 ? "incomplete" : "missed",
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const paths = process.argv.slice(2);
  if (!paths.length)
    throw Error("Pass one or more exported founder-prism-pilot.json files.");
  console.log(
    JSON.stringify(
      scorePilot(paths.map((p) => JSON.parse(readFileSync(p, "utf8")))),
      null,
      2,
    ),
  );
}
