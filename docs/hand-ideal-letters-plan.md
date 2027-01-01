# /hand: choosing one letter as the ideal

Eva, Dec 31, after choosing some letters: the groups did not show the variety there is; she wants to take the one letter
that is her ideal, within the movement already chosen; and some letters look too much like others. Her a and u, when the
top of the a is not joined; and an a whose first loop is too loopy, which then reads as an e beside an i.

No figure and no letter of hers is in this file: what was measured is in the report to her.

## What was wrong

- The chooser laid a letter out in two groups at most and drew eight words, the newest. The odd ones and the best ones
  were mostly never on the page.
- A choice was a group's average. There was no way to say "this one".
- Distinctness was one number for a whole group, by a shape measure that ignores size and the order of the ink. It could
  not say of one letter that its top is open.

## What the page does now (`hand-ideal.js`, `#/choose`)

1. **The kinds.** Up to 150 of the letter, evenly over everything she has written, not the newest. Twelve are drawn, as
   unlike each other as they get (`kindsOf`), each the middle one of the letters nearest to it, with how many it stands for.
   All at one scale, the joins faint, about as thick as her pen. The clear ones are shown first; "every kind" shows the rest.
2. **More like this** (`likeThis`): the twelve nearest to the one she points at.
3. **What it could be read as** (`readingOf`), said under each:
   - by its rings and its top (`doubtsOf`), on the ink set upright: is there a gap at the top deeper than 0.25 of an
     x-height; does the bowl close; is there a loop where none belongs (one size of loop
     for every letter: what makes an e an e is a loop on a u or an i too, however narrow). a d g o q must close; u and y must be open; e must
     have a loop; i and c must not. An a with a gap after a small closed loop is "ei".
   - by nearness to her own other letters (`nearestTo`), and only to those a letter is mistaken for in joined writing
     (`MISREAD`). Compared with words from other sheets, the same number of each letter; under six of them nothing is said.
4. **The one she points at** is drawn in its word and beside the letters it could be read as: the one she chose, or her
   usual one. If it is nearer to a letter she has already chosen than three in four pairs of its own kind are to each
   other, that is said (`chosenAlike`).
5. **Make this my a.** The choice holds that letter: which one, its word, its ink as written (`ink`), and the same ink on
   her slant and height (`median`, as before). `source: 'one'`. Taking another on the same day replaces it, and the file
   keeps the one before in its history.

A letter chosen as a group before this keeps its choice. The page lists those, and opens each on the group she took.

**Only one letter taken counts as decided (Jan 1, 2027).** The page had counted a group's average too, and said "every letter
decided" with the whole lowercase still averages, which are nobody's letters: an average of several u's has a bump none of them
has. `chooserProgress` counts `source: 'one'` alone; a group is said as "chosen only as a group so far", on home, in the list and
beside its family. Under a letter just taken is the next one left, in the chooser's order from there on, and it opens where
the letter is chosen. A letter passed over does not come straight back. Nothing stored changes.
The groups and their measurements stay below, unchanged.

## Limits

- A most usual letter can be a doubtful one, so "clear" is never read off how usual it is.
- The bars were set by eye on sheets of her letters. They are where a reader starts to hesitate, not a measurement of one.
- Letters whose trouble is neither a ring nor the top (n, m, r, s, t, h, b, k, v, w) have nearness only.
- Nothing is changed in the ink, and nothing is chosen for her.

## Checks

S48 (Node) and P42 (the page), with planted faults for each.
