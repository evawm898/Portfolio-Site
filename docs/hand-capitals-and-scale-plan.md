# /hand: capitals, one scale, and every letter open

Eva, Dec 30, with her words written (all 26 small letters and all 26 capitals): three things, then she chooses.
No figure of hers is in this file; what was measured on her writing is in the report to her.

## 1. Three words for x

Every x she had written came after a letter left at the baseline. `box`, `proxy`, `oxide` put an o before it, which is left at
the top. They join the words asked for by name (`ASKED_WORDS`). Words she asks for are a list of their own, however short:
`nextWords` no longer fills the list up with contexts while any of them is unwritten.

## 2. Learning again, and why the capitals were flagged

**The learning was never told what a capital looks like.** `hand-skeleton.js` had a starting shape for every small letter, for A and for J. The
other 24 were read as "any ink of about a letter's length" that is never lifted in, so at the first lift inside an E or an H
the letter was taken to be over, its other strokes went to the next letter, the word failed, and what was learned from it was
wrong. Taking A's and J's shapes away as a test broke nearly every word with an A or a J in it, on her own ink.

- Every capital now has starting shapes: the few orders a hand commonly draws it in (stem first, arms first, in one go, back up the
  stem). They are plain letters, not hers. Learning moves them to hers and drops the ones she does not use.
- In a word that also holds an i, j, t or f, bars are set aside as dots and crossbars before the reading. An F or a T lost its arms that way in
  "Fine" and "Time" but not in "From", and was learned as a bare stem. The middle arm of the E in "Enter" went to
  the t, without a flag. A bar that starts at a first capital's own first stroke now stays in the body in every
  word (`ofCapital`, hand-read.js). Letting the reading choose between the two was tried: setting a bar aside is the cheaper reading
  whether or not it is right.
- `MODEL_VERSION` 4: every library is learned again, from all of its words, the next time the page opens.
- After that, letters are learned again whenever there is a word they were not learned from, once no list is being written
  (`beingWritten`, hand-recut.js). While one is, only when a letter has grown by half, as before: a relearning cuts every word again.
  A list left for twelve hours is not being written.

**The flagged share is mostly about which words she has checked.** A word she accepts or corrects is never flagged again. A share taken over
checked and unchecked words together goes up whenever new words are added, before anything is wrong with them.

## 3. Two scales

Before the inner screen was measured its lines were drawn by the outer one's px per mm. What the chooser compares:

| | free of the scale? |
|---|---|
| the groups of a letter that may be several forms, the nearest other letter, scatter | yes: shapes are brought to one size first |
| slant, lifts, direction of the joins | yes |
| height, depth, width, the fit to her system, the drawings side by side, the regularised letter and so the spec | **no**: in x-heights of the ruling, and the ruling was drawn by the scale |

So every unit the chooser measures is brought to the true scale of its screen first, by the stamp on its sheet (`toTrueScale` in
hand-device.js, `onScale` / `glyphsOnScale` in hand-choose.js): her words, the letters written alone, the pairs, and the letters her
system is read from. A sheet measured when it was written stays as it is; the page says how many were brought over, and by how much.
Nothing stored changes, and nothing is written into the ink.

**Confirmed by Eva, Dec 31** (`docs/hand-crossing-letters-plan.md`): the two groups do differ in height, so the correction stays.

The scale assumes she writes her own size rather than the size of the lines. If she fills the lines, the older letters were right as they were
and are now read that few per cent small. The two groups' heights on the page would show it.

## 4. Every letter is open

`chooserProgress`: `ready` (12 clean examples or more), `thin` (fewer), `waiting` (none in a clean cut word). Ready ones come first, by stroke family;
a thin one says how many it has and can be chosen.

## Checks

S46 (Node): capitals drawn in the fixture's own shapes before joined words, cut at the lift, none of their bars set aside; learned from everything; the same ink
ruled by two scales measured alike. P41: the page brings the old sheets over and says so. S34, S45, P34, P40 and P41 for the words and the chooser. A planted fault for each.

## Known limits

- The starting shapes were tried on real capitals A to H and J only (from the sheets that hold them), set before the rest of real words. K to Z were
  tried on drawn ones or not at all.
- A capital joined to the next letter without a lift is cut like any join; none was available to test on.
