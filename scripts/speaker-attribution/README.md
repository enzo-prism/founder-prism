# Speaker attribution

Names the voices in clips whose transcript lines were all labelled `Speaker A (unidentified)`, `Speaker B (unidentified)` or `Unassigned speaker`, but only when the audio supports it. Everything else stays generic and is listed in [review-queue.md](review-queue.md).

Run on 2026-11-28 against the catalog at commit `29ecdc3`.

## Results

| | Before | After |
| --- | ---: | ---: |
| Clips whose lines are all generic | 471 | 112 |
| Clips with any generic line | 479 | 405 |
| Generic speaker lines | 4,173 | 2,075 |
| Lines named after a credited person | 3,000 | 5,098 |
| Credit "Credited participants · voice mapping unresolved" | 461 | 102 |

Of the 471 clips: 359 now have at least one named voice, and 2,098 lines were relabelled. Of the 359, 336 were named by voice print and 23 by the single-voice rule. Lines that stay generic in relabelled clips are mostly interviewers, hosts and short interjections.

Classification of the 471, after embedding (`kind` in `decisions.json`):

| Class | Clips | Relabelled |
| --- | ---: | ---: |
| One credited person, single voice | 160 | 150 |
| One credited person plus other voices (interviewer, host, crowd) | 244 | 173 |
| Several credited people | 63 | 36 |
| No credited person | 4 | 0 |

"Single voice" means every embedded segment in the clip, under any label, sounds like the main voice. The diarizer's letters overstate the number of voices: it often splits one person's last words into a separate "Speaker B".

## Method

1. **`embed.py`**: decodes each clip's local MP4 with FFmpeg (16 kHz mono). It then embeds every transcript segment of at least 1 s with SpeechBrain's ECAPA-TDNN speaker model (`speechbrain/spkrec-ecapa-voxceleb`). A segment runs from its `t` to the next segment's `t`. It covers the 471 target clips plus every clip with named lines: 6,424 segments from 1,049 clips.
2. **`calibrate.py`**: works on clips whose lines were already named. Leaving each clip out of its own print, it scores a person's speech in that clip against their print (genuine) and against every other print (impostor). It also drops clips that reuse the same recording.
   - 512 genuine trials and 28,667 impostor trials.
   - Genuine median 0.84; impostor median 0.09, maximum 0.568. Rank-1 accuracy is 98.8%.
   - **Accept bar 0.60**: above every impostor score seen, so no impostor passes, while 97.3% of genuine trials pass. The rule would have named the wrong person in 0 trials.
   - **Margin 0.15** over the next-best print.
   - **Segment veto 0.568**: 5th percentile of true-speaker segments.
   - **Same-voice bar 0.60**: 0.2 above the most similar pair of different people seen in one clip (0.40). 99.3% of same-voice pairs pass.
   - Output: [calibration.json](calibration.json).
3. **`match.py`**: each diarized letter is one voice cluster, and each `Unassigned speaker` segment is scored on its own. A unit needs 3 s of embedded speech.
   - **Voice print (preferred).** Name a cluster after credited person P only if all of these hold:
     - P has a print of at least 20 s from at least 2 clips;
     - the cluster scores ≥ 0.60 against P's print and beats every other print by ≥ 0.15;
     - no non-credited person's print also passes.
   - **Single voice (only when P has no print).** All of these must hold:
     - exactly one credited person, credited by the archive as a participant;
     - the whole clip is one voice, as defined above;
     - labels too short to score cover ≤ 10% of the transcript;
     - the transcript never says P's name, which would suggest a narrator.
   - Inside a named cluster, a segment of 1.5 s or more that scores below the veto against the print keeps its generic label. Shorter segments follow their diarized cluster.
   - Output: [decisions.json](decisions.json), one row per clip, with per-cluster scores, the top three prints, the method, every relabelled segment index, vetoed segments and the reason for anything left generic.
4. **`apply.mjs`**: rewrites only segments that still carry a generic label. It sets `credit` to a sentence stating the evidence and appends a method tag to `review`:
   - `speakers mapped by voice print 2026-11-28`, or
   - `speaker mapped as single credited voice 2026-11-28`.

   It also writes [review-queue.md](review-queue.md).
5. **`spot-check.mjs`**: writes a fixed, stratified sample of 20 relabelled clips to [spot-check.md](spot-check.md).

## Limits

- **Reference quality.** Prints come from lines already named in the catalog, so a mislabelled reference line weakens its print. Calibration bounds this: genuine scores below 0.37 occur in 1% of trials, and the margin rule catches them.
- **Single voice without a print** (23 clips) is weaker evidence than a voice print. The credit says so, and these clips are sampled in the spot checks.
- **Unverified short pieces.** Short segments inherit their diarized cluster without their own check.

## Rerun

Media is the local archive copy (`work/media/<clip id>.mp4`, the same files as the catalog's Drive download URLs). The Python steps need torch and SpeechBrain, kept outside the repo in `work/speaker-env`. `match.py` must run on the catalog as it was before `apply.mjs`; it refuses a catalog that already carries the mapping tag.

```bash
W=../../work   # relative to the repo root
git show 29ecdc3:public/data/catalog.json > /tmp/catalog-before.json
$W/speaker-env/bin/python scripts/speaker-attribution/embed.py --catalog /tmp/catalog-before.json --media $W/media --model-dir $W/speaker-attribution/ecapa --out $W/speaker-attribution
$W/speaker-env/bin/python scripts/speaker-attribution/calibrate.py --catalog /tmp/catalog-before.json --emb $W/speaker-attribution
$W/speaker-env/bin/python scripts/speaker-attribution/match.py --catalog /tmp/catalog-before.json --emb $W/speaker-attribution --out scripts/speaker-attribution
git checkout 29ecdc3 -- public/data/catalog.json && node scripts/speaker-attribution/apply.mjs
node scripts/speaker-attribution/spot-check.mjs > scripts/speaker-attribution/spot-check.md
```
