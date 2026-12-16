# /hand catalogue — the diagnostic read (Dec 16)

The durable memory of this session. A fresh session reads this FIRST and resumes from **NEXT**.

**NEXT:** item 6, waiting on Eva: run the catalogue on her own data (iPad, `/hand#/catalogue`) or send an
`em-hand` export, so the report can quote her numbers and the recalibration can be ruled on.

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
| 6 | Run on her data; report; Eva rules on the recalibration; then a follow-up applies it as scoring v3 (pins, rescore event, labelled break) | open | Eva: the page's "copy report", or an export |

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
