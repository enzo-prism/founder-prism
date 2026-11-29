"""Step 2: measure how well voice prints separate speakers, on clips whose lines are already named.

Leave-one-clip-out: for each clip X with a named person P (at least CLUSTER_MIN seconds of
embedded speech), build every person's voice print from the *other* clips (also dropping clips
that reuse the same recording as X), then score P's speech in X against P's print (genuine)
and against every other person's print (impostor).

Also measures, inside clips with two or more named people, how similar two halves of one
person's speech are (same voice) versus two different people (different voices). That sets
the bar for the single-voice fallback.

Writes <out>/calibration.json with score distributions, the chosen thresholds and their
measured error rates.
"""
import argparse, json
from collections import defaultdict
from pathlib import Path

import numpy as np

from common import load, references, print_for, near_duplicates, centroid, label, is_generic

CLUSTER_MIN = 3.0        # seconds of embedded speech needed to score a speaker in a clip
PRINT_MIN_SECONDS = 20.0  # a usable print needs this much named speech...
PRINT_MIN_CLIPS = 2       # ...from at least this many clips


def q(a, ps=(0, 1, 5, 10, 25, 50, 75, 90, 95, 99, 100)):
    a = np.asarray(a)
    return {str(p): round(float(np.percentile(a, p)), 3) for p in ps} if len(a) else {}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--catalog", required=True)
    ap.add_argument("--emb", required=True)
    a = ap.parse_args()
    clips, by_clip, _ = load(a.catalog, a.emb)
    ref = references(clips, by_clip)
    ref_clips = sorted({r[0] for rows in ref.values() for r in rows})
    people_by_clip = defaultdict(set)
    for p, rows in ref.items():
        for r in rows:
            people_by_clip[r[0]].add(p)

    genuine, impostor, margins, rank1, wrong_top = [], [], [], [], []
    same_voice, diff_voice = [], []
    seg_genuine, seg_impostor = [], []
    for x in ref_clips:
        dupes = near_duplicates(by_clip, x, ref_clips)
        excl = dupes | {x}
        prints = {}
        for p, rows in ref.items():
            v, secs, n = print_for(rows, excl)
            if v is not None and secs >= PRINT_MIN_SECONDS and n >= PRINT_MIN_CLIPS:
                prints[p] = v
        names = list(prints)
        M = np.asarray([prints[n] for n in names]) if names else None
        per_person = {}
        for p in people_by_clip[x]:
            rows = [r for r in ref[p] if r[0] == x]
            secs = sum(r[2] for r in rows)
            if secs < CLUSTER_MIN:
                continue
            c = centroid([r[1] for r in rows], [r[2] for r in rows])
            per_person[p] = rows
            if p not in prints:
                continue
            s = M @ c
            mine = float(s[names.index(p)])
            others = [float(v) for n, v in zip(names, s) if n != p]
            for r in rows:
                ss = M @ r[1]
                seg_genuine.append(float(ss[names.index(p)]))
                seg_impostor.extend(float(v) for n, v in zip(names, ss) if n != p)
            genuine.append(mine)
            impostor.extend(others)
            margins.append(mine - max(others))
            rank1.append(mine > max(others))
            top = sorted(others + [mine], reverse=True)
            wrong_top.append((max(others), max(others) - top[1] if max(others) == top[0] else -1.0))
        # within-clip same vs different voice
        halves = {}
        for p, rows in per_person.items():
            if len(rows) >= 2:
                odd, even = rows[0::2], rows[1::2]
                if sum(r[2] for r in odd) >= 1.5 and sum(r[2] for r in even) >= 1.5:
                    a1 = centroid([r[1] for r in odd], [r[2] for r in odd])
                    a2 = centroid([r[1] for r in even], [r[2] for r in even])
                    same_voice.append(float(a1 @ a2))
            halves[p] = centroid([r[1] for r in rows], [r[2] for r in rows])
        ps = list(halves)
        for i in range(len(ps)):
            for j in range(i + 1, len(ps)):
                diff_voice.append(float(halves[ps[i]] @ halves[ps[j]]))

    genuine, impostor, margins = map(np.asarray, (genuine, impostor, margins))
    # Accept threshold: above every impostor score observed (plus 0.03), and never below the
    # 99.9th impostor percentile. Margin over the next-best print: 0.15.
    accept = round(max(float(np.percentile(impostor, 99.9)), float(impostor.max()) + 0.03), 2)
    margin = 0.15
    accepted = (genuine >= accept) & (margins >= margin)
    imp_rate = float((impostor >= accept).mean())
    # Same-voice bar for the single-voice fallback: 0.2 above the most similar pair of
    # different people seen inside one clip (few trials, so a wide cushion).
    same_bar = round(max(diff_voice) + 0.2, 2) if diff_voice else None
    out = {
        "clusterMinSeconds": CLUSTER_MIN,
        "printMinSeconds": PRINT_MIN_SECONDS,
        "printMinClips": PRINT_MIN_CLIPS,
        "trials": {"genuine": len(genuine), "impostor": len(impostor)},
        "genuine": q(genuine),
        "impostor": q(impostor),
        "marginGenuineMinusBestImpostor": q(margins),
        "segmentGenuine": q(seg_genuine),
        "segmentImpostor": q(seg_impostor),
        "rank1Accuracy": round(float(np.mean(rank1)), 4),
        "chosen": {
            "accept": round(accept, 3),
            "margin": margin,
            # a segment inside a named cluster keeps its generic label below this (5th percentile of true-speaker segments)
            "segmentVeto": round(float(np.percentile(seg_genuine, 5)), 3),
            "segmentImpostorAboveVeto": round(float((np.asarray(seg_impostor) >= np.percentile(seg_genuine, 5)).mean()), 4),
            "impostorPassRateAtAccept": round(imp_rate, 5),
            "genuineAcceptedAtAcceptAndMargin": round(float(accepted.mean()), 4),
            # trials where the rule would have named someone other than the true speaker
            "wrongPersonAccepted": int(sum(1 for s, m in wrong_top if s >= accept and m >= margin)),
        },
        "withinClip": {"sameVoice": q(same_voice), "differentVoices": q(diff_voice),
                        "sameVoiceBar": round(same_bar, 3) if same_bar else None,
                        "sameVoicePairsAboveBar": round(float((np.asarray(same_voice) >= same_bar).mean()), 4) if same_bar else None,
                        "trials": {"same": len(same_voice), "different": len(diff_voice)}},
    }
    Path(a.emb, "calibration.json").write_text(json.dumps(out, indent=1))
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
