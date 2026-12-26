# M12 polish: words on the canvas and paper, pieces laid apart, the copy pass

Dec 26, 2026. Checks: `tools/draper/checks/polish.mjs` (PO1–PO49, Node), `tools/draper/mutants/polish.mjs` (10 mutants),
`tools/draper/e2e/polish.mjs` (EP1–EP9, the page at all four sizes).

## A. Words that do not lie on each other

- **One placer, two users.** `placeLabels(items, measure, { line, gap, within })` in `draper/print.js` is pure (a text-measuring
  function is passed in). The canvas (`draper/view.js`) and the PDF (`sheetOps` in `print.js`) both use it. No two boxes it returns
  touch.
- **The order it tries**, for each word, most important first: whole and inside its own piece, clear of lesser words and of the
  lines it keeps off (grainline, lengthen/shorten and fold lines, dart legs); whole and inside; whole and beside the piece (never
  on another piece, never off the screen); cut short with "…", inside and then beside. Each at every size, largest first.
  A word with no room is left out.
- **Ranks on the canvas:** 0 the selected edge's length, the selected corner's name, form marks (never left out: moved down);
  1 match-point numbers; 2 piece names (14, 12 or 10 px); 3 drill labels; 4 "grain", "fold", "fold line"; 5 "lengthen / shorten".
  So "lengthen / shorten" is the first to go.
- **A name's places:** the middle of the piece, then beside the grainline (half-way, 0.3 and 0.7 along it, either side), then up
  to 30 places inside the outline, deepest first; then below, above, right and left of the piece.
- **On paper nothing is left out.** Every word is placed; one that finds no free place is moved down a line at a time. A piece's
  name, pattern name and "Cut …" lines move as one block (sizes 0.5, 0.42 or 0.36 cm). "lengthen or shorten here", "fold line"
  and "grain" move along their own line or to its other side.
- `pieceDrawing(...).texts` is unchanged in content (it gained `role`, `by`, `along`); placing happens in `sheetOps`.
  Text ops from `sheetOps` now carry `piece` and `how` and are all centred (`align: 'middle'`).
- The view keeps what it wrote: `view.labels` (`{ key, text, size, box, how }`, px) and `view.left` (keys left out). Tests read
  them through the existing `window.__draper.view`. `draper.js` was not changed for this.
- Cost, Demo A, test browser: a whole redraw 1.2 to 2.1 ms, of which placing words 0.5 to 0.8 ms.

