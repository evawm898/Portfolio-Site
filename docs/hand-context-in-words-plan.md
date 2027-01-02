# /hand — the context classes, from letters in words (Jan 2)

Resume point for a fresh session. Branch `claude/vibrant-carson-86hpjd`, PR base `main`. Replaces the method of
`docs/hand-context-classes-plan.md`; the slots and the picks are as `docs/hand-slots-plan.md` left them.

## The brief (Eva, Jan 2)

1. Only the letter BEFORE was classed. Of her exported letters, 5196 had "any" for the letter after and the rest "end".
2. 1565 (23 in 100) stood beside a letter with no class at all: i, t, x, j and every capital.
3. Do not have her write letters alone. Derive the classes from the glyph records of her words.
4. Report, for small t f r s, the cells (before by after) that occur and how many clean examples each holds.
5. No pick changes.

## What was wrong

Her browser holds fewer than 20 usable letters written alone (most of the a to j sheets hold other letters), so the page had
fallen back to the table of 22 exit heights typed in on Dec 25. That table has no i j t x, no capitals and no entries: the
"any", the "none" and the class of every exit in her list came from it, not from her isolated letters.

## The method (`hand-context.js`)

- **Where two letters meet is one point.** hand-cut.js stores the same place and direction as the exit of one glyph and the entry
  of the next. So the stored entry height is the letter before's: on test words every letter is "entered" at 0.04 to 0.05 after a
  letter joined from the baseline. It cannot class the letter after.
- **Left at**: the height of that point above where the word rests, and the direction through it.
- **Climbs to**: the glyph's own ink after the point: how high the pen goes before it first turns down, and the way it sets off. On test
  words 1.8 to 1.9 for b f h k l, 1.5 for t, 0.92 for the small letters, the same after an o as after an e. In the 52 letters
  she has chosen: b 1.94, h 2.06, k 2.10, l 1.74, t 2.18, the small ones 0.64 to 1.19.
- The direction in is read only from joins that come up from the baseline: out of an o every letter is entered level.
- A join may sag before it climbs (`SAG`); the pen has turned once it is 0.12 under its highest (`TURNED`).
- **Each different neighbour counts once** in a letter's figure.
- **A lift**: letters the pen is lifted after more often than not are a class of their own.
- Clean cuts only. Lowercase letters with 3 examples make the classes; capitals and rarer letters take the nearest and are named.
- Grouping as before (Ward, best silhouette), 2 to 6 classes. The table keeps its 3, and stands in only under 20 letters.

## What else changed

- `hand-index.js`: two columns, `into` and `left`, so the grouping can be checked from the small file. Under 110 characters a letter.
- `/hand#/picks` and "copy as text": the cells of t f r s as a table first, then how the letters are grouped and how many clean letters
  still stand beside one with no class. `node tools/hand-target.mjs <file>` prints the same.
- A word list half written is no longer dropped when the classes shift: they come from her words now, and move as she writes.
- More cells exist, because the letter after counts: the capture page will say more are uncovered than before.

## Known limits

- A slot is named by its neighbours' letters. If a letter changes class, a form given to that slot is kept and listed as chosen for
  neighbours not grouped this way now; it is not moved to the new slot. No letter's main form is touched.
- How high the pen climbs cannot tell letters of one height apart; the direction in can, and the number of classes is what her
  writing separates.

## Status

- [x] classes, list, table, tool, docs
- [x] gate: S39 rewritten on words with the fixture's own account of each join, S51, P14, P50; nine planted faults
- [ ] her figures: from `/hand#/picks`, "copy as text", once live
