# /hand: x and X, the letters whose strokes cross

Eva, Dec 31: nearly half the x's and a third of the X's are flagged, y somewhat; everything else is where she wants it. "An x's two strokes
both belong to the same letter, so the question is only where the letter starts and ends, not how to divide the crossing."
No figure of hers is in this file. Read `docs/hand-cut-3-plan.md` first for how a word is cut.

Branch `claude/confident-carson-ci0r4h`, PR base `main`.

## What was wrong

A word is read as one run of ink in pen order, and each letter as a run of heights and directions. An x breaks that twice:

- its second stroke starts again at the top and may be drawn down or up, or drawn first; the reading knew two orders of the lot;
- **it may be put in after the rest of the word**, like the crossbar of a t. Then the word's last stretch of ink is half an x, nothing lines up, and the
  WHOLE word is flagged, its other letters with it. Of the orders tried this was the worst by far for x and X alike.

Tried on x's drawn into real words of hers (she had written none in the file at hand): the old cutter, taught 28 x's of the same kind first,
flagged about half of the ones crossed late, the X's too; the new one 0 to 5 in 100 in every order.

## What it does now (`hand-cross.js`)

1. The crossing is looked for on the paper, before anything is read: two passes of the pen that meet, each going on to a tip above and a tip
   below, the two tips above apart and the two below apart. Order and direction do not matter. A loop fails (two of its tips are one), a
   bowl fails (one stroke touching itself), a t's bar fails (no tips). Two bows that touch back to back pass, if they are two strokes.
2. The x is the ink between those four tips. It has no learned shape and needs none.
3. A second stroke put in after other letters is taken out of the line of writing and given to the x (`cross: true` on its piece).
4. The other letters are laid along the rest as ever, and the cuts beside the x are placed by the same rule as every other cut, never inside an arm.
5. Where no crossing is found the word is read as before.

An x is flagged now only as `close` (its start or end could as well be elsewhere), or with its word when that fails.

## Nothing else moves

- Only a word with an x or X in it is cut again: such a word's `cutModels` ends in `/x1` (`CROSS_VERSION`). `CUT_VERSION` 3 and
  `MODEL_VERSION` 4 stand. Checked on her own words with no x: every record the same, byte for byte.
- Learning still reads an x the old way (`readWord` without `cross`), so no other letter's shape changes.
- A word she cut or accepted keeps her cuts. Its x is measured again, so a late second stroke counts in its width.

## y

Not touched. Hers is one stroke, and none of the ones at hand was flagged. The y's that are flagged are most likely the ones that share a word with an x
(`proxy`): a word that fails flags all its letters. To be confirmed on her new words.

## The scale (Dec 31)

The correction of the older inner-screen sheets stands (`docs/hand-capitals-and-scale-plan.md`): she measured the two groups, and they differ, where writing to
the size of the lines would have made them equal. They differ by more than the scale explains: **her letter size moves by a few per cent from one sitting to
another.** So a difference in height of that size between two forms of a letter says nothing by itself, when they were written on different days.

## Checks

S47 (`tools/verify-hand.mjs`): ten orders of x and X inside words whose other letters were learned without one; nine planted faults.

## Status

- [x] built, gate, docs
- [ ] the flagged share of x, X and y on her own words: needs her new export, or the "flagged" column on `/hand#/capture`
