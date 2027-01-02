# /hand — context classes from Eva's own letters (Dec 25)

**Superseded on Jan 2 by `docs/hand-context-in-words-plan.md`: the classes come from her words, never from letters written alone.**

Resume point for a fresh session. Branch `claude/pensive-cannon-cg9jnz`, PR base `main`. Follows `docs/hand-words-plan.md`.

## The brief (Eva, Dec 25)

1. `r` is a top exit: over 50 instances it ends 0.71 x-heights up, with v, w, o, b.
2. Derive the context classes from her data, exit HEIGHT and DIRECTION together, and the entry classes the same way. Report
   the classes and which letters moved.
3. Measure the exit from the last CONNECTING stroke: a crossbar or a dot is not one (t, i, j, x).
4. Re-run the set cover and say what is uncovered.

## What was built

| file | what changed |
|---|---|
| `hand-context.js` | new: the connecting strokes, exits and entries, the grouping, the report |
| `hand-coverage.js` | no letter lists any more: a cell is a letter × the exit class before × the ENTRY class after |
| `hand-choose.js` | the chooser's exit and entry are read from the connecting strokes too |
| `hand-capture.js` | an i's or j's dot is put back on its stem before reps are counted |
| `hand-words.js` | regenerated: thinned by actual neighbours, so it reaches every cell whatever the classes are |
| `/hand#/capture` | "How your letters join": the classes in force, their letters, what moved |

**It runs in her browser, on her isolated letters.** They are nowhere else, so the final classes are on her page, or from
`node tools/hand-words.mjs <export.json> --letters`. A browser with fewer than 20 of her letters groups exits by the heights in
her brief alone (no direction), and does not class entries.

## The method

- **Only isolated letters.** In a word a letter ends where the cutter cut it, so its exit there is the cutter's choice.
- **Connecting stroke.** i j: a stroke above the middle of the stem is the dot. t f: all but the tallest is the crossbar. x: the second
  diagonal is left out unless it ends low on the right, where a join begins. Capitals: a flat bar is left out.
- **Distance** between two letters: height and direction, each in units of her own rep-to-rep scatter.
- **Grouping:** Ward's method; 3 to 6 classes, whichever has the best silhouette; no class of one. The page prints the
  silhouettes, the letters that sit between two classes, and the letters whose forms leave or enter differently.
- **Capitals** take the exit class they are nearest.

## Found on the way

At a steep slant the dot of an i or j stands clear of its stem, and the segmentation counts it as a letter: six i's came back as
twelve. Fixed for the classes, the chooser and the rep counts. The catalogue reads its letters separately and still has it.

## What her figures give (heights alone)

| left at | letters | moved |
|---|---|---|
| 0.16 | a c d e h k l m n p q s u | p was descender; q, s were no exit |
| 0.45 | f y z | a new class: f was no exit, y descender, z baseline |
| 0.72 | b g o r v w | r was no exit, g was descender |

i j t x are not classed there. l sits between the first two. With nothing written: 228 cells, all uncovered, about 265 words
(it was 591 cells and 690 words). This count is a floor: entries are not told apart, and they will be on her page.

## Decisions made without a ruling

- At least 3 classes: 2 separate the heights slightly better (silhouette 0.69 against 0.64) but put f z y with o and b.
- A word list chosen under other classes is dropped and chosen again; what was written of it still counts.
- The cutter is unchanged: it already cut r's join across the top. It decides by what the ink does, not by these classes.
