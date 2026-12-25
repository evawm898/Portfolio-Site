# M3: the fit-correction loop

`draper/fit.js` (pure), `draper/page-fit.js` (the "fit" tab), `tools/draper/checks/fit.mjs` (Y1–Y41), `tools/draper/e2e/fit.mjs` (EY1–EY10).

## How it works

A fitting is `{ id, date, garment, fabric?, notes, corrections: [{ kind, amount, … }] }`. `plan(blockPattern, fitting)` compiles each
correction against the block as the ones before left it; `applyFitting(project, fitting)` begins a block correction, runs the
steps, finishes it (next version, the old one kept in `past`), puts the project's design on the new block and records the fitting
in `project.fittings` with the version it made and the steps it came to. `history(project)` and `maturity(project)` read that back.

**No new operation was needed.** Every correction compiles to steps that exist: `move-point`, `move-handle`, `curve`, `lengthen`,
`open-dart`, `true-seam`. The corrected shape is worked out in `fit.js` and written as the moves that give it (`reshape`). So no
outline gains or loses a corner, no edge changes its name, and the steps of a design still find what they name. `pivot` was not
used: it leaves a new `_gap` edge in the outline, and a tuck (a negative opening) would fold the outline back on itself.

Amounts are cm. For a pinch the amount is all that comes out at that place. At a seam between two pieces each gives half.

## The corrections

| Kind | Construction | Seams | Limits |
|---|---|---|---|
| `back-neck` | Centre back not on the fold: the top of the centre back moves along the neckline by the amount; the rest of the neck stays on the old neckline, the centre-back seam leans in. On the fold: a neck dart 7 cm long, parallel to the centre back, 40 % of the way along the neck. | Neck exactly the amount shorter. Centre-back seam is to its mirror, so it walks. A facing drafted from the neck in a design follows. | 4 cm at most; within the first stretch of the neck curve. The dart splits the neck into two edges: a design's `facing edges=neck` then faces only the first. On a knit a dart is the wrong answer: narrow the neck instead. |
| `armhole-gape` | The side of the piece between the pinch and its dart turns about the dart point by the angle that closes the pinch. The dart opens by that angle. The armhole's handle at the end that turned is slid along its own line until the armhole is exactly the amount shorter. | Side seam and waist keep their lengths (they turn rigidly). Armhole shorter: a sleeve in a design is drafted again. | Needs a dart on that piece, and an armhole that is one curve. Without a dart it is refused, with what to do. The pinch is taken 45 % of the way down the armhole unless `at` is given. |
| `take-in` / `let-out` | At a corner of the seam (`waist`, `underarm`, `start`, `end`): that corner moves half the amount along the edge that crosses the seam there (the waist, the armhole); the other end stays, so it tapers. `whole`: every corner. A number of cm: the seam is curved in at that place by moving two handles, back to nothing at both ends. | Both sides change alike, so the seam walks; if it ends up more than 3 mm out it is trued (`true-seam match=average`). The crossing edges get half the amount shorter on each piece: a seam sewn to them in a design breaks and is reported. | 8 cm at most. The part-way form has no taper length of its own: it always runs to both ends. A seam with several edges on a side takes a corner, not a distance. |
| `lengthen` / `shorten` | `lengthen` on every piece of the group (`bodice`: front and back; or a piece; or `pieces: […]`). | Both pieces alike, so side seams walk. | Refused, naming the piece and `lengthen-line`, if any piece of the group has no line. Sleeve alone: `where: 'sleeve'`. |
| `forward-shoulder` | Each shoulder tip turns about its neck point: front down half the amount, back up half. | Shoulder lengths unchanged, exactly. Front armhole shorter, back longer. | 4 cm. |
| `shoulder-slope` | Both tips turn about the neck point, down by the amount (negative: up, square shoulders). | Shoulder lengths unchanged. Both armholes change at the top. | 4 cm. |
| `swayback` | The waist line, dart mouth included, turns about the side-waist corner until the centre-back waist has come up by the amount. | Waist edges, dart mouth and side seam keep their lengths. Centre back shorter. | Dart legs end up a little unequal (2.4 mm at 1.5 cm); it says so and names `true-dart`. On a block that goes below the waist the "waist" found is the hem end of the side seam. |
| `dart-point` | The apex moves lower, higher, toward the side or the centre. | None change. | Legs may differ afterwards; it says so. |
| `dart-width` | The two mouth corners move apart, half the amount each. | The edge the dart is in is the amount shorter when sewn; side and shoulder untouched. | Cannot narrow below 0.3 cm. |

Places are found by the block's names (`cb_neck`, `neck_point`, `shoulder_tip`, `underarm`, `side_waist`, edges `neck`, `shoulder`,
`armhole`, `side`, seams by id), and where a point has no name, by how the outline joins (the corner the neck and the shoulder
share). What cannot be found is refused by name, with how to give it: `names: { neck: "n1" }`, or for the back neck `at: "n1@0"`.

## Seen working

- `node tools/draper/verify-mega.mjs --only=fit`: 40 passed. Gate Y30–Y32: 1.5 cm back-neck pinch on the Demo A block gives version 2,
  version 1 kept unchanged, neck 1.5 cm shorter, block walks, Demo A's steps all done on it, all seams walk, the back neck facing is
  1.5 cm shorter with the neck. Two fittings in a row give v3 with v1 and v2 kept; rebase reports nothing broken.
- `node tools/draper/e2e-mega.mjs --only=fit`: 22 passed at 382 x 618 and 626 x 890; screenshots looked at.
- `node tools/draper/verify-draper.mjs --no-browser`: 192 passed.

## Found on the way

- **`project.rebase` misses a seam that one step makes and the next gathers** (Demo A's peplum after the waist is taken in): each
  step's `broken` only lists seams it met whole. `fit.lostSeams(before, after)` compares the two tables; `applyFitting` and the fit
  tab add its lines. `page.finishBlock` does not, so for OTHER designs on the block the page can still say "nothing broken" wrongly.
- Nothing was missing from `ctx`: the tab uses `page.correctBlock`, `ctx.act`, `page.finishBlock`, `page.leaveBlock`, `ctx.keep`.

## Limits

- After a correction is added to the list, the form's preview is worked out on the block with that correction already made (a
  second back-neck pinch reads "6.37 to 4.87").
- A fitting is not undone by "undo": it is a block version. "version 1 again" under project goes back.
- Hip width, sleeve corrections (cap height, bicep) and neck width are not in the vocabulary yet.
- Not tested on Safari or with a real Pencil.

## Decisions for Eva

1. **Back neck on a seamed back: the seam leans in; nothing becomes a dart.** The other classic answer is a neck or shoulder dart.
2. **Back neck on the fold: a 7 cm neck dart.** The number is ordinary practice.
3. **Armhole gape goes into the piece's existing dart**, and is refused when there is none, instead of being eased silently.
4. **An amount is the whole pinch**, halved between the two pieces of a seam. A side seam taken in 2 cm makes the garment 4 cm smaller round (two side seams).
5. **Taking in at a corner moves it along the crossing edge** (the waist line), not square to the seam, so the waist gets shorter by exactly half the amount per piece.
6. **Swayback hinges at the side-waist corner**, which keeps the side seam and the waist length; the tuck is not placed higher up the back.
7. **Limits on amounts** (4 cm neck, shoulder and armhole; 5 swayback; 8 seams; 20 length): larger is refused as belonging in the measurements.
