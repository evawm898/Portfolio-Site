# /hand — cutting words into letters, version 3 (Dec 30)

Resume point for a fresh session. Branch `claude/confident-carson-ci0r4h`, PR base `main`.
Supersedes `docs/hand-cut-rebuild-plan.md` (version 2), except its last section: the cutting still runs off the page's thread.

## The brief (Eva, Dec 30)

Version 2 failed on nearly every letter of her real words. The rejection was right; the alignment under it was not. So:

1. Pen lifts first, and say how many boundaries they settle alone.
2. Templates from her words, not from isolated letters: cut, learn from what was cut, cut again; the flagged share after each pass.
3. **Correcting by hand is the primary path.** A cut is a POINT ALONG A STROKE, an index into its samples in pen order, never a line
   through the word. One written word large; marks on the ink that slide along the pen's path and never leave it; a lift is
   shown and not asked about; tapping a whole stroke (a crossbar, a dot) gives it to a letter; one tap accepts a word; each
   letter's shape shown while a cut moves; every correction is kept as the truth and feeds the templates.
4. Per letter: n, median width, spread, share flagged, beside the same letter written alone.
5. She is never asked to write with gaps.
6. Twelve words first, for j q x z f k. Measure the inner screen before a capture session.

## Why version 2 failed: three causes, only one of them in the brief

- **Two or three written words were taken for one.** The scoring engine's splitter compares the gaps on a line with each other.
  A hand that joins its letters has no gaps inside a word, so neighbouring words were fused and asked to be one.
- **The isolated letters were not the letters they were filed as.** Most sheets asked for as "lowercase a … j" on Dec 24 hold
  capitals, or the letters A, B, C: the form labels of the day read as the thing to write. The labels were fixed that day;
  the sheets were already written. (Her exit heights, `HER_EXITS`, come from other sheets and stand.)
- **Many pen samples are recorded twice.** Her phone hands over the same group of coalesced events more than once: same place,
  same millisecond. On paper it cannot be seen. Along the ink it is a pen that jumps back.

## Files

| file | what it owns |
|---|---|
| `hand-read.js` | which ink is one written word (`wordReps`); her corrections as stored (`sp.cuts`); dots and bars; laying a word's letters along its ink (`readWord`); the one point of a join (`cutPoint`) |
| `hand-align.js` | the alignment: a letter is a run of states (height and direction), a word is its letters' states in order |
| `hand-skeleton.js` | plain letter shapes, only to start from |
| `hand-models.js` | her letters, learned from her words: read, learn, read again (`PASSES` = 2). `MODEL_VERSION` 3 |
| `hand-cut.js` | the glyph records, the flags, the report. `CUT_VERSION` 3 |
| `hand-fix.js` | a word being put right: moving a cut, giving a stroke away (pure) |
| `hand-check.js` | the view, `/hand#/cuts` |
| `hand-alone.js` | her letters written alone, only for the comparison |
| `hand-recut.js` | learning and cutting in a worker |

`hand-templates.js` is gone.

## How it works

1. A page of a word is split into written words by clear paper: under 1 x-height never parts two, over 1.6 always does, and between
   the two the pieces must each be a fair share of a whole word.
2. Dots and crossbars are set aside. The rest is one track in pen order. A cut at a lift costs nothing; a lift inside a letter that has none
   costs.
3. The first reading uses the plain shapes. Each letter is then learned from the ink it was given, the odd ones out left aside, and every
   word is read again with that. More passes did not help. At most 8 written copies of a word teach, so a much-practised one does not
   become the alphabet. A word she has cut herself always teaches, and counts four times.
4. The cut in each join: where it comes up through the line the word rests on, or its lowest point; across the top, the dip.
5. Models lie on a fixed grid, so the phone and Node learn the same letters to the last figure (P39 compares their keys).

**Flags.** `failed` (the whole written word), `close`, `unlike`, `lifted`, `unknown` (never seen in a word), `shared`, `out` (she left it out).

**Corrections**, on the specimen: `cuts: [{ strokes, at: [[stroke, sample], …], own: [[stroke, letter], …], when }]`, or `{ strokes, out:
true, when }`. `at` is where each letter after the first begins; sample 0 of a stroke is a lift. A corrected word is cut there and nowhere else,
by any later version, and is never flagged. They are exported.

**Accepting is correcting with nothing changed**: a word she says is right teaches as much as one she moved.

## Correcting (`/hand#/cuts`)

Start opens the first written word she has not seen, the most doubtful words first. Drag a round mark: it slides to the nearest sample
within reach along the ink, between its neighbours, and going up a stem and back down it goes on to the second strand. Lifts are two small
squares and are passed over. Tap a stroke, then a letter, to give it away. "This one is right" saves and goes to the next. A word's own
page shows every copy, small, with one tap for all of them. Keys: Tab chooses, arrows move, Enter saves, Escape goes back. The letters are learned
again when she leaves.

## Measuring the screen

"start" on the capture page goes to the ruler first while the screen in use was never measured, then to the first word. "write without
measuring" is one tap and holds for the sitting. Ink is stored in pixels, so **one measurement also gives everything already written on that
screen its true scale** (`scale.later: true`, with the one it was ruled by as `writtenAt`).

## What was measured

On the gate's drawn joined words, learned from joined words only: no kept cut off its join, about 5 % flagged. Letters learned from half of the words
and used on the other half cut them in the same places. Her own figures went to her, not in here.

## Decisions made without a ruling

- Repeated samples are dropped from WORDS only, when a word is stored or read, and counted (`repeats`). The scoring engine still reads
  every sample of a drill, and capture still records them. **Eva's to rule**: dropping them there too would move drill scores, so it is a
  scoring version.
- The scoring's splitter is untouched: it is pinned by the scores. Joined words in DRILLS may still be fused there.
- An isolated letter that does not look like that letter in her words is counted ("like it") and left out of the comparison.
- The twelve words come before any list already chosen.
- An accepted word counts four times a word the page cut.

## Known limits

- With no correction at all the page cannot tell a letter it always cuts a little wrong from one she writes that way. Accepting or
  correcting a few copies of each letter is what settles it.
- Lifts settle few boundaries in a hand that joins nearly everything.

## Status

- [x] modules, view, capture, export, tool (`node tools/hand-words.mjs <export> --passes --cuts`)
- [x] gate: S36 rewritten, S41 and P39 new, S35 / P14 / P33 / P38 updated, 31 mutants. A mutant now runs only the parts it names
- [x] Eva: the repeated samples in drills — dropped, `docs/hand-samples-and-sheets-plan.md`
