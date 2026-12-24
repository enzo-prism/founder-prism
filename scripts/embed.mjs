// Embeds every passage window, lesson headline, clip and written question for meaning-based
// search, writing int8 vectors to server/data/embeddings/. Runs before each
// build and skips the work when the stored vectors already match the catalog
// and model. Run it by hand after changing the catalog to commit fresh vectors:
//
//   node scripts/embed.mjs           update when stale
//   node scripts/embed.mjs --check   exit 1 when stale, without embedding

import { cpus } from "node:os";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { loadEmbedder } from "../server/embed.mjs";
import { MODEL, VECTORS } from "../server/semantic.mjs";
import { embeddingTexts } from "../server/library.mjs";

const texts = embeddingTexts();
const manifestUrl = new URL("manifest.json", VECTORS);
const current = existsSync(manifestUrl) ? JSON.parse(readFileSync(manifestUrl, "utf8")) : null;
// The questions have their own fingerprint, so editing them takes seconds, not minutes.
const archiveCurrent = current?.model === MODEL.name && current.fingerprint === texts.fingerprint;
const questionsCurrent = current?.model === MODEL.name && current.questionsFingerprint === texts.questionsFingerprint;
if (archiveCurrent && questionsCurrent) {
  console.log("Embeddings are current (" + MODEL.name + ").");
  process.exit(0);
}
if (process.argv.includes("--check")) {
  console.error("Embeddings are stale. Run node scripts/embed.mjs and commit server/data/embeddings.");
  process.exit(1);
}

const started = Date.now();
const embedder = await loadEmbedder(MODEL.dir, {
  pooling: MODEL.pooling,
  threads: Math.max(1, Math.min(16, cpus().length)),
});
mkdirSync(VECTORS, { recursive: true });
let dimensions = current?.dimensions ?? 0;
for (const name of [...(archiveCurrent ? [] : ["windows", "lessons", "clips"]), ...(questionsCurrent ? [] : ["questions"])]) {
  const list = texts[name];
  // Shorter texts batch together, so sorting by length cuts padding.
  const order = list.map((_, i) => i).sort((a, b) => list[a].length - list[b].length);
  let out;
  for (let i = 0; i < order.length; i += 32) {
    const batch = order.slice(i, i + 32);
    const vectors = await embedder.embed(batch.map((j) => MODEL.documentPrefix + list[j]));
    dimensions = vectors[0].length;
    out ??= new Int8Array(list.length * dimensions);
    vectors.forEach((v, k) => {
      const at = batch[k] * dimensions;
      for (let d = 0; d < dimensions; d++) out[at + d] = Math.max(-127, Math.min(127, Math.round(v[d] * 127)));
    });
  }
  writeFileSync(new URL(name + ".i8", VECTORS), out);
  console.log(`Embedded ${list.length} ${name}.`);
}
writeFileSync(
  manifestUrl,
  JSON.stringify(
    {
      model: MODEL.name,
      dimensions,
      fingerprint: texts.fingerprint,
      questionsFingerprint: texts.questionsFingerprint,
      counts: { windows: texts.windows.length, lessons: texts.lessons.length, clips: texts.clips.length, questions: texts.questions.length },
    },
    null,
    2,
  ) + "\n",
);
console.log(`Embeddings written in ${Math.round((Date.now() - started) / 1000)} s.`);
