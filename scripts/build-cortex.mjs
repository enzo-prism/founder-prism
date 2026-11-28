// Packs the fsaverage5 cortex into public/art/cortex.bin for the live hero.
//
// Usage: node scripts/build-cortex.mjs /path/to/fsaverage5
// The directory must hold Nilearn's pial_left, pial_right, sulc_left and
// sulc_right GIFTI files (*.gii.gz). See README → Hero artwork.
//
// Layout (little endian):
//   "CTX1" | uint32 count | float32 scale | float32 sulcal depth limit
//   int16[count*3] positions (millimetres / scale * 32767, RAS axes)
//   int8[count*3]  unit vertex normals * 127
//   int8[count]    sulcal depth, normalised to -127..127
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { gunzipSync, inflateSync } from "node:zlib";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const meshDir = process.argv[2];
if (!meshDir) {
  console.error("Usage: node scripts/build-cortex.mjs /path/to/fsaverage5");
  process.exit(1);
}

function giftiArrays(path) {
  const xml = gunzipSync(readFileSync(path)).toString("utf8");
  const arrays = [];
  const pattern = /<DataArray([^>]*)>([\s\S]*?)<\/DataArray>/g;
  for (const [, attributes, body] of xml.matchAll(pattern)) {
    const attr = (name) => attributes.match(new RegExp(`${name}="([^"]*)"`))?.[1];
    const encoded = body.match(/<Data>([\s\S]*?)<\/Data>/)[1].trim();
    let bytes = Buffer.from(encoded, "base64");
    if (attr("Encoding") === "GZipBase64Binary") bytes = inflateSync(bytes);
    const copy = new Uint8Array(bytes).buffer;
    const type = attr("DataType");
    const data =
      type === "NIFTI_TYPE_INT32" ? new Int32Array(copy) : new Float32Array(copy);
    arrays.push(data);
  }
  return arrays;
}

const positions = [];
const faces = [];
const folds = [];
let offset = 0;
for (const side of ["left", "right"]) {
  const [points, triangles] = giftiArrays(join(meshDir, `pial_${side}.gii.gz`));
  const [sulc] = giftiArrays(join(meshDir, `sulc_${side}.gii.gz`));
  for (const value of points) positions.push(value);
  for (const index of triangles) faces.push(index + offset);
  for (const value of sulc) folds.push(value);
  offset += points.length / 3;
}
const count = offset;

// Centre on the bounding box so the cortex rotates about its own middle.
const min = [Infinity, Infinity, Infinity];
const max = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < count; i++)
  for (let axis = 0; axis < 3; axis++) {
    min[axis] = Math.min(min[axis], positions[i * 3 + axis]);
    max[axis] = Math.max(max[axis], positions[i * 3 + axis]);
  }
const centre = min.map((value, axis) => (value + max[axis]) / 2);
let scale = 0;
for (let i = 0; i < count; i++)
  for (let axis = 0; axis < 3; axis++) {
    positions[i * 3 + axis] -= centre[axis];
    scale = Math.max(scale, Math.abs(positions[i * 3 + axis]));
  }

// Area-weighted vertex normals.
const normals = new Float64Array(count * 3);
for (let f = 0; f < faces.length; f += 3) {
  const [a, b, c] = [faces[f], faces[f + 1], faces[f + 2]];
  const ab = [0, 1, 2].map((k) => positions[b * 3 + k] - positions[a * 3 + k]);
  const ac = [0, 1, 2].map((k) => positions[c * 3 + k] - positions[a * 3 + k]);
  const n = [
    ab[1] * ac[2] - ab[2] * ac[1],
    ab[2] * ac[0] - ab[0] * ac[2],
    ab[0] * ac[1] - ab[1] * ac[0],
  ];
  for (const v of [a, b, c]) for (let k = 0; k < 3; k++) normals[v * 3 + k] += n[k];
}

// Densify: long, steep triangles (deep sulci) leave gaps between vertex
// splats, so they get extra samples at interior barycentric points.
const edge = (a, b) =>
  Math.hypot(
    positions[a * 3] - positions[b * 3],
    positions[a * 3 + 1] - positions[b * 3 + 1],
    positions[a * 3 + 2] - positions[b * 3 + 2],
  );
const longest = [];
for (let f = 0; f < faces.length; f += 3) {
  const [a, b, c] = [faces[f], faces[f + 1], faces[f + 2]];
  longest.push(Math.max(edge(a, b), edge(b, c), edge(c, a)));
}
const median = [...longest].sort((x, y) => x - y)[Math.floor(longest.length / 2)];
const samples = [];
for (let i = 0; i < count; i++) samples.push([[i, 1]]);
for (let f = 0; f < faces.length; f += 3) {
  const [a, b, c] = [faces[f], faces[f + 1], faces[f + 2]];
  const length = longest[f / 3];
  if (length > median * 1.35) samples.push([[a, 1 / 3], [b, 1 / 3], [c, 1 / 3]]);
  if (length > median * 2.1)
    for (const [wa, wb, wc] of [[0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6]])
      samples.push([[a, wa], [b, wb], [c, wc]]);
}
const total = samples.length;
const foldLimit = Math.max(...folds.map(Math.abs));
const header = 16;
const buffer = new ArrayBuffer(header + total * 10);
const view = new DataView(buffer);
view.setUint8(0, 67);
view.setUint8(1, 84);
view.setUint8(2, 88);
view.setUint8(3, 49);
view.setUint32(4, total, true);
view.setFloat32(8, scale, true);
view.setFloat32(12, foldLimit, true);
const packedPositions = new Int16Array(buffer, header, total * 3);
const packedNormals = new Int8Array(buffer, header + total * 6, total * 3);
const packedFolds = new Int8Array(buffer, header + total * 9, total);
samples.forEach((weights, i) => {
  const p = [0, 0, 0];
  const n = [0, 0, 0];
  let fold = 0;
  for (const [v, w] of weights) {
    const length = Math.hypot(normals[v * 3], normals[v * 3 + 1], normals[v * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) {
      p[k] += positions[v * 3 + k] * w;
      n[k] += (normals[v * 3 + k] / length) * w;
    }
    fold += folds[v] * w;
  }
  const length = Math.hypot(...n) || 1;
  for (let k = 0; k < 3; k++) {
    packedPositions[i * 3 + k] = Math.round((p[k] / scale) * 32767);
    packedNormals[i * 3 + k] = Math.round((n[k] / length) * 127);
  }
  packedFolds[i] = Math.round((fold / foldLimit) * 127);
});

const output = join(dirname(fileURLToPath(import.meta.url)), "../public/art/cortex.bin");
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, Buffer.from(buffer));
console.log(`Wrote ${total} samples from ${count} vertices (${buffer.byteLength} bytes) to ${output}`);
