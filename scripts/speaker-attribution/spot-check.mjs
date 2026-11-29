// Draws a fixed, stratified sample of relabelled clips for human spot checks.
//   node scripts/speaker-attribution/spot-check.mjs > scripts/speaker-attribution/spot-check.md
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(readFileSync(join(here, "../../public/data/catalog.json"), "utf8"));
const { decisions } = JSON.parse(readFileSync(join(here, "decisions.json"), "utf8"));
const byId = new Map(catalog.map((c) => [c.id, c]));
const order = (d) => createHash("sha256").update("spot-check:" + d.id).digest("hex");
const method = (d) => (Object.values(d.units).some((u) => u.method === "voice print") ? "voice print" : "single voice");
const done = decisions.filter((d) => Object.keys(d.relabel).length).sort((a, b) => order(a).localeCompare(order(b)));
const strata = [
  ["voice print, single voice", (d) => method(d) === "voice print" && d.kind === "one credited person, single voice", 6],
  ["voice print, interview or other voices", (d) => method(d) === "voice print" && d.kind === "one credited person plus other voices", 6],
  ["voice print, several credited people", (d) => method(d) === "voice print" && d.kind === "several credited people", 4],
  ["single voice, no voice print", (d) => method(d) === "single voice", 4],
];
const clock = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const out = ["# Speaker attribution spot checks", "", "A fixed sample of 20 relabelled clips (sorted by a hash of the clip id). Open each link, jump to the quoted second and confirm the named person is the one speaking.", ""];
let n = 0;
for (const [name, test, k] of strata) {
  out.push("## " + name, "");
  for (const d of done.filter(test).slice(0, k)) {
    const clip = byId.get(d.id);
    const i = Number(Object.keys(d.relabel).find((j) => clip.segments[j].text.split(": ").slice(1).join(": ").length > 60) ?? Object.keys(d.relabel)[0]);
    const seg = clip.segments[i];
    const units = Object.entries(d.units).filter(([, u]) => u.method).map(([key, u]) =>
      `${key} → ${u.candidate}${u.similarity != null && u.method === "voice print" ? ` (similarity ${u.similarity}, margin ${u.marginOverNext})` : ""}`);
    out.push(
      `${++n}. **${d.named.join(", ")}**: [${d.id}](https://founderprism.app/?clip=${d.id}&t=${Math.floor(seg.t)}) · ${clip.title}`,
      `   - Credited: ${d.people.join(", ")} · ${d.segmentsRelabelled} of ${d.segments} lines named · ${units.join("; ")}`,
      `   - At ${clock(seg.t)}: “${seg.text.slice(0, 220)}${seg.text.length > 220 ? "…" : ""}”`,
    );
  }
  out.push("");
}
console.log(out.join("\n"));
