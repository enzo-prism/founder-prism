"""Step 3: classify the clips whose lines are all generic and decide which voices can be named.

For each such clip, each diarized label (Speaker A, B, ...) is one voice cluster; every
"Unassigned speaker" segment is scored on its own. A cluster is scored only with at least
CLUSTER_MIN seconds of embedded speech.

Method 1, voice print (preferred): the cluster's centroid is compared with the voice print of
every person who already has named lines elsewhere in the catalog. A cluster is named after a
credited person P only if
  - its similarity to P's print is at least the calibrated accept threshold, and
  - it beats every other print by at least the calibrated margin, and
  - no non-credited person's print also passes the accept threshold.

Method 2, single voice (only when P has no usable print): the clip credits exactly one person,
the archive lists that person as a credited participant, every scored cluster sounds like one
voice (each pair above the calibrated same-voice bar), that voice covers most of the speech,
the other diarized labels are marginal, and the transcript never names P (a sign of a narrator talking about P).

Inside a named cluster, a segment long enough to embed on its own keeps its generic label if
it clearly does not match (veto). Short segments follow their cluster's diarization label.

Everything else stays generic and goes to the review queue with the reason.

Writes decisions.json (to --out, default the embeddings folder).
"""
import argparse, json, re
from pathlib import Path

import numpy as np

from common import load, references, print_for, centroid, label, is_generic, UNASSIGNED

