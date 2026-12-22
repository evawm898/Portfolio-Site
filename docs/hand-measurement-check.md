# /hand catalogue — measurement check (Dec 18)

The durable memory of this session. A fresh session reads this FIRST and resumes from **NEXT**.

**[Dec 19: the reference question is settled as a measurement in `docs/hand-xheight-reconciliation.md` — her 0.89 is a ruled-line reading; read that first.]**

**NEXT:** item 4 is DONE on Eva's Dec 18 specimen export (section "Item 4 on her export" below). What is left is hers:
which reference she means by x-height (from where a letter sits, or from the ruled line), and what her independent
pass counts as a repetition (700 there, 2,132 here).

**[Dec 22: every specimen in the Dec 18 export was written on the inner screen at the OUTER screen's scale. Ratios and slants
stand; the millimetres (3.26, 0.36) rest on a borrowed 6.03 px per mm. `docs/hand-panel-and-calibration-plan.md`.]**

## The brief (Eva, Dec 18)

Measurement correctness only, no new features. Four items:

1. Baseline assignment per repetition, not per specimen; anchored near the stroke's own bottom.
2. Body height: x-height is the letter TOP, not 0.76 of the ruling.
3. Slant on diagonal letters (v w x y z k): flag or suppress; the w redesign waits on it.
4. Re-run and report, with per-repetition counts.

## What the code did (read, not assumed)

| item | what was in use | verdict |
|------|-----------------|---------|
| 1 | `prepStroke` in hand-score.js assigns EACH STROKE to the ruled row whose band centre (baseline − 0.5 xh) is nearest the stroke's own bounding-box centre. Not one row per specimen. Rows are 3.6 x-heights apart (`RULE` in hand-ink.js, unchanged since it was written), so a stroke is mis-assigned only if its centre is more than 1.8 xh from its band's centre: centre above 2.3 xh or below −1.3 xh | already per stroke; anchor is the centre, not the bottom |
| 2 | `heightsOf().body`: the MEDIAN of the high turning points 0.4–1.3 xh above where the letter sits. Not the letter top and not the median of all ink; on a letter with several tops (m, n, w) it sits below the highest | wrong quantity for x-height; switched |
| 3 | `slantOf` reads near-vertical runs (within 40° of vertical), split where the pen reverses. A diagonal letter has no stem: which arms fall inside 40° decides the sign | unreliable on diagonals; flagged and kept out |

## Decisions

- **Item 1: the stroke-centre anchor is kept, and a bottom anchor is NOT adopted.** Measured on the fixtures
  (gate S29): under a bottom anchor a stroke whose lowest point is more than 1.8 xh below its baseline (a long
  descender drawn as its own stroke) goes to the row below, and a mark whose lowest point is more than 1.8 xh
  above it (a high dot, an apostrophe) to the row above. Her ascenders reach ~2.7 xh (Dec 16 report), so a
  descender of the same reach breaks the bottom anchor; the centre anchor holds every such stroke. Instead the
  catalogue now AUDITS the assignment on her data: how many strokes the two anchors disagree on, and how many
  letters do not sit within 0.5 xh of the baseline they were given (a mis-assigned letter would sit 3.6 xh off).
  If her run shows mis-assignment, the anchor is the thing to change, with this evidence.
- **Item 2:** the catalogue's x-height is the letter top (`heightsOf().top`: highest ink, dots left out, above
  where the letter sits), median over a c e m n o r s u v w x z. Every letter's top, cap heights, ascenders and
  descenders are reported as multiples of it. The old quantity is printed beside it once, labelled, so the
  0.76 can be reconciled. **The scoring engine's x-height consistency metric still reads `body` (its spread,
  not its level): changing that is a scoring-version bump and Eva's ruling, not done here.**
