# M6 Layout: notes

Files: `draper/nest.js` (pure), `draper/page-layout.js` (the "layout" tab), one line in `draper/panels.js`,
`tools/draper/checks/nest.mjs` (L1–L32), `tools/draper/e2e/nest.mjs` (EL1–EL8). The cloth on hand is kept in the project as
`stock[role]`.

## The heuristic

- Each piece is laid by its cutting line (`cutLine`), turned the least that puts its grainline along the length (`turn`).
  Allowed: 0°; 180° when the cloth has no nap; 90°/270° when `crosswise_ok` and no nap.
- Two ways of laying are tried (unless one is asked for) and the shorter kept: **open** (single layer; a fold piece opened out
  with `unfolded`; a mirrored pair as one face up and one turned over) and **folded lengthwise** (x from the selvedges at 0 to
  the fold at width / 2; a fold piece with its fold edge exactly on the fold; a pair as one shape through two layers).
- Placement is bottom-left on a 0.5 cm raster of the true outlines grown by half the gap (+0.6 mm), so shapes interlock.
  Four orders are tried (area, length, width, fold pieces first). Each piece goes where it adds least length, then lowest, then
  nearest the selvedge. The raster only finds places; the outlines reported are exact transforms of the cutting line.
- The checks test overlap, the 0.5 cm gap, the cloth's edges, grain and the fold on the placed outlines with their own geometry.

## Limits

- Not an optimal nester. Positions are on a 0.5 cm grid, so a tight row can come out up to 0.5 cm longer than by hand
  (L3, L5: 101 against 100.5 cm; 81 against 80.5). No sliding after placing, no pairing of pieces head to tail by design.
- On the cases tried it was level with or a little better than a row-by-row hand layout: Demo A main 86.5 cm against 88 cm.
  A careful hand layout that tucks facings into armholes could save a few cm more; expect it within about 5 %.
- Folded cloth cannot give two pieces "the same way round" unless the piece is symmetric; then only the open layout is used.
  An odd count on folded cloth leaves one spare, and it says so.
- A piece cut on the fold has its cutting line clipped at the fold line (`foldCut`): `cutLine` lets the neck allowance stand
  0.65 mm past the centre front on the demo front.
- With nap, "up" is the piece as drafted (top of the garment at the top of the drawing). A piece drafted sideways with a
  crosswise grain (the cuff) is turned +90°.
- A piece too wide for the cloth is named and not drawn. Nap + crosswise is never tried.
- `suggest`: taking a piece off the fold and gathering less have no step, so they are text only (tried on a copy). Splits and
  hem allowances come with steps; "across the cloth" and "the other layout" change the stock.

## Demo A (drafted from demo-a-steps.txt), all cloths ASSUMED 140 cm wide, no nap, 1 cm selvedge, 0.5 cm gap

| Cloth | Pieces | Needs | Laid | Cloth used |
|---|---|---|---|---|
| main (crepe) | front, back x2, cuff x2, peplum front, peplum back x2, front facing, back facing x2 | 86.5 cm of 230 | open | 63 % |
| overlay (lace) | front, back x2, peplum front, peplum back x2 | 68 cm | open | 71 % |
| other (chiffon) | sleeve x2 | 59 cm | folded | 49 % |

All three in about 65 ms in Node; 15 rectangles cut twice in about 330 ms. Main folded lengthwise: 89 cm; 110 wide with nap: 94 cm.
Overflow: 60 cm wide: the peplum front (70 cm opened out) does not go on; "cut across the cloth" fits when laid again (174 cm
of 200), so does a centre seam in the peplum front. 90 x 80: 35 cm short; buying 40 cm fits; gathering 1.8 → 1.5 saves 5 cm.
The brief's example 110 x 150 fits (94 cm), so the checks use 60 x 200 and 90 x 80.

## Seen working

`verify-mega --only=nest` 30 passed; `e2e-mega --only=nest` 18 passed at 382 x 618 and 626 x 890; screenshots looked at: the fit,
the too-narrow case, the too-short case (plum past the end line), after "apply"; `verify-draper --no-browser` green.

## Decisions for Eva

1. Lace and chiffon were taken as 140 cm wide with no one-way pattern. Lace with a scalloped edge or a one-way motif needs "one way only" ticked.
2. With nap, pieces are never cut crosswise, even if allowed.
3. Fixes are offered when they save at least 1 cm; those that are not enough alone are shown and marked. "Buy more" rounds up to 10 cm.
4. A seam is never offered in a sleeve or a facing (a facing is "pieced" instead); the new centre seam is taken as 1.5 cm.
5. "Gather less" always tries 1.5 to 1.
6. Not drawn or handled: crosswise fold, partial fold, directional lace borders, matching stripes or motifs.