CLUSTER_MIN = 3.0
SEGMENT_VETO_MIN = 1.5
MAPPED_TAG = "2026-11-28"  # apply.mjs appends this date to the review of every relabelled clip
OTHER_LABELS_MAX = 0.1        # and every other diarized label together at most this


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--catalog", required=True)
    ap.add_argument("--emb", required=True)
    ap.add_argument("--out", help="where to write decisions.json (default: --emb)")
    a = ap.parse_args()
    clips, by_clip, meta = load(a.catalog, a.emb)
    if any(MAPPED_TAG in c["review"] for c in clips):
        raise SystemExit("This catalog already has speaker mappings applied. Run match.py on the catalog "
                         "before apply.mjs (for example: git show <commit>:public/data/catalog.json).")
    cal = json.loads(Path(a.emb, "calibration.json").read_text())
    ACCEPT = cal["chosen"]["accept"]
    MARGIN = cal["chosen"]["margin"]
    VETO = cal["chosen"]["segmentVeto"]
    SAME = cal["withinClip"]["sameVoiceBar"]
    PRINT_SECS, PRINT_CLIPS = cal["printMinSeconds"], cal["printMinClips"]

    ref = references(clips, by_clip)
    prints, print_info = {}, {}
    for p, rows in ref.items():
        v, secs, n = print_for(rows)
        if v is not None and secs >= PRINT_SECS and n >= PRINT_CLIPS:
            prints[p] = v
            print_info[p] = {"seconds": round(secs, 1), "clips": n}
    names = sorted(prints)
    M = np.asarray([prints[n] for n in names])

    targets = [c for c in clips if c.get("segments") and all(is_generic(s) for s in c["segments"])]
    decisions = []
    for c in targets:
        segs = c["segments"]
        emb = by_clip.get(c["id"], {})
        people = c["people"]
        total = sum((segs[i + 1]["t"] if i + 1 < len(segs) else c["seconds"]) - s["t"] for i, s in enumerate(segs))
        units = {}
        for i, s in enumerate(segs):
            l = label(s)
            key = f"{UNASSIGNED} @{s['t']}" if l == UNASSIGNED else l
            units.setdefault(key, []).append(i)
        scored = {}
        for key, idx in units.items():
            rows = [emb[i] for i in idx if i in emb]
            secs = sum(r[1] for r in rows)
            if secs >= CLUSTER_MIN:
                scored[key] = centroid([r[0] for r in rows], [r[1] for r in rows])
        unit_secs = {k: round(sum(emb[i][1] for i in v if i in emb), 1) for k, v in units.items()}

        # how many distinct voices among scored units (greedy merge at the same-voice bar)
        keys = list(scored)
        pair = {(x, y): float(scored[x] @ scored[y]) for x in keys for y in keys if x < y}
        groups = []
        for k in keys:
            for g in groups:
                if all(pair.get((min(k, o), max(k, o)), 1.0) >= SAME for o in g):
                    g.append(k)
                    break
            else:
                groups.append([k])
        voices = len(groups)
        # Single voice needs more than one scored group: every embedded segment in the clip,
        # whatever its label, must sound like the main voice, and labels too short to score
        # must stay marginal. Short replies from a second person otherwise hide below 3 s.
        span = {}
        for i, s in enumerate(segs):
            k = label(s)
            k = f"{UNASSIGNED} @{s['t']}" if k == UNASSIGNED else k
            end = segs[i + 1]["t"] if i + 1 < len(segs) else c["seconds"]
            span[k] = span.get(k, 0) + max(0.0, end - s["t"])
        main = max(groups, key=lambda g: sum(unit_secs[k] for k in g)) if groups else []
        main_vec = centroid([scored[k] for k in main], [unit_secs[k] for k in main]) if main else None
        seg_to_main = [float(emb[i][0] @ main_vec) for i in emb] if main else []
        unscored_share = sum(v for k, v in span.items() if k not in scored) / total if total else 1.0
        single = (voices == 1 and seg_to_main and min(seg_to_main) >= SAME and unscored_share <= OTHER_LABELS_MAX)

        kind = ("no credited person" if not people else
                "several credited people" if len(people) > 1 else
                "insufficient speech to compare" if voices == 0 else
                "one credited person, single voice" if single else
                "one credited person plus other voices")

        assign, unit_evidence, queue_reasons = {}, {}, []
        credited_with_print = [p for p in people if p in prints]
        for key, v in scored.items():
            s = M @ v if names else np.array([])
            ranked = sorted(zip(names, s.tolist()), key=lambda r: -r[1])
            top = [{"person": n, "similarity": round(x, 3)} for n, x in ranked[:3]]
            ev = {"seconds": unit_secs[key], "top": top}
            cand = [(n, x) for n, x in ranked if n in people]
            if cand:
                p, sp = cand[0]
                best_other = max((x for n, x in ranked if n != p), default=-1.0)
                outsider = [n for n, x in ranked if n not in people and x >= ACCEPT]
                ev.update({"candidate": p, "similarity": round(sp, 3), "marginOverNext": round(sp - best_other, 3)})
                if sp >= ACCEPT and sp - best_other >= MARGIN and not outsider:
                    assign[key] = p
                    ev["method"] = "voice print"
                elif outsider:
                    ev["blocked"] = "matches non-credited " + outsider[0]
            unit_evidence[key] = ev

        # Method 2: single voice, sole credited participant without a print.
        if (not assign and len(people) == 1 and people[0] not in prints and voices >= 1
                and "voice mapping unresolved" in c["credit"]):
            p = people[0]
            mentions = re.search(r"\b(" + "|".join(re.escape(w) for w in p.split() if len(w) > 2) + r")\b",
                                 " ".join(s["text"].split(": ", 1)[1] for s in segs), re.I)
            if not single:
                queue_reasons.append(
                    f"no voice print for {p}, and the clip is not clearly one voice "
                    f"(lowest segment similarity to the main voice {min(seg_to_main):.2f}, bar {SAME}; "
                    f"unscored labels {unscored_share:.0%} of the transcript, max {OTHER_LABELS_MAX:.0%})")
            elif mentions:
                queue_reasons.append(f"single voice, but the transcript mentions “{mentions[1]}” (possible narrator)")
            else:
                for k in scored:
                    assign[k] = p
                    unit_evidence[k]["method"] = "single voice, sole credited participant"
                    unit_evidence[k]["candidate"] = p
                    unit_evidence[k]["lowestSegmentSimilarity"] = round(min(seg_to_main), 3)

        # segment-level relabel with veto
        relabel, vetoed = {}, []
        for key, p in assign.items():
            ref_vec = prints.get(p, scored[key])
            bar = VETO if p in prints else SAME
            for i in units[key]:
                if i in emb and emb[i][1] >= SEGMENT_VETO_MIN and float(emb[i][0] @ ref_vec) < bar:
                    vetoed.append({"i": i, "t": segs[i]["t"], "similarity": round(float(emb[i][0] @ ref_vec), 3)})
                    continue
                relabel[i] = p

        named_people = sorted(set(relabel.values()))
        if not relabel:
            if not people:
                queue_reasons.append("no credited person")
            elif not scored:
                queue_reasons.append("no voice has enough clean speech to compare (needs 3 s)")
            elif not credited_with_print and len(people) > 1:
                queue_reasons.append("several credited people and none has a voice print")
            elif not credited_with_print and not queue_reasons:
                queue_reasons.append("no voice print for the credited person, and the credit is not an archive participant credit")
            elif not queue_reasons:
                best = max((e.get("similarity", -1) for e in unit_evidence.values()), default=None)
                blocked = [e["blocked"] for e in unit_evidence.values() if "blocked" in e]
                queue_reasons.append(blocked[0] if blocked else
                                     f"best voice-print similarity {best} is below the accept bar {ACCEPT} or too close to another print")
        left = [i for i in range(len(segs)) if i not in relabel]
        decisions.append({
            "id": c["id"], "title": c["title"], "people": people, "kind": kind, "voices": voices,
            "transcriptSeconds": round(total, 1),
            "units": unit_evidence, "assign": assign,
            "relabel": {str(i): p for i, p in sorted(relabel.items())},
            "vetoed": vetoed, "named": named_people,
            "segments": len(segs), "segmentsRelabelled": len(relabel), "segmentsLeftGeneric": len(left),
            "queue": queue_reasons,
            "prints": {p: print_info[p] for p in named_people if p in print_info},
        })

    out = {
        "generated": "2026-11-28",
        "model": meta["model"],
        "thresholds": {"accept": ACCEPT, "margin": MARGIN, "segmentVeto": VETO, "sameVoice": SAME,
                        "clusterMinSeconds": CLUSTER_MIN, "segmentVetoMinSeconds": SEGMENT_VETO_MIN,
                        "printMinSeconds": PRINT_SECS, "printMinClips": PRINT_CLIPS},
        "decisions": decisions,
    }
    # one decision per line keeps the committed evidence file small and diffable
    body = ",\n".join(json.dumps(d, ensure_ascii=False, separators=(",", ":")) for d in decisions)
    head = json.dumps({k: v for k, v in out.items() if k != "decisions"}, ensure_ascii=False)[:-1]
    Path(a.out or a.emb, "decisions.json").write_text(head + ',"decisions":[\n' + body + "\n]}\n")
    from collections import Counter
    print(Counter(d["kind"] for d in decisions))
    print("clips with any relabel", sum(1 for d in decisions if d["relabel"]))
    print("methods", Counter(e.get("method") for d in decisions for e in d["units"].values() if d["assign"]))
    print("segments relabelled", sum(d["segmentsRelabelled"] for d in decisions), "of", sum(d["segments"] for d in decisions))


if __name__ == "__main__":
    main()
