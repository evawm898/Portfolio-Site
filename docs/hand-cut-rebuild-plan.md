# /hand — cutting words into letters, rebuilt (Dec 27)

**SUPERSEDED by `docs/hand-cut-3-plan.md` (Dec 30)**: templates from letters written alone failed on her joined words. Only the last
section (off the page's thread) still holds.

Resume point for a fresh session. Branch `claude/confident-carson-ci0r4h`, PR base `main`.
Supersedes "Where the cut goes" in `docs/hand-words-plan.md`.

## The brief (Eva, Dec 27)

Version 1 split a word by its shape alone (downstrokes, heights, widths). On her own words it flagged most letters and gave
some of them impossible widths, while the letter ORDER was always right. So:

- a. Line each word's ink up with its known letters, using her own isolated letters as templates. Shape evidence is evidence only.
- b. A pen lift is ground truth.
- c. A width that letter never has is a failed alignment: the whole repetition is flagged, and no letter is emitted from it.
- d. Report per letter: how many, median width, spread, share flagged, beside the same letter written alone.
- e. She is never asked to write with gaps.

## Files

| file | what it owns |
|---|---|
| `hand-templates.js` | her letters written alone, as templates. The first 40 instances of a letter, 5 of them kept as templates, so later practice never re-cuts old words |
| `hand-align.js` | the alignment: one pass over a repetition that picks the cheapest way for the word's letters, in order, to cover its ink |
| `hand-cut.js` | dots and crossbars, the size and height the word was written at, where exactly each cut falls, the flags, the report. `CUT_VERSION = 2` |

## How it works

1. Dots and crossbars are set aside and handed to the letter they sit on. Everything else is one track of points.
2. For every letter in turn, a run of the track is compared with that letter's templates by dynamic time warping (height and
   direction of the pen). A run outside the widths she writes that letter in is not considered at all.
3. A lift inside a letter that has none, or a letter boundary with no lift where there is one nearby, costs.
4. The word's own size and height on the line are fitted first: her letters alone were written on another screen.
5. The cut inside each join: her baseline crossing, or the lowest point; for joins across the top (out of o v w b r), the dip.

**Flags.** `failed` (the whole repetition: no pieces, no widths), `close`, `unlike`, `passed` (a downstroke hidden in a join, so a
letter was skipped), `unknown` (never written alone), `order`, `shared`. A flagged letter is never counted or shown.

**Words cut by version 1 are cut again by the page** the next time home, capture or the chooser opens, and the new cut is stored. The ink
is not touched.

## What was measured, and on what

**None of it is Eva's writing.** Her Dec 27 export was not available to the session that built this.

- The gate's drawn joined words (776 letters): 0 flagged and 0 cut in the wrong place clean; with noise about 2 % flagged, 0 wrong.
- 13 realistic synthetic hands (not in the repository), known letters:

| hands | version 2 flagged | kept but wrong |
|---|---|---|
| 4 (1,592 letters) | 5.3 % | 2.1 % |
| 3 (1,194) | 5.6 % | 2.5 % |
| 3 (1,194), one of them fully cursive | 21.9 % | 6.6 % |
| 3 (1,194) | 9.5 % | 2.3 % |

- Version 1 on the same hands: 20.5 % flagged over all of them.
- 17 to 36 ms a word.

"Kept but wrong" is an upper bound: the reference cuts are themselves out by up to a letter's edge in places.

## Known limits

- A letter whose neighbours can absorb it may be misread without a flag: "minimum" written with one i missing, "wool" as "wood".
- Hands that never lift inside a word are flagged about three to four times as often.
- A letter never written alone cannot be checked; it is flagged `unknown`.

## Reading her result

- On the page: `/hand#/capture`. The line under the heading gives the flagged share; "Each letter cut out of your words, beside the same
  letter written alone" opens the table. A ratio near 1 is a good cut.
- From a file: `node tools/hand-words.mjs <export.json> --cuts` (several files may be given; her isolated letters may be in another one).

## Decisions made without a ruling

- 40 instances and 5 templates a letter.
- A failed repetition emits glyph records with no pieces, so the count of letters written stays honest.
- The width limits come from each letter's own spread, not one figure for all.

## Status

- [x] the three modules, the page, the exports, the tool
- [x] gate: S36 rewritten, P14 extended, 15 mutants
- [ ] her Dec 27 export re-run, the flagged share reported before any more capture is asked for

## Off the page's thread (Dec 28)

Eva, the day after the rebuild: "It doesn't seem like the app is responding to the pencil?"

- **What happened.** The rebuilt cutter ran on the page's own thread, and the first open after the deploy re-cut every
  word she had. Reproduced with 1,344 isolated letters and 24 words in Chromium: the first stroke on a drill waited
  4.5 s, and the page stalled for up to 1.8 s at a time for about ten seconds after. Saving a word froze it again.
- **Why it was missed.** The cost was measured per repetition, on small libraries. A stored word is four or five of
  them, and `setTimeout(0)` between words lets the pencil in only between words.
- **What it is now.** `hand-recut.js` does the cutting in a worker, reading and writing storage itself. The same run:
  0.11 s to the first stroke, no stall over 150 ms. Home, the drills and saving a word never wait for a cut. The capture
  page shows its progress; the chooser waits; an export waits 3 s at most and then takes the words as stored.
- **Where no worker runs** the page does it, a word at a time, only when the pen has rested for 2 s.
- **Gate**: P38 (a library of a real size, a pen landing as the page opens, with and without a worker), mutants
  `words-are-cut-on-the-page` and `no-worker-and-no-waiting`. **Never call `withCuts` or `templatesOf` from hand.js.**
