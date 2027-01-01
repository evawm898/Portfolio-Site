# /hand — a letter read by its stem and from where it stands, and the letter list (Jan 1, 2027)

Resume point for a fresh session. Read this before touching `hand-stand.js`, `hand-index.js`, `drawnTo` / `readAgain` in `hand-choose.js`,
`hand-shear.js` or `tools/hand-target.mjs`.

## The brief (Eva, Jan 1, after looking at the slant pairs)

1. Slant from the stem only. S, Q, O, C, G are left at the lean she wrote. (She had a round letter's long axis checked as a stand-in: it follows
   width against height, not lean.)
2. Heights: fix the reading, recalculate from her original strokes. Say first what went wrong with a and m, and whether the dot is in i and j.
3. A small export: one row a letter, no strokes.
4. None of her picks may change.

## What was wrong with the heights

Measured on her file of Jan 1 (52 letters). Every stored height reproduces from the stored ink, so nothing else was at work.

- **The reader took the middle of a letter's low points for the place it stands** (`heightsOf`, made for letters written alone). A letter cut from a word has two
  more low points: its ends, where the joins were taken off, which hang in the air.
  - a ("David"): low points 0.14 (the bowl), 0.31 and 0.34 (the two ends). It took 0.31. Read 0.33 high; it is 0.50.
  - m ("time"): 0.28 and 0.41 (its feet), 0.48 and 0.48 (the ends). It took 0.44. Read 0.56; it is 0.72.
  - The error is about 0.17 whatever the letter's size, so the smallest letters came out worst. i, u, v, j, c, e had it too.
- **The letter was stretched about the ruled line and not put down on it.** One written 0.4 above the line (R, D, C) came out that much too high, times the scale.
- **The dot of i and j was not in the reading.** It was recognised and left out on both. It was in the STRETCH: 1.58 × 1.946 = 3.08 on the i, 1.97 × 1.136 = 2.23 on the
  j, to the digit. Two things were wrong there: the stem's scale (above), and a dot being stretched at all.
  - Apart from that, an i was held to 1.09, the middle of her i's written alone, where a j or a u is held to 0.90. Whether a dot drawn as a dash is behind that
    1.09 cannot be told from the file. The reader does count such a dash as part of the letter, and no longer does here.

## What it does now

- **`standingOf`**: from the lowest point the letter stands on to its highest ink. A letter that goes below the line stands where it turns near the line, or on the
  line. An end never counts while something is lower.
- **`stemOf`**: the first long, fairly straight stroke pulled down; on H, U and u the middle of both. None for `STEMLESS` (her five, and s o c e, round in the same way).
- **`drawnTo`**: put down on the baseline, scaled, turned. A dot is moved and never stretched: it keeps the gap she left. A letter with no stem is made larger or
  smaller in both directions alike, because stretching it upwards only would change its lean.
- **`readAgain`** runs when the chooser opens, once for each choice (`params.reading: 2`). It changes `params` and `median` only. The letter, example, word, date
  and ink stay as they are, to the byte. In the file it is a new revision with nothing added to the history.
- The scoring and the catalogue keep their own readers. Nothing in the scoring moved.

## What the slant targets rest on

- **Capitals, 18.9°:** the middle of 34 capitals she wrote alone, each read whole, curves and all. By the stem, the ten straight-stemmed capitals she chose
  (B D F H I J L P R T) run from 14° to 28°, middle 21.4°. Best number available, not a precise one.
- **Lowercase, 22.1°:** 784 letters written alone, also read whole. The 14 stemmed ones she chose run from 19° to 37°, middle 26.6°.
- So both targets may be a few degrees too upright. They were NOT changed: that is Eva's. The letter list carries each stem's lean, which will say.

## The letter list (`hand-index.js`)

Settings → Data → "export the letter list". `em-hand-letters` version 1: letter, word, place, class before (`entry`), class after (`exit`), clean or not, sheet, copy,
and the stem's lean (added so that the targets above can be checked). Under 60 characters a letter. `node tools/hand-target.mjs <list.json>` prints the slots.

## Left as they are, and known

- **Taking the join off a letter's end takes part of its last foot too** (`trimJoins`, 0.25 of stroke): on the test writing the last leg of a, m, n, h, l ends 0.13 to 0.19 higher
  than it was written, and in her stored a, m, i and h it visibly stops short of the line. This is the same cause as the ends that hung in the air.
  The whole letter is still in her browser. Restoring it changes the ink of a choice, so it is Eva's to say.
- A D's flourish counts as its height, so the D itself is smaller than her other capitals.
- Her a was written at 0.50 and is made 1.79 times as tall without being made wider.

## Checks

S51 (Node) and P50 (the page) in `tools/verify-hand.mjs`, with fifteen planted faults.
