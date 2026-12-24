// Meaning-based search. Every passage window, lesson headline and clip was
// embedded ahead of time (scripts/embed.mjs); a question is embedded here and
// compared with all of them. Keyword search still runs beside it, so a model
// that fails to load only costs the semantic half, never the answer.

import { existsSync, readFileSync } from "node:fs";
import { loadEmbedder } from "./embed.mjs";

export const MODEL = {
  name: "bge-small-en-v1.5",
  dir: new URL("./models/bge-small-en-v1.5/", import.meta.url),
  pooling: "cls",
  queryPrefix: "Represent this sentence for searching relevant passages: ",
  documentPrefix: "",
};
export const VECTORS = new URL("./data/embeddings/", import.meta.url);

// Vectors are stored as int8 (value × 127) to keep the function small.
function readVectors(name) {
  const bytes = readFileSync(new URL(name + ".i8", VECTORS));
  return new Int8Array(bytes.buffer, bytes.byteOffset, bytes.length);
}

let ready;
// Loads once per instance. Resolves to null when the model or vectors are
// missing or stale, which leaves search keyword-only.
export function semanticIndex(expected) {
  ready ??= (async () => {
    const manifestUrl = new URL("manifest.json", VECTORS);
    if (!existsSync(manifestUrl)) return null;
    const manifest = JSON.parse(readFileSync(manifestUrl, "utf8"));
    if (manifest.model !== MODEL.name || manifest.fingerprint !== expected.fingerprint) {
      console.warn("Semantic search is off: embeddings do not match the catalog. Run node scripts/embed.mjs.");
      return null;
    }
    const embedder = await loadEmbedder(MODEL.dir, { pooling: MODEL.pooling });
    const dims = manifest.dimensions;
    const windows = readVectors("windows");
    const lessons = readVectors("lessons");
    const clipsDoc = readVectors("clips");
    // Stale question vectors only cost their own boost.
    const questions = manifest.questionsFingerprint === expected.questionsFingerprint ? readVectors("questions") : null;
    if (!questions) console.warn("Question matching is off: its embeddings are stale. Run node scripts/embed.mjs.");
    const scores = (matrix, query) => {
      const count = matrix.length / dims;
      const out = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        let sum = 0;
        const at = i * dims;
        for (let k = 0; k < dims; k++) sum += matrix[at + k] * query[k];
        out[i] = sum / 127;
      }
      return out;
    };
    return {
      async score(question) {
        // The prefix is for finding passages; two questions compare best without it.
        const [query, plain] = await embedder.embed(
          questions ? [MODEL.queryPrefix + question, question] : [MODEL.queryPrefix + question],
        );
        return {
          windows: scores(windows, query),
          lessons: scores(lessons, query),
          clips: scores(clipsDoc, query),
          questions: questions && scores(questions, plain),
        };
      },
    };
  })().catch((error) => {
    console.warn("Semantic search is off:", error?.message ?? error);
    return null;
  });
  return ready;
}

