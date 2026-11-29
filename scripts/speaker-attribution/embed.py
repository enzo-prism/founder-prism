"""Step 1 of speaker attribution: one voice embedding per transcript segment.

Reads public/data/catalog.json, picks every clip that either has only generic
speaker labels (the clips to map) or has lines already attributed to a named
person (the voice-print references), decodes its local media with FFmpeg and
embeds each segment with SpeechBrain's ECAPA-TDNN speaker model
(speechbrain/spkrec-ecapa-voxceleb, 192-dim, VoxCeleb-trained).

A segment runs from its own `t` to the next segment's `t` (or the clip end).
Segments shorter than MIN_SECONDS after trimming are skipped: ECAPA is not
reliable on very short speech.

Output: <out>/embeddings.npz (float32 matrix, L2-normalised) and
<out>/embeddings.json (one row per embedded segment: clip, index, start, end).

Usage (needs torch + speechbrain, kept outside the repo):
  python scripts/speaker-attribution/embed.py \
    --catalog public/data/catalog.json \
    --media ../../work/media \
    --model-dir ../../work/speaker-attribution/ecapa \
    --out ../../work/speaker-attribution
"""
import argparse, json, re, subprocess, sys
from pathlib import Path

import numpy as np
import torch
from speechbrain.inference.speaker import EncoderClassifier

GENERIC = re.compile(r"^(Speaker [A-Z] \(unidentified\)|Unassigned speaker): ")
PREFIX = re.compile(r"^([^:]{1,60}): ")
RATE = 16000
MIN_SECONDS = 1.0
MAX_SECONDS = 20.0
TRIM = 0.05


def label(seg):
    m = PREFIX.match(seg["text"])
    return m[1] if m else None


def decode(path):
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-vn", "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"],
        capture_output=True, check=False,
    ).stdout
    return np.frombuffer(raw, dtype=np.float32)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--catalog", required=True)
    ap.add_argument("--media", required=True)
    ap.add_argument("--model-dir", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()

    clips = json.loads(Path(a.catalog).read_text())
    wanted = []
    for c in clips:
        segs = c.get("segments") or []
        if not segs:
            continue
        labels = [label(s) for s in segs]
        all_generic = all(GENERIC.match(s["text"]) for s in segs)
        named = any(l and not GENERIC.match(s["text"]) for l, s in zip(labels, segs))
        if all_generic or named:
            wanted.append(c)

    model = EncoderClassifier.from_hparams(source="speechbrain/spkrec-ecapa-voxceleb", savedir=a.model_dir)
    model.eval()
    rows, vecs, missing = [], [], []
    for n, c in enumerate(wanted):
        media = Path(a.media) / (c["id"] + ".mp4")
        if not media.exists():
            missing.append(c["id"])
            continue
        wav = decode(media)
        total = len(wav) / RATE
        segs = c["segments"]
        batch, meta = [], []
        for i, s in enumerate(segs):
            start = float(s["t"]) + TRIM
            end = (float(segs[i + 1]["t"]) if i + 1 < len(segs) else total) - TRIM
            end = min(end, total, start + MAX_SECONDS)
            if end - start < MIN_SECONDS:
                continue
            chunk = wav[int(start * RATE):int(end * RATE)]
            if len(chunk) < MIN_SECONDS * RATE:
                continue
            batch.append(torch.from_numpy(chunk.copy()))
            meta.append({"clip": c["id"], "i": i, "start": round(start, 2), "end": round(end, 2)})
        if not batch:
            continue
        with torch.no_grad():
            for b, m in zip(batch, meta):
                e = model.encode_batch(b.unsqueeze(0)).squeeze().cpu().numpy()
                vecs.append(e / (np.linalg.norm(e) + 1e-9))
                rows.append(m)
        if n % 50 == 0:
            print(f"{n}/{len(wanted)} clips, {len(rows)} segments", file=sys.stderr, flush=True)

    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(out / "embeddings.npz", e=np.asarray(vecs, dtype=np.float32))
    (out / "embeddings.json").write_text(json.dumps({"model": "speechbrain/spkrec-ecapa-voxceleb", "minSeconds": MIN_SECONDS, "rows": rows, "missingMedia": missing}))
    print(f"embedded {len(rows)} segments from {len(wanted)} clips; missing media: {len(missing)}")


if __name__ == "__main__":
    main()
