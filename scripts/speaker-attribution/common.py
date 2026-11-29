"""Shared loading for the speaker-attribution steps (numpy only)."""
import json, re
from collections import defaultdict
from pathlib import Path

import numpy as np

GENERIC = re.compile(r"^(Speaker [A-Z] \(unidentified\)|Unassigned speaker): ")
PREFIX = re.compile(r"^([^:]{1,60}): ")
UNASSIGNED = "Unassigned speaker"

# A voice print is built only from named segments at least this long.
REF_MIN_SECONDS = 1.5


def label(seg):
    m = PREFIX.match(seg["text"])
    return m[1] if m else None


def is_generic(seg):
    return bool(GENERIC.match(seg["text"]))


def unit(v):
    return v / (np.linalg.norm(v) + 1e-9)


def centroid(vecs, weights):
    return unit(np.average(np.asarray(vecs), axis=0, weights=np.asarray(weights)))


def load(catalog_path, emb_dir):
    clips = json.loads(Path(catalog_path).read_text())
    meta = json.loads((Path(emb_dir) / "embeddings.json").read_text())
    E = np.load(Path(emb_dir) / "embeddings.npz")["e"]
    by_clip = defaultdict(dict)  # clip id -> segment index -> (vector, seconds)
    for row, v in zip(meta["rows"], E):
        by_clip[row["clip"]][row["i"]] = (v, row["end"] - row["start"])
    return clips, by_clip, meta


def references(clips, by_clip):
    """person -> list of (clip id, vector, seconds) from already-named segments."""
    ref = defaultdict(list)
    for c in clips:
        emb = by_clip.get(c["id"], {})
        for i, s in enumerate(c.get("segments") or []):
            name = label(s)
            if not name or is_generic(s) or i not in emb:
                continue
            v, d = emb[i]
            if d >= REF_MIN_SECONDS:
                ref[name].append((c["id"], v, d))
    return ref


def print_for(ref_rows, exclude=()):
    rows = [r for r in ref_rows if r[0] not in exclude]
    if not rows:
        return None, 0.0, 0
    secs = sum(r[2] for r in rows)
    return centroid([r[1] for r in rows], [r[2] for r in rows]), secs, len({r[0] for r in rows})


def near_duplicates(by_clip, clip_id, candidates, cutoff=0.93):
    """Clips sharing a near-identical recording with clip_id (any segment pair above cutoff)."""
    mine = [v for v, _ in by_clip.get(clip_id, {}).values()]
    if not mine:
        return set()
    A = np.asarray(mine)
    out = set()
    for other in candidates:
        if other == clip_id:
            continue
        theirs = [v for v, _ in by_clip.get(other, {}).values()]
        if theirs and float((A @ np.asarray(theirs).T).max()) >= cutoff:
            out.add(other)
    return out
