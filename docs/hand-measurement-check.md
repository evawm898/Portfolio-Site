# /hand catalogue — measurement check (Dec 18)

The durable memory of this session. A fresh session reads this FIRST and resumes from **NEXT**.

**NEXT:** Eva runs `node tools/hand-catalogue.mjs <her export> --out report.md` (or "copy report" on
/hand#/catalogue) and sends the report. Nothing in the repository holds her writing, so every number she asked
for (x-height per letter, cap heights, slant per letter, ascender and descender ratios, capital D and I) comes
from that run, not from this session.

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
