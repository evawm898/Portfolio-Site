# /hand — repeated samples, misfiled sheets, dropped choices, and where the pen lifts (Dec 30)

Resume point for a fresh session. Branch `claude/confident-carson-ci0r4h`, PR base `main`. Follows `docs/hand-cut-3-plan.md`.

## The brief (Eva, Dec 30)

1. **Deduplicate and rescore.** Her phone hands over the same group of pen events twice. Drop the copies, rescore every stored
   attempt, and treat it as a change of MEASUREMENT: a new scoring version and a new reading, with a labelled break on the
   measurement charts as well as the score charts. Deduplicate on the way in from now on; the raw stream in the export behind a flag.
2. **Quarantine the misfiled sheets.** The isolated sheets asked for as lowercase a–j on Dec 24 do not hold those letters. Mark them
   unusable, never delete them. They feed no template, not the catalogue, not the chooser.
3. **Drop the target-hand choices for a–j.** They were made against those sheets. Clear them, say on the chooser that they need
   redoing, keep a record of what was chosen and why it was dropped.
4. **Report how the hand joins.** Lifts per word, and which pairs of letters she lifts between.

## 1. Repeated samples

- `hand-samples.js` (pure, no imports) is the one owner. `once` (moved from `hand-read.js`, unchanged, so no cut moves) drops a
  sample that is the same place at the same moment as one already there.
- **One door.** Every record goes in and out of `hand-store.js` through `withoutRepeats`: a capture, a scored attempt, an import, and
  anything stored before this. `hand-ink.js` is not touched: what is drawn while she writes is still every event the page is handed.
- **Nothing is lost.** A cleaned stroke that had copies carries `raw`: runs `[from, count]` of its clean samples which, laid end to
  end, are the stream as it came (`rawOf`). The record carries `repeats`, how many were dropped.
- **The flag.** "include the raw pen stream", beside both exports (`settings.exportRaw`, off). Off: clean samples and the count. On:
  each stroke that had copies also carries `rawSamples`. An import folds them back.
- Words cut by the page between #706 and this one were stored without their copies and without `raw`. Those copies are gone from the browser; a file
  exported before then still has them. An export with the flag on says how many records that is.
- **The engine reads clean ink itself** (`prepStroke`), so a file read in Node and a record in the browser score alike.
- `SCORING_VERSION` 6, `READING_OF[6]` 3. Targets and weights are v5's: re-anchoring them is a separate, deliberate step and Eva's.
- Charts: every attempt is re-measured, so both kinds of chart carry a SEAM with the reason on it ("repeated pen samples dropped").
  On a measurement chart one change of reading is one seam, whatever scoring versions it came from.
- The sample rate counted copies too (`hand-device.js`), so every stored rate is too high. It is read from clean samples now, and
  /hand#/diag says how many copies the phone sent.

## 2. Misfiled sheets

- `hand-quarantine.js` (pure, no imports) is the one owner of which sheets: isolated forms (`variants-…`) of lowercase a to j written on
  Dec 24, the one day they were asked for. `unusable(sp)` gives the reason, from the mark on the record or from the rule, so an old file read anywhere is covered.
- The mark is stored: `unusable: { why, at }`, on load and on import, and it is in both exports.
- Left out of: the letters written alone (`hand-alone.js`), the context classes (`hand-context.js`), the catalogue, the chooser, the
  coverage of forms. `/hand#/variants` lists them apart as set aside. Words were never cut by them.
- Most hold good capitals. They are not refiled as capitals: that is Eva's to say.

## 3. Dropped choices

- A pick now records what it was judged on (`source`: `alone` or `words`). A pick for a to j without one is from before and is dropped:
  out of `settings.targetPicks`, into `settings.targetDropped` whole, with the day and the reason. No date is compared, so a letter picked
  again stays picked, and an old file imported later is caught by the same rule.
- The chooser counts it undecided, marks it "needs redoing" in the list, says so above the letter with what was chosen, and lists every
  dropped choice. Home says how many are to be redone. The target-hand file carries them under `dropped`.
- What she said about how many forms a to j have was said over the same sheets, so it is not read for them.

## 4. Lifts

- `hand-lifts.js` (pure): lifts per written word with dots and crossbars left out, and, from the cuts, between which letters. Printed by
  `node tools/hand-words.mjs <export>`. Her figures are in the reply to her and not here.

## Checks

S42 (repeats), S43 (quarantine and dropped choices), S44 (lifts), P40 (the page), S7 / S15 / S17 / S19 / S30 changed, with mutants.

## Open

- Whether a sheet that holds a good capital should be refiled as that capital.
- Whether the targets are cut again from the clean measurements.
