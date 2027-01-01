# /hand — a letter read by its stem and from where it stands, and the letter list (Jan 1, 2027)

Resume point for a fresh session. Read this before touching `hand-stand.js`, `hand-foot.js`, `hand-index.js`, `drawnTo` / `readAgain` in `hand-choose.js`,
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
- So both targets are too upright. Eva ruled the same day that they are wrong: worked out again from stems in `hand-slant.js`, shown and not yet applied. See `docs/hand-slant-target-plan.md`.

## The last foot put back (`hand-foot.js`, Eva, later on Jan 1)

- **What was lost.** A letter is cut from the next where the join is lowest (`cutPoint`). In an a, m, i or h that is the bottom of its last leg. `trimJoins` then takes another
  0.25 off the end as the next letter's doing, and that quarter was the leg's own foot: 0.16 in the middle on the test writing.
- **What comes back** is her own ink from there to where the pen turns at the bottom (`turnAt`: it goes down by less than 20 degrees over the next 0.05). Her rule: nothing of the
  stroke that goes on to the next letter, or letters would overlap when set as words. Never past the cut either; where the cut is above the bottom, it says so.
- **j has nothing missing.** It was left off on the way out of its tail, so only the join was taken. Its 2.23 was its dot, stretched; with the height fix the letter stands 0.90
  high and the dot 1.96, against an ascender line of 1.94.
- **It happens in her browser**, when the chooser or `#/picks` opens, since the words are only there. The ink is found by comparing every point of it, at the scale of today or the one
  it was stored at. A choice whose word is not there is left for the next time, and `#/picks` names it.
- **The choice does not change**: letter, example, word, place, date and every point it held stay. `foot` on the entry says how many points were added and how it was read before,
  so it can be shown and taken off again. In the file: one new revision, nothing in the history.
- It is read again with its foot, so height and turn move a little. An a chosen with its last leg cut short had no stem long enough to read and was not turned; with its foot
  it may have one, and then it is turned like the others.

## All 52 at once (Eva, later still on Jan 1: "stop handling these one at a time")

- **Ending with the pen going down** (`clippedOf`, `endsFalling`): 13 in her file of Jan 1. a f h i m u lost a foot, and get it back. d and s are the last of their word, so
  nothing was taken. v, w, T and Q come down into the next letter: a join's dip, not a foot, and not put back. S ends with its own stroke. `#/picks` says for
  each, from the word itself, how much further down the pen went and how it goes on.
- **Stems** (`stemRows`). 25 are turned, 27 are not:
  - 15 are on `DIAGONAL` (v w x y z k, A K M N V W X Y Z), the list of Dec 18 of letters whose slant is not to be trusted. **A stem is read in all 15, and the list
    overrides it.** k: 1.66 long where 1.01 is asked, bent 0.04 where 0.16 is let through. So it is neither threshold.
  - 9 are round (S Q O C G s o c e). 3 have none found: a, r, E.
  - a is the only one that its foot can move: it needs about 0.19 of it.
  - Her r and E have no stem: the r is a shoulder and a curve, the E two bowls. Thresholds loose enough to catch them (length 0.35, share 0.35, bend 0.2) also read the side of
    the a's bowl as a stem, at 39 degrees.
- **Put to her, not done:** k, K, M and N off the list for turning only (-14, -20, -12, -22 degrees). y and Y could go either way (-17, -10). The list must stay as
  it is for the catalogue and for what the slant targets are measured from.

## The letter list (`hand-index.js`)

Settings → Data → "export the letter list". `em-hand-letters` version 1: letter, word, place, class before (`entry`), class after (`exit`), clean or not, sheet, copy,
and the stem's lean (added so that the targets above can be checked). Under 60 characters a letter. `node tools/hand-target.mjs <list.json>` prints the slots.

## Left as they are, and known

- A letter in `#/choose` is still drawn, compared and grouped without its foot; the foot is added when it is taken. So no example changes its place there.
- A D's flourish counts as its height, so the D itself is smaller than her other capitals.
- Her a was written at 0.50 and is made 1.79 times as tall without being made wider.

## Checks

S51, S52 (Node) and P50 (the page) in `tools/verify-hand.mjs`, with twenty-nine planted faults.
