// Sentence embeddings with a small local ONNX model. The same code embeds the
// archive ahead of time (scripts/embed.mjs) and each question at request time,
// so the vectors always come from one model, tokenizer and pooling. Nothing
// leaves the server: questions are never sent to a third-party API.

import { readFileSync } from "node:fs";

export async function loadEmbedder(dir, { pooling = "cls", maxLength = 512, threads = 1 } = {}) {
  const [{ Tokenizer }, ort] = await Promise.all([
    import("@huggingface/tokenizers"),
    import("onnxruntime-node"),
  ]);
  const json = (name) => JSON.parse(readFileSync(new URL(name, dir), "utf8"));
  const tokenizer = new Tokenizer(json("tokenizer.json"), json("tokenizer_config.json"));
  const session = await ort.InferenceSession.create(
    readFileSync(new URL("model_quantized.onnx", dir)),
    { intraOpNumThreads: threads, interOpNumThreads: 1, graphOptimizationLevel: "all" },
  );
  const wantsTypes = session.inputNames.includes("token_type_ids");

  // Embeds a batch of texts; returns one L2-normalized Float32Array each.
  async function embed(texts) {
    const encoded = texts.map((text) => {
      const ids = tokenizer.encode(text).ids;
      return ids.length > maxLength ? [...ids.slice(0, maxLength - 1), ids.at(-1)] : ids;
    });
    const width = Math.max(...encoded.map((ids) => ids.length));
    const n = texts.length;
    const ids = new BigInt64Array(n * width);
    const mask = new BigInt64Array(n * width);
    encoded.forEach((list, row) =>
      list.forEach((id, col) => {
        ids[row * width + col] = BigInt(id);
        mask[row * width + col] = 1n;
      }),
    );
    const feeds = {
      input_ids: new ort.Tensor("int64", ids, [n, width]),
      attention_mask: new ort.Tensor("int64", mask, [n, width]),
    };
    if (wantsTypes) feeds.token_type_ids = new ort.Tensor("int64", new BigInt64Array(n * width), [n, width]);
    const output = await session.run(feeds);
    const hidden = output.last_hidden_state ?? output[session.outputNames[0]];
    const [, , size] = hidden.dims;
    const data = hidden.data;
    return encoded.map((list, row) => {
      const vector = new Float32Array(size);
      if (pooling === "cls") vector.set(data.subarray(row * width * size, row * width * size + size));
      else {
        for (let col = 0; col < list.length; col++) {
          const at = (row * width + col) * size;
          for (let k = 0; k < size; k++) vector[k] += data[at + k];
        }
        for (let k = 0; k < size; k++) vector[k] /= list.length;
      }
      let norm = 0;
      for (let k = 0; k < size; k++) norm += vector[k] * vector[k];
      norm = Math.sqrt(norm) || 1;
      for (let k = 0; k < size; k++) vector[k] /= norm;
      return vector;
    });
  }
  return { embed, dimensions: session.outputMetadata?.[0]?.shape?.at(-1) };
}
