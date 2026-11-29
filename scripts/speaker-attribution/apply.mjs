// Step 4: write the speaker decisions into public/data/catalog.json and the review queue.
//
//   node scripts/speaker-attribution/apply.mjs <decisions.json>
//
// Only segments whose text still starts with a generic label are changed, so running it twice
// is harmless. Each changed clip gets a credit sentence stating the evidence and a review
// suffix naming the method. Clips with nothing named go to review-queue.md beside this script.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");
const catalogPath = join(root, "public/data/catalog.json");
const decisionsPath = process.argv[2] ?? join(here, "decisions.json");
const generic = /^(Speaker [A-Z] \(unidentified\)|Unassigned speaker): /;

const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
const { decisions, thresholds, model } = JSON.parse(readFileSync(decisionsPath, "utf8"));
const byId = new Map(catalog.map((c) => [c.id, c]));
const list = (names) =>
  names.length < 3 ? names.join(" and ") : names.slice(0, -1).join(", ") + " and " + names.at(-1);

const creditFor = (d, clip) => {
  const methods = new Set(Object.values(d.units).filter((u) => u.method).map((u) => u.method));
  const rest = clip.segments.some((s) => generic.test(s.text))
    ? " Lines still marked unidentified were not matched."
    : "";
  if (methods.has("voice print")) {
    const parts = d.named.map((p) => {
      const sims = Object.entries(d.assign)
        .filter(([, who]) => who === p)
        .map(([k]) => d.units[k].similarity);
      return `${d.named.length > 1 ? p + " " : ""}${Math.min(...sims).toFixed(2)} against ${d.prints[p].clips} named clips`;
    });
    const who = d.named.length === 1 ? `the ${d.named[0]} lines match` : `the ${list(d.named)} lines each match`;
    return `Voice print match: ${who} speech already named in other clips (similarity ${parts.join("; ")}; accept bar ${thresholds.accept.toFixed(2)}).${rest}`;
  }
  return `Single voice: one voice speaks throughout and ${d.named[0]} is the only credited participant. No voice print was available to confirm it.${rest}`;
};

let clipsChanged = 0;
let linesChanged = 0;
for (const d of decisions) {
  const clip = byId.get(d.id);
  if (!clip || !Object.keys(d.relabel).length) continue;
  let changed = 0;
  for (const [i, person] of Object.entries(d.relabel)) {
    const seg = clip.segments[Number(i)];
    if (!seg || !generic.test(seg.text)) continue;
    if (!clip.people.includes(person)) throw new Error(`${d.id}: ${person} is not credited`);
    seg.text = seg.text.replace(generic, person + ": ");
    changed++;
  }
  if (!changed) continue;
  const methods = new Set(Object.values(d.units).filter((u) => u.method).map((u) => u.method));
  clip.credit = creditFor(d, clip);
  const tag = methods.has("voice print")
    ? "speakers mapped by voice print 2026-11-28"
    : "speaker mapped as single credited voice 2026-11-28";
  if (!clip.review.includes(tag)) clip.review += " · " + tag;
  clipsChanged++;
  linesChanged += changed;
}
writeFileSync(catalogPath, JSON.stringify(catalog) + "\n");

// Review queue: every target clip in which nothing was named.
const queued = decisions.filter((d) => !Object.keys(d.relabel).length);
const watch = (id) => `https://founderprism.app/?clip=${id}`;
const rows = queued.map((d) => {
  const best = Object.values(d.units)
    .filter((u) => u.candidate)
    .sort((a, b) => (b.similarity ?? 0) - (a.similarity ?? 0))[0];
  const score = best?.similarity != null ? `${best.candidate} ${best.similarity}` : "—";
  return `| [${d.id}](${watch(d.id)}) | ${d.title.replace(/\|/g, "/").slice(0, 70)} | ${d.people.join(", ") || "—"} | ${d.kind} | ${d.queue.join("; ") || "—"} | ${score} |`;
});
const byReason = {};
for (const d of queued) for (const r of d.queue.length ? d.queue : ["—"]) {
  const key = r
    .replace(/ for [^,]+, and the clip/, " for the credited person, and the clip")
    .replace(/\s*\(.*\)$/, "")
    .replace(/-?\d\.\d+/g, "x")
    .replace(/“[^”]*”/, "the credited name")
    .replace(/non-credited .*/, "non-credited person");
  byReason[key] = (byReason[key] ?? 0) + 1;
}
writeFileSync(
  join(here, "review-queue.md"),
  [
    "# Speaker attribution review queue",
    "",
    `Generated 2026-11-28 by scripts/speaker-attribution (model ${model}). These ${queued.length} clips still have only generic speaker labels because the evidence was not strong enough to name anyone. Thresholds: accept ${thresholds.accept}, margin ${thresholds.margin}, same-voice ${thresholds.sameVoice}.`,
    "",
    "Reasons:",
    "",
    ...Object.entries(byReason).sort((a, b) => b[1] - a[1]).map(([r, n]) => `- ${n} · ${r}`),
    "",
    "| Clip | Title | Credited | Class | Why it stayed generic | Best credited match |",
    "| --- | --- | --- | --- | --- | --- |",
    ...rows,
    "",
  ].join("\n"),
);
console.log(`clips relabelled ${clipsChanged}, lines relabelled ${linesChanged}, queued ${queued.length}`);
