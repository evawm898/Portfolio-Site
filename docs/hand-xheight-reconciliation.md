# /hand — the x-height reconciliation (Dec 19)

The durable memory of this session. A fresh session reads this FIRST and resumes from **NEXT**.

**NEXT:** Eva's ruling on the reference (below, "The one question"). Until she rules, the chooser and the catalogue keep
measuring the letter top from where each letter sits, and both now print the ruled-line reading beside it.

**[Dec 22: the millimetres here (3.26, 0.36, 3.56) rest on a borrowed calibration; the ratios stand. `docs/hand-panel-and-calibration-plan.md`.]**

## The brief (Eva, Dec 19)

Three x-height figures were in play: 0.76 (the catalogue), 0.89 (her independent pass: the median of per-instance letter
tops over a c e m n o r s u v w x z, n 24–50 a letter) and 0.97 (an earlier pass that pooled a line of repetitions and
took its maximum). She ruled 0.89 is the one to use — "x-height is the letter top, measured per instance" — and asked:

1. Which definition does the chooser's system fit use, and does it segment per instance?
2. The same for the catalogue, and its figure under the corrected definition.
3. Check her sanity values; where they disagree, say which is right and why.
4. If the definition changes anything the chooser displays or ranks, version-bump it.

No new features.

## Answers

**1. The chooser** (`systemOf` in hand-choose.js) reads `heightsOf(unit).top` on every instance the catalogue's
`instancesOf` hands it, and medians them over a c e m n o r s u v w x z. `instancesOf` cuts with the scoring's own
`segment`, and each letter cluster is its own instance, so a line of six a's is six. Nothing pools a line, and no height
it shows is a line's maximum. Gate S33 now holds this: 27 rows of six a's of different heights count 162, the x-height is
the per-instance median (1.006 against the fixture's 1.007), and the per-line maximum would read 1.134.

**2. The catalogue** reads the same thing, per instance, over the same letters (since Dec 18). On the Dec 18 export it is
**0.815 ruled x-heights (3.26 mm), n 555**. The 0.76 was its figure BEFORE Dec 18 — the median of each letter's high
turning points (`heightsOf().body`), not the median height of all ink. That quantity sits below the top on any letter with
several tops, and is still printed once, labelled, beside the letter top.

**The definition is the same in all three — the letter top, per instance. The difference is the zero.** `heightsOf().top`
is the highest ink above where the letter SITS (its resting turning points). Read from the RULED LINE instead, the same
tops on the same export are **0.924**, because her lowercase sits a median **0.09 x-height (0.36 mm) above the line**. Her
0.89 is a ruled-line figure: her per-letter numbers match the ruled-line column letter for letter (a 0.76 there, 0.76 hers;
m 1.06 and s 1.07 there, 1.04 hers), and nowhere near the from-where-it-sits column (a 0.65, m 0.96, s 0.95).

The 0.03 left between her 0.89 and this tree's 0.924 is NOT reconciled. One untested possibility: her ~3% over-split
makes fragments of letters, and a fragment is shorter than its letter, which pulls a median down.

**Which is right.** For the letterform — what the chooser holds a variant to and regularises it onto — the top above
where the letter sits (0.815) is right, and the float is its own fact. The float differs letter by letter (e 0.05, a 0.12,
o 0.15, w 0.20 above the line; capitals O 0.30, W 0.40), so a ruled-line reference would read a letter written higher
above the line as taller, and the chooser would shrink it to fit. The paper figure does not decide it: 0.89 × 4 = 3.56 mm
and 0.815 × 4 = 3.26 mm, and nothing here says whether the September sheets were measured from a printed line or from
her own writing's baseline.

**3. The sanity values**, against the Dec 18 run on her export (`docs/hand-measurement-check.md`, "Item 4"). The export
is not in the repository or this container, so nothing was re-run on it today.

| quantity | hers | this tree | verdict |
|---|---|---|---|
| instances | 2,201 (~3% over-split) | 2,132 repetitions (the segmentation; the export's own arrays agree) | agree within her over-split; 2,132 |
| x-height | 0.89, a 0.76 to m, s 1.04 | from the line 0.924 (a 0.76, m 1.06, s 1.07); from where it sits 0.815 (a 0.65, m 0.96) | hers is the ruled-line reading; 0.03 apart, not reconciled |
| ascenders | 2.21 ruled = 2.47× | from the line, per-letter medians 1.87 (f) to 2.40 (k), middle 2.22; from where they sit 2.12 = 2.60× | agree from the line. The ratio moves with the x-height it divides by |
| descenders | −1.26 ruled = 1.42× below | lowest ink below the line 0.88 (p) to 1.35 (q), middle 1.25; below where they sit 1.28 = 1.57× | agree from the line |
| capital D | +0.7°, n 26 | +0.5° per instance, +0.7° by length, n 26 | agree |
| capital I | +2.0°, n 24 | +4.9° per instance, +5.6° by length, n 24 | **disagree by about 3°, not reconciled.** Both read an upright I in a hand leaning 22–24°. Which is nearer the truth cannot be told without her export |

Her ascender and descender figures are also ruled-line readings, which fits the x-height finding: her pass measures
everything from the line, the catalogue from where each letter sits.

**4. No version bump.** Nothing the chooser fits or ranks moved: its x-height is the same number, read the same way. The
chooser's system line and the catalogue report now ALSO print the ruled-line reading and the float, labelled, so her own
run shows both. The fit, the ranking, the regularisation, `SCORING_VERSION` and every S7 pin are unchanged.

## The one question

Should the chooser hold letters to the top above the ruled line (0.92 on her export, so her 0.89 figure) instead of the top
above where each letter sits (0.815)? That would change the fit, the ranking and the regularised medians, so it would be a
version bump. My recommendation is no, for the reason under "Which is right".

## What changed

- hand-catalogue.js: per instance, the top from the ruled line, the lowest ink below it and where the letter sits
  (`lineTops`, `lineLows`, `floats`). Overall `xhLine`, `float`, `ascLine`, `descLine`, each with its n. One sentence in the
  report's heights section, so the page's "copy report" and `tools/hand-catalogue.mjs` print it word for word.
- hand-choose.js: `systemOf` adds `xhLine` and `float`. They are shown only, never fitted on.
- hand.js: the chooser's system line says "letter top above where each letter sits", then gives the ruled-line reading and
  the float.
- tools/verify-hand.mjs: S33 (four checks) and three mutants (`a-line-pooled-into-one-letter`,
  `the-line-reading-is-the-letter-top`, `the-chooser-reads-from-the-ruled-line`). In the mutant sweep a part that throws is
  now a failed check named after the part (`guarded`). Before, the line-pooling mutant broke S27's premises and aborted
  the sweep.

## Log

- Dec 19: built on `claude/clever-archimedes-dwdvp5`. `node tools/verify-hand.mjs --no-browser`: 355 / 0.
  `--checks=P32,P33`: 378 / 0. Negative control on the three new mutants plus the two neighbouring catalogue mutants:
  5 of 5 caught.