Before: on the canvas at 626 x 890 "Peplum front" ran into "Peplum back", "Back facing" lay on "Front facing", "Front, lace"
and "Back, lace" ran across their neighbours; on paper 7 pairs of words overlapped in Demo A (name on "lengthen or shorten
here", "grain" on "Cuff" and on "fold line", "9" on "hook/eye 17") and 2 in Demo B.

## B. Pieces laid apart

- **Position is part of the pattern** (`place`, docs/draper-format.md), so the move is in the operation and the step's result
  changes. Only `place` changes. The tiled PDF does not read `place` (it packs pieces itself), so printed output is the same.
- `layApart(boxes, box, dir, gap = LAY_GAP)` in `draper/ops.js`, pure: how far a box must move along `dir` to be `gap` from
  every other box, across or up and down; a box in the way is passed. `LAY_GAP` is 2 cm, between cutting lines. The distance
  is rounded up to 1 mm.
- **`split`** (so also every style line and princess line, which are `split` steps): the first part stays; the second moves
  square to the cut until its cutting line's box is 2 cm clear of the first and of every other piece. Before, it moved 3 cm
  and lay on its other half.
- **`settle`** in `make.js` (rect, flounce, cuff, facing, sleeve, copy-piece, blank) and in `derive.js` (lining, interfacing):
  these already put the new piece at the end of a row or below everything. Added `clearOf`: when the new piece's cutting line
  comes within 1 cm of another's (wide allowances), it moves on. This fixed Demo B's sleeve, which lay 0.62 cm onto the back,
  and moved Demo A's sleeve 0.2 cm.
- **Fixtures:** none changed. `make-bodice.mjs --check` and `make-demos.mjs --check` agree without regenerating (the fixtures
  hold blocks and steps, not finished patterns).
- **Decision:** a piece in the way is passed, as asked. With a diagonal cut the part can travel far (the centre front of a
  princess cut goes to the left of everything). Moving the neighbours instead was not done.

## C. Copy pass

The texts were already plain. Changes are for one name per thing:

| Was | Now | Where |
|---|---|---|
| a seam "walks", "N seams walked" | a seam "matches", "N seams checked" | page-claude, page-blocks, page-new, instruct, rules |
| "the … fabric" (the material) | "the … cloth"; "fabric card" stays the name of the record | instruct |
| "grain arrow" | "grainline" | instruct |
| "hardware" | "fastenings" | instruct |
| "the shell" | "the outer layer" | instruct |
| "What it is after" (heading) | "References" | page-project |
| "Notch a / b" | "Match point a / b" | draper.js, check tab |
| "placeholder" | "PLACEHOLDER" | draper.js, page-new |
| "The layout is a sound one, not the shortest there is…" | "The layout works but is not the shortest possible…" | page-layout |

Tests updated for the strings they match: `e2e/claude.mjs` (EQ7), `e2e/blocks.mjs` (EK8), `e2e/reference.mjs`.
`LABEL.error`, `LABEL.warning` and "N errors" were not touched.

Left as they are, on purpose:
- The check tab's short tags "notches" and "! notches" in `draper.js` (a gate may read them; not checked).
- "less sure" in `capture.js` and `page-trace.js` (a mutant in `mutants/capture.mjs` is anchored on it).
- "taste call", "stand-in", "PLACEHOLDER": already used the same way everywhere.
- The canvas says "lengthen / shorten" and the paper "lengthen or shorten here": the canvas has less room.
- `tools/draper/notes/instruct.md` holds sample output with the old words ("grain arrow", "hardware").

## The toile tab's PDF hold

`page-toile.js`: `#toilePdfHeld` and `#wearPdfHeld` now follow the print tab: a first line "The PDF cannot be made: N errors."
(`#…HeldWhy`), then `ul.dp-revs` with one `li.dp-rev.dp-rev--bad` per reason, each starting with
`span.dp-tag.dp-tag--block` holding `LABEL.error`; the button's `aria-describedby` points at the first line. Check EW6b in
`e2e/toile.mjs`. No other page module switches a button off with `exportBlock` (page-sew's and page-layout's buttons are not held).

## What the screenshots showed

- Canvas, Demo A, 626 x 890 and 382 x 618, fitted, closer and further away: no word on another. Names sit inside their piece
  where they fit; "Sleeve" moved below its lengthen lines; "Front facing", "Back facing" and the lace pieces' names go beside
  their piece or are cut short ("Peplum…", "Back…"). At 382 x 618 small names sit on their own piece's lines (dart, grainline):
  there is no clear place inside a piece that small.
- After a split on the page the two parts lie apart and on nothing; the lengthen/shorten line of the cut piece still runs past
  the part's edge (see below).
- PDF, Demo A, A4 (rendered with pdftoppm): the sleeve's name block is beside the grainline, clear of both lengthen lines; the
  cuff's name is below its fold line, "fold line" and "grain" apart; nothing overlaps.

## Left

- A lengthen/shorten line is not clipped to the part after a `split` (it sticks out past the new cut). `make.js` has `clipLine`.
- A step that changes a piece's size after it was laid (an allowance, a spread) can still push it onto a neighbour: only
  operations that make a piece lay it apart.
- `trace.js` has its own copy of `settle` without `clearOf` (not one of this job's files).
- `docs/draper-format.md` does not yet say that `split` lays the second part apart.
- `view.fit()` does not allow for the status line that lies over the bottom of the canvas, so the lowest row can be under it.
- Names beside a piece can be ambiguous when two pieces are close; a leader line was not drawn.
- Safari and a real Pencil: not tried.