- **Item 3:** diagonal letters (lowercase v w x y z k; capitals A K M N V W X Y Z — the capitals are this
  session's addition, same reason) report slant with a LOW CONFIDENCE flag and are left out of the overall
  slant median and the "leans" outlier test.
- Heights and slant are now read on EVERY instance (cheap), with that n; shape scatter keeps its 60-instance cap.

## Items

| # | Item | Status |
|---|------|--------|
| 1 | Plan file | done |
| 2 | Row-assignment audit (`rowOf` exported from hand-score.js, the one owner; prepStroke unchanged in behaviour — every S7 pin holds) | done |
| 3 | Letter-top x-height, cap / ascender / descender ratios, per-letter table (`heightsText`) | done |
| 4 | Diagonal slant flagged, out of the overall median and the "leans" test | done |
| 5 | Gate S29 (8 checks) + 4 mutants; S27's outlier fixture moved off x (a diagonal) onto b, with a 6%-tall x so its size-floor mutant still bites | done |
| 6 | PR, CI green, merge; report | |

## What the fixtures say (S29, the page's own rows at a 304 px surface: 9 rows, 3.6 x-heights apart, two repetitions a row)

- Centre anchor: 378 of 378 resting letters sit on their own baseline; a y whose tail falls 2.0 x-heights reads 1.00
  tall and 2.00 deep, every repetition.
- Bottom anchor (the mutant): the same y reads **4.59 x-heights tall and 0.00 deep** — the tail lands on the row below
  and joins the y written there. That is the "every height inflated" failure, produced by the bottom anchor.
- An m whose arches stop at 0.75 under a stem reaching 1.0: letter top 1.00, median of high turning points 0.75.
- Upright D and I (written at 0°) read −0.8° and +0.3° in a hand whose l reads +24.9°: stem letters measure cleanly,
  so if her D and I read near 0° on her data, that is her capitals, not the instrument.
- An x written at the hand's 25° reads −4.9°: the diagonal flag is earned.

## Item 4 on her export (Dec 18)

**The file.** `hand-specimens-2026-12-18.json` (schema 2): 179 specimens, calibrated at 6.03 px per mm, with a 4 mm
ruled x-height (24.1 px). It was uploaded to the session and read in place, outside the git tree. **Nothing from it is
in the repository**: this section holds only aggregate measurements.

**The counts.**
- 2,132 repetitions, found by the scoring's own segmentation, which is also what the export's own `repetitions`
  arrays hold. 1,044 were asked for.
- On the 67 portrait specimens (304 px wide, 8–10 rows) she filled the page. That is 1,258 repetitions there, against
  874 on the 112 landscape specimens.
- The segmentation was checked against the stroke counts: x is 52 strokes in 26 reps, H is 57 strokes in 19.
- 2,026 letters were read in isolation, and 218 joined words were counted, not split.
- The row audit:
  - 35 of 2,880 strokes would move row under a bottom anchor;
  - 56 of 1,744 resting letters sit more than 0.5 x-height off their baseline. Most of these are z (6 of 24: her z
    has a descender, written as a resting letter), i (6), C (7) and S (5).

**Two references for a height, and both are reported.**
- **From where the letter sits** (the catalogue's: the median of its low turning points). Her **x-height is 0.815
  ruled x-heights (3.26 mm)**, from the letter tops of a c e m n o r s u v w x z, n 555. The per-letter medians run
  from a 0.65 to m 0.96.
- **From the ruled line.** The same letters read **0.924**, because **her lowercase sits a median 0.09 x-height
  (0.36 mm) above the ruled line**. On the landscape specimens alone that reading is 0.971.
- The independent pass's ~0.97 is this second reference. The x-height of the LETTERFORM is the first. The difference
  is how far the writing floats.
- Portrait writing is smaller than landscape: 0.80 against 0.85, from where it sits.

Lowercase (slant in degrees from vertical, + leaning right; i's top from the line includes its dot):

| letter | n | top, ruled x-heights (from where it sits) | top × your x-height | top from the ruled line | sits above the line | lowest ink below the line | slant (n) |
|---|---|---|---|---|---|---|---|
| a | 44 | 0.65 | 0.80× | 0.76 | 0.12 | -0.08 | 17.2° (36) |
| b | 36 | 2.06 | 2.53× | 2.24 | 0.21 | -0.14 | 20.4° (36) |
| c | 56 | 0.84 | 1.03× | 0.93 | 0.09 | -0.04 | 31.6° (14) |
| d | 42 | 2.28 | 2.80× | 2.36 | 0.08 | -0.03 | 22.6° (42) |
| e | 44 | 0.93 | 1.14× | 0.98 | 0.05 | -0.01 | 19.7° (24) |
| f | 62 | 1.90 | 2.32× | 1.87 | -0.00 | 1.16 | 26.1° (61) |
| g | 37 | 0.89 | 1.09× | 0.83 | 0.00 | 1.34 | 28.2° (34) |
| h | 62 | 1.87 | 2.30× | 1.99 | 0.07 | 0.04 | 27.2° (62) |
| i | 34 | 0.97 | 1.19× | 1.60 | 0.00 | -0.02 | 26.3° (26) |
| j | 26 | 1.06 | 1.30× | 1.88 | 0.15 | 1.25 | 28.2° (24) |
| k | 39 | 2.37 | 2.91× | 2.40 | -0.00 | 0.04 | 32.7° (36) **low confidence** |
| l | 37 | 2.12 | 2.60× | 2.19 | 0.12 | -0.01 | 28.2° (37) |
| m | 34 | 0.96 | 1.17× | 1.06 | 0.10 | -0.04 | 18.7° (33) |
| n | 64 | 0.90 | 1.10× | 1.05 | 0.15 | -0.07 | 15.8° (64) |
| o | 36 | 0.72 | 0.88× | 0.87 | 0.15 | -0.15 | 12.8° (29) |
| p | 42 | 0.91 | 1.12× | 1.02 | 0.07 | 0.88 | 26.4° (42) |
| q | 30 | 0.84 | 1.03× | 0.92 | 0.01 | 1.35 | 24.3° (30) |
| r | 58 | 0.84 | 1.03× | 0.87 | 0.01 | -0.00 | 21.7° (57) |
| s | 35 | 0.95 | 1.17× | 1.07 | 0.10 | -0.01 | 24.0° (24) |
| t | 35 | 1.86 | 2.28× | 2.00 | 0.16 | -0.11 | 30.3° (35) |
| u | 41 | 0.80 | 0.98× | 0.88 | 0.09 | -0.05 | 23.6° (40) |
| v | 45 | 0.73 | 0.90× | 0.85 | 0.10 | -0.08 | 15.4° (45) **low confidence** |
| w | 39 | 0.72 | 0.88× | 0.92 | 0.20 | -0.13 | 15.8° (38) **low confidence** |
| x | 35 | 0.75 | 0.92× | 0.86 | 0.08 | -0.07 | -8.3° (19) **low confidence** |
| y | 23 | 0.68 | 0.83× | 0.84 | 0.13 | 1.23 | 28.8° (21) **low confidence** |
| z | 24 | 0.81 | 0.99× | 0.94 | 0.16 | 1.28 | 24.9° (19) **low confidence** |


Capitals:

| letter | n | top, ruled x-heights (from where it sits) | top × your x-height | top from the ruled line | sits above the line | lowest ink below the line | slant (n) |
|---|---|---|---|---|---|---|---|
| A | 34 | 2.01 | 2.47× | 2.02 | 0.00 | 0.07 | 23.0° (34) **low confidence** |
| B | 30 | 1.92 | 2.36× | 2.07 | 0.15 | -0.07 | 19.8° (30) |
| C | 38 | 1.51 | 1.86× | 1.71 | 0.22 | -0.22 | 21.5° (19) |
| D | 26 | 2.20 | 2.69× | 2.25 | 0.05 | 0.01 | 0.5° (26) |
| E | 28 | 1.63 | 2.00× | 1.90 | 0.23 | -0.23 | 20.6° (8) |
| F | 25 | 1.75 | 2.15× | 1.87 | 0.19 | -0.16 | 16.9° (25) |
| G | 26 | 1.44 | 1.76× | 1.62 | 0.19 | -0.18 | 20.0° (26) |
| H | 26 | 1.98 | 2.43× | 1.91 | -0.07 | 0.13 | 15.7° (26) |
| I | 24 | 2.19 | 2.68× | 2.15 | -0.07 | 0.17 | 4.9° (24) |
| J | 26 | 2.20 | 2.70× | 2.09 | -0.02 | 1.40 | 26.2° (26) |
| K | 25 | 2.73 | 3.35× | 2.69 | 0.04 | 0.07 | 25.3° (25) **low confidence** |
| L | 26 | 1.81 | 2.22× | 1.96 | 0.17 | -0.11 | 14.5° (26) |
| M | 24 | 2.36 | 2.89× | 2.50 | 0.08 | 0.03 | 26.5° (24) **low confidence** |
| N | 24 | 2.39 | 2.93× | 2.42 | 0.02 | 0.04 | 25.4° (24) **low confidence** |
| O | 26 | 1.64 | 2.01× | 2.00 | 0.30 | -0.24 | 12.1° (26) |
| P | 37 | 2.20 | 2.69× | 2.38 | 0.13 | -0.06 | 24.0° (37) |
| Q | 7 | 1.94 | 2.38× | 2.10 | 0.24 | -0.16 | 0.9° (7) |
| R | 8 | 2.12 | 2.60× | 2.36 | 0.29 | -0.22 | 19.9° (8) |
| S | 15 | 2.20 | 2.69× | 2.39 | 0.27 | -0.36 | -6.3° (11) |
| T | 6 | 2.29 | 2.81× | 2.22 | -0.06 | 0.09 | 12.1° (6) |
| U | 6 | 2.18 | 2.67× | 2.10 | -0.11 | 0.13 | 21.5° (6) |
| V | 6 | 2.00 | 2.45× | 2.16 | 0.14 | -0.12 | 10.7° (6) **low confidence** |
| W | 6 | 2.31 | 2.84× | 2.68 | 0.40 | -0.35 | 18.1° (6) **low confidence** |
| X | 6 | 2.38 | 2.92× | 2.57 | 0.27 | -0.20 | -24.0° (6) **low confidence** |
| Y | 8 | 2.51 | 3.08× | 2.53 | 0.10 | -0.05 | 16.0° (8) **low confidence** |
| Z | 6 | 2.38 | 2.92× | 2.26 | -0.14 | 1.71 | 24.8° (6) **low confidence** |


- **Ascenders** (b d f h k l): top 2.12 ruled from where they sit, n 278, which is **2.60× her x-height**. From the line
  they read 1.87 (f) to 2.40 (k).
- **Descenders** (g j p q y): 1.28 ruled below where they sit, n 158, which is **1.57× her x-height**. Their lowest ink
  is 0.88 (p) to 1.35 (q) below the line.
- **Capitals** run from G 1.44 to K 2.73, with a median of 2.18 (n 519).
- **Slant:**
  - **21.9°** over the stem letters, per-instance median;
  - pooled by ink length, **24.3° over the lowercase stem letters and 15.6° over the capitals**. Her capitals stand
    markedly more upright than her lowercase;
  - the ascender letters lean 25.8°.

## The cross-check against the independent pass

| quantity | independent | this tree | verdict |
|---|---|---|---|
| repetitions | 700 from 179 specimens | 2,132 from 179 | **disagree, not reconciled.** 2,132 is the segmentation, and the export's own arrays say the same. 700 is not the landscape subset (874), the rows (~854) or the asked count (1,044). What does that pass count as a repetition? |
| overall slant | +25.4° | 21.9° (stem letters, per instance); 24.3° (lowercase stem letters, by length) | **mostly a definition.** Pooled by ink length over the lowercase, this tree reads 24.3°, within about a degree. The capitals (15.6°) and the round letters pull any all-letter figure down. Which is right depends on the question: for the system the chooser regularises onto, I'd read the lowercase and the capitals separately. |
| x-height letter tops | 0.93–1.11, median ~0.97 | from the line 0.924 (landscape 0.971); from where it sits 0.815, letters 0.65–0.96 | **agree once the reference is named.** The ~0.97 measures from the ruled line. Her letters float 0.09 above it, so the letterform is 0.82. I think the letterform is the x-height, and the float is its own fact. |
| ascenders | ~2.3 ruled, ~2.4× her x-height | 2.12 from where they sit, 2.2–2.4 from the line; 2.60× | **agree within the reference.** The ratio differs because the x-height it divides by differs (0.82 against 0.97). |
| descenders | ~−1.33 ruled | lowest ink 0.88–1.35 below the line; 1.28 below where they sit | agree |
| capital D | +0.7° | +0.5° (n 26), 0.7° by length | **confirmed**: an upright D in a hand leaning 22–24° |
| capital I | +2.0° | +4.9° (n 24), 5.6° by length | **confirmed upright**, 3° apart: both methods read it as near vertical |
| smallest lowercase | a, 0.83 | a, 0.65 from where it sits (0.76 from the line) | the same letter; the size differs by more than the reference explains (0.07 left over, not reconciled) |
| largest lowercase | s, 1.24 | m, 0.96 from where it sits (s 0.95; from the line s 1.07, m 1.06) | **disagree.** No reference here reads s at 1.24. |
| smallest capital | G, 1.86 | G, 1.44 (1.62 from the line) | the same letter, a different size (0.24 left over) |
| largest capital | K, 2.83 | K, 2.73 (2.69 from the line) | agree |
| w | −12.1 vs +19.3, disputed | 15.8° per instance, 14.8° by length | **the −12.1 does not reproduce under today's engine.** Both readings now put w near the hand's own lean. Still a diagonal, so still low confidence; it does not have to hold the redesign back on slant alone. |
| x | the clear slant outlier | −8.3° per instance, −7.7° by length (the independent pass: +7.8°) | **agree it is the outlier, disagree on the sign.** The sign of a diagonal depends on which arm falls inside the near-vertical cut. Low confidence, and it drives nothing. |

**What the per-letter leftovers suggest.** Where the two passes still differ after the reference is named (a, s, G),
the independent pass reads LARGER every time. That fits a different statistic (the mean, or a high percentile,
where this tree takes the median) or a different extent (a bounding box with padding, where this tree uses the ink).
I cannot tell which from here.

## What only her run can answer

Every number in her brief's item 4 — x-height per letter and its spread, cap heights, slant per letter, ascender and
descender ratios, D at +0.7° and I at +2.0° — is a reading of her writing. The new report section "Heights and slant
per letter" prints each with its n, and its "Rows:" line says whether any letter in her data sits off its baseline.

## Log

- Dec 18: plan created on `claude/sharp-hypatia-az2jf4`. No export of Eva's is in the repository or reachable
  from this container (checked), so the report she asked for is produced by her run of the tool.
- Dec 18: built; `node tools/verify-hand.mjs --no-browser` 319 / 0, `--checks=P32` 329 / 0; the four new mutants and the
  re-targeted size-floor mutant each caught by the check that names them. Two gate defects found on the way, both the
  gate's: S29 first THREW under a mutant that nulls a height (it reports now), and the size-floor mutant went green
  once heights compared x-height letters only (three of them, under robustZ's five) — the S27 fixture gained o u c and
  a 6%-tall x.
- Dec 18 (later): item 4 run on her specimen export (uploaded, read outside the repo, nothing committed). Results and
  the cross-check are above. Checkpoint before Phase B; Phase B's plan is `docs/hand-target-hand.md` (PR #653).
