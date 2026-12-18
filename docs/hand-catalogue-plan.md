# /hand catalogue — the diagnostic read (Dec 16)

The durable memory of this session. A fresh session reads this FIRST and resumes from **NEXT**.

**NEXT:** nothing in flight once items 8–11 merge. The pass mark (60) is Eva's to reset from the v4 distribution
after more practice; the catalogue's numbers settle after three or more days of writing (rerun it then).

## The fact that shapes the session

Eva's practice data lives in her browser's IndexedDB. The repository holds no attempt and no export, and
this container cannot read her device. So everything here is built to RUN ON HER DATA WHERE IT IS: the
analysis is one pure module (`hand-catalogue.js`) that the page calls on the stored attempts and that a
Node tool (`tools/hand-catalogue.mjs <export.json>`) calls on an exported file. No number in the report
can come from her writing until one of the two has run on it. The gate checks every analysis on written-down
writing whose answer is known.

## Scope (from the brief)

Build `/hand#/catalogue` and the diagnostic analyses. Measure and report only: no canonical form is chosen,
no lesson target moves, the font pipeline is not touched.

## Items

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | `hand-catalogue.js`: records → letter instances (drills split into letters by the scoring's own segmentation; joined words not split, counted; L6 bake-off drills and the signature kept out of the natural catalogue; capture specimens included, tagged) | done | |
| 2 | Per letter: overlay + median (`overlayOf`), shape scatter (`READERS.shape`) and rank, construction summary (`READERS.construction`) with "built two ways", height / width / slant against the overall medians, n on every number | done | |
| 3 | One cluster or more: average-linkage on the shape distances, silhouette, a minimum cluster share; a predictor test (previous / next letter, place in the word, drill, day) by permutation; "not enough data" below the minimum | done | |
| 4 | The other analyses: within-attempt / within-day / across-day scatter; warm-up; fatigue; speed against quality; the paper comparison; the L6 bake-off standings; readiness (n wanted per letter, from the observed variance) | done | |
| 5 | Recalibration: thresholds and weights PROPOSED from her distribution (the median of each metric; weights by how repeatable each metric is), shown were / would become. NOT applied: no number of hers exists here | done | the version bump waits on item 6 |
| 6 | Run on her data; report; Eva rules on the recalibration; then a follow-up applies it as scoring v3 (pins, rescore event, labelled break) | done | her export of Dec 16; RULED: the medians as targets, weights unchanged |
| 7 | Tool fixes her data showed: days by the writer's time zone (`--tz`, the export's `timeZone`); "collapses at speed" only with a knee; the empty report's wording; why the weights are withheld | done | |
| 8 | Scoring v4: each target = her 10th percentile (best decile) over the same 68 attempts, two figures; weights unchanged; GOOD_V3 kept; re-anchoring later is a deliberate bump, never automatic; the catalogue proposes the best decile | done | spacing's decile rests on n 15 (between her 2nd and 3rd lowest) |
| 9 | READING: each scoring version names the measurement definition it reads (`READING_OF`); v2–v4 share one, and the gate holds every pinned value equal across versions that share a reading, so raw numbers stay comparable | done | |
| 10 | Progress page leads with measurement charts (each metric in its own unit, lower is better, the current target as a dashed line, segmented by reading not version); score charts follow, still per version | done | construction has no raw measurement (a count of builds): scores only |
| 11 | Pass mark stays 60 (Eva: set it later from the v4 distribution); catalogue findings in the merge report, with n and what one evening cannot support | done | |
| 12 | Scoring v5: spacing leaves the headline (Eva, Dec 16) — its v4 target rests on n 15, her median spacing score is 0, and it dragged every multi-letter composite. Still measured, scored and charted; the other five reweighted proportionally (shape .326, slant .272, x-height .163, baseline .130, construction .109). `HEADLINE_GATE` lists a metric with the evidence its target rests on; it enters the headline only when that meets `CALIBRATION_MIN` (60 attempts over 3+ days). The progress page says "not yet calibrated (n=15)" for the spacing score chart and in place of its target line. Gate S28 restates the bar, the evidence and the headline, with six mutants | done | evidence raised only by a deliberate bump (re-cut the target, update `HEADLINE_GATE`, bump); the catalogue's proposed-weights table and the feedback page's spacing bar are unchanged (the bar still shows its score) |

## Decisions made without a ruling (each named in the report)

- Instances measured per letter: at most 60 (evenly spaced in time, so every day keeps its share); the rest
  counted and said.
