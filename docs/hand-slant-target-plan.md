# /hand — the slant her letters are turned to, from stems only (Jan 1, 2027)

Resume point for a fresh session. Read this before touching `hand-slant.js`, `stemOf` / `STEM_DEFS` / `IN_USE` in `hand-stand.js`, or `slantRead`.

## The brief (Eva, Jan 1)

- The targets in use (22.07 lowercase from 784 letters, 18.89 capitals from 34) were read from whole letters, curves and all, while each letter's own lean is now its stem's.
  Two measurements, so a letter that leans as she writes it was still turned.
- Work both out again from stems, over the whole corpus. A letter that cannot be measured does not vote: the round ones, the diagonals.
- Fix the stem detector both ways. Show what all 52 would be turned by. **Apply nothing until she says.** Do not turn k K M N y Y yet.
- Name the way the slant was measured, so a later change cannot silently undo this.

## What is built

- **`slantTargets`**: every stem in her words (clean cuts only) and in letters written alone, each letter once. A sheet of words counts by its cut letters and not again as
  letters alone. Gives the middle, how many, the middle half, eight in ten, each letter's own middle, and the middle with each letter counted once.
- **Who votes**: everything but S Q O C G s o c e g and v w x y z A M N V W X Y Z. k and K vote: their stems are real. Checked on test writing of a known slant: a stem is read
  within about a degree; a v is 18 off, a w 12, an N 22, an X 22.
- **The detector, `stem-2`** (`stem-1` is what her choices are read by today, and keeps its answers):
  - o and s were already out of it; g is now too.
  - k and K were always read by it. What left them out was `DIAGONAL`, the older list.
  - In an a, d or q it could take the near side of the bowl for the stem. It no longer looks there.
  - Her chosen r (Peter) and E (Eva) have no straight stem: a shoulder and a curve, and two bowls. An r or E that has one is read and votes.
- **`wouldTurn`**: per choice, its stem, its turn today and its turn under the new slant. The six she is holding (`HELD`) are shown and marked.
- **The stamp**: a target carries `def`; `turnTo` gives nothing unless the letter was read by the same `def`. The file's `system.slantRead` says how the target and the letters
  were measured (today `whole-1` and `stem-1`: the fault, said out loud). The letter list has `leanRead`. S53 pins what each id reads; changing what is read means a new id.
- Shown at the top of `#/picks` and in its "copy as text", and by `node tools/hand-target.mjs <file>`.

## What is not known yet

Her writing is in her browser, so the real targets are read there. From the 52 choices alone (14 and 12 stems, an estimate): about 27 lowercase and 22 capitals.
Her stems spread widely (19 to 37 among the small letters she chose), so about half the letters turn one way and half the other whatever the target is: with that
estimate 14 of 24 would turn less and 10 more, and the middle turn stays about 4.5 degrees.

**[Later on Jan 1: her browser gave 27.7 for the small letters, and she saw that it is the middle of two groups, 31 and 24. `docs/hand-two-slants-plan.md`:
whether that gap is hers or the reading's, and both targets. Read it before applying anything here.]**

## To apply it, once she has said yes

`IN_USE` becomes `{ target: 'stem-2', letters: 'stem-2' }`; `slantTarget` gives the new figures, `slantRead` with them; `READING` goes up by one so that every choice is read
again; the letters she says yes to come off the never-turn rule in `readAgain`, `regularise` and `measureVariant` (not off `DIAGONAL`, which the catalogue uses); g is
made larger in both directions like the other letters with no stem (`drawnTo` reads `STEMLESS`). Nothing else holds the old figures.