- Ranked only at 8 instances or more; a cluster verdict only at 12 or more; non-provisional only at 20 or
  more over 3 or more days (Eva's instinct), raised where the letter's own scatter needs more for a ±10%
  estimate.
- An outlier (runs small / large, leans): robust z ≥ 2 across the letters' medians AND a size the eye can see —
  10% of height, or 3° of slant (the engine's own "good" slant spread). Without the floor a tight set of letters
  flagged a 1.5% difference.
- Speed against quality from 60 instances; the knee is the first speed fifth from which the deviation stays half a
  letter-spread (0.5 z) above the slowest fifth's.
- Recalibration from 10 attempts per metric; a metric that never varied gets weight 0, said.
- Two forms: silhouette ≥ 0.5 (Kaufman and Rousseeuw's "reasonable structure") and every cluster ≥ 3
  instances and ≥ 15% of the letter.
- A predictor: Cramér's V ≥ 0.5 and a permutation p ≤ 0.05 shared over the predictors tested (999
  shuffles, seeded by the letter so a run repeats).
- A sitting ends at a 30-minute gap; a day is a local day.

## Gate

```
node tools/verify-hand.mjs --no-browser       # S27 (the catalogue) with the rest of part one
node tools/verify-hand.mjs --checks=P32       # the catalogue page
node tools/verify-hand.mjs --negative-control --mutant=<catalogue mutant ids>
```

## Log

- Dec 16: plan created on branch `claude/vibrant-franklin-yssmrq`.
- Dec 16: items 1–5 built. The thresholds were checked on fixtures: one form with noise reads silhouette 0.29–0.39,
  two forms 0.77–0.78; the predictor test names context, a drift between days, or nothing, as written. S27 (29
  checks) and P32 (10) pass in a full gate run (459 / 0); nine catalogue mutants and one page mutant are each caught
  by the check that names it (the page mutant first MISSED: the n check matched the scatter line's "(n 15)" — it reads
  the card's own head line against the report now).
- Dec 16: PR #637 merged as `492fd2d`.
- Dec 16: her first real export (69 attempts, 1,551 letters, one evening of 4½ hours in two sittings, a calibrated iPhone
  screen, the pre-Dec-14 page). Findings, all provisional (one evening):
  - body height 0.76 of the ruled x-height: 3.0 mm at a 4 mm ruling (m, n 3.02 mm [2.89, 3.15], n 120); round letters
    do NOT overshoot (−3%, paper +29%); ascenders reach the guide's ascender line, 2.7× the body (paper 1.6×; checked on
    the raw strokes: l, b, h tops 7–11 mm above the baseline);
  - steadiest shape w j p v f (13–15%), least i l g h t (20–25%); one form everywhere but h (two, entirely by context =
    drill: alone vs in "hymn") and l (10 / 50, no predictor); built two ways: o (23 / 20), z (7 / 5), and now and then
    f c p y q k t;
  - a later attempt scatters 1.2–1.5× more than repetitions within one attempt;
  - speed: rho 0.08, p 0.011, n 1,146, no knee — slightly less consistent when faster, not a collapse (the first report
    said "match"; corrected, item 7);
  - w at 95% of v and x height, troughs as sharp as v's (the drill prescribes it); both drilled ampersands left the bar
    outside the body;
  - against the v2 targets her median attempt scored shape 22, x-height 23, slant 52, baseline 59, spacing 74.
- Dec 16: RULED (Eva): apply the medians as targets → scoring v3 (slant 5.1, x-height 0.15, baseline 0.092, shape 0.16,
  spacing 0.14), weights unchanged. v3 pinned (114 records); the isolation checks sized in v3's units.
- Dec 16: the first CLI run counted her evening as two days (it crossed midnight UTC on a UTC machine): days are now
  counted in the writer's zone.
- Dec 16, second ruling (Eva): the median targets left no headroom (median score 80 on an unpractised evening). v4
  anchors each at her best decile, measured on the same 68 attempts: slant 2.548° → 2.5, x-height 0.117 → 0.12,
  baseline 0.0606 → 0.061, shape 0.126 → 0.13, spacing 0.0247 → 0.025 (n 15: the decile sits between her 2nd and 3rd
  lowest — a v-row at 1.1% and two-letter joins at 2.5% — so her typical 14% spacing scores 0). Median attempt 62;
  11 of 68 at 70 or over, 43 at 60 or over. The progress page now leads with raw measurement charts segmented by
  READING. Seen with her export on a desktop and a phone before merge.
- Dec 16, third ruling (Eva): spacing is suspended from the headline (scoring v5) until it has 60 attempts over 3 or more
  days. Stored attempts rescore on load as for any bump; v4 pins stay as the record, v5 pinned (114 records). Nothing about
  how spacing is measured or targeted changed: v5 shares v4's reading, so its measurement line is unbroken.
- Dec 18: the measurement check (Eva) — `docs/hand-measurement-check.md`. The catalogue's height is now the letter top, not
  the median of the high turning points; diagonal letters' slant is flagged and kept out of the overall slant; rows were
  already per stroke (by centre) and are now audited in the report. The Dec 16 "body 0.76" and "ascenders 2.7× the body"
  above were read on the old quantity: the ascender ratio was divided by it, so it overstated the ratio.
