# Photo trace (M2, part 2): notes

A photo of a paper pattern piece on a gridded cutting mat becomes a piece. Dec 24–25, 2026.

## What was built

- `draper/trace.js` (pure): `homography` (four pairs exactly, more by least squares), `apply`, `invert`; `rectify` (four marked grid
  crossings + the rectangle's size, optional further crossings fitted in; never a mirror image, whichever way round the corners
  are marked); `snapCrossing` (a tapped crossing is taken to the nearest mat line); `checkGrid` (residual of further crossings in
  mm, limit `LIMIT_MM` = 2); `outline` (straight stretches, and curves through the tapped points); `inset` (a traced cutting line
  moved in to the stitching line); `traceToPiece` / `tracePiece`; and the operation `tracedPiece` (step `traced-piece`).
- `draper/page-trace.js`: the "trace" tab. Photo chosen with a file input, redrawn at 2000 px at most with `shrink` (EXIF gone),
  held in memory only (not kept with the project, never sent). Its own canvas: fingers pan and pinch, the pencil or mouse places and
  drags points, a finger never places one; a magnified patch is shown while the pencil is down. Mark four corners, type the size,
  tap more crossings (each shows its residual), "flatten the photo" (per-pixel warp, at most 1600 px on the long side / 2.2 M px)
  with a cm grid drawn over it, trace (straight / curve toggle, undo, close by tapping the first point or the button, grainline by
  two taps), name, seam allowance the paper includes, "add the piece".
- Until `traced-piece` is in `draper/steps.js` the page starts a new project holding the traced piece; once it is there the piece
  is added to the open pattern as a step (undoable, replayable).
- Checks `tools/draper/checks/trace.mjs` R1–R41 (42 checks); page run `tools/draper/e2e/trace.mjs` ER1–ER9 at 382 x 618 and 626 x 890.

## Measured accuracy (Node, synthetic camera; `TRACE_REPORT=1 node tools/draper/verify-mega.mjs --only=trace`)

Camera: phone 70–80 cm from the mat, tilt 20–35°, off-centre, rolled; photo scale 18–22 px per cm (a 12 MP photo shrunk to
2000 px). Paper rectangle 25 x 40 cm. Every tap (4 grid corners, 4 paper corners) off by up to ±1 px each way.

| Case | Worst corner | Worst side length | Grid residual at 7 crossings |
|---|---|---|---|
| Exact taps, no distortion | 0.00 mm | 0.00 mm | 0.00 mm |
| ±1 px taps, 30 x 45 rectangle marked around the piece, 1000 trials | 1.83 mm (rms 0.85) | 1.89 mm | up to 1.79 mm, none flagged |
| + lens distortion k1 = −0.01 | 1.49 mm (0.14 by itself) | 1.85 mm | 0.39–1.66 mm, 0 of 200 flagged |
| + lens distortion k1 = −0.05 | 1.91 mm (0.72 by itself) | 2.23 mm | 0.70–2.07 mm, 4 of 200 flagged |
| + lens distortion k1 = −0.2 (wide-angle) | 3.63 mm (3.10 by itself) | 5.18 mm | 2.47–6.13 mm, 200 of 200 flagged |
| ±1 px taps, 20 x 30 rectangle marked INSIDE the piece | 2.80 mm | | 41 of 1000 flagged |
| the same with 7 further crossings fitted in | 1.73 mm | | |

- The gate (corners and sides within 2 mm) passes with the rectangle marked around the piece. It is a worst case over 1000 trials
  and sits close to the limit: the cost is tapping error, about 0.5 mm per px at this photo scale.
- Mild distortion (k1 = −0.05) costs under 1 mm by itself when the piece is near the middle of the photo; it takes one side length
  to 2.23 mm with tapping error on top. It is NOT reliably flagged (4 of 200): its residual is the size of tapping error. A strong
  bend (−0.2) is flagged every time.
- Marking a rectangle smaller than the piece fails the 2 mm goal by itself; tapping further crossings brings it back (they are
  fitted in when the check passes).
- Curves: 8 points on a circle of radius 10 cm, evenly or unevenly tapped: under 0.001 mm from the circle. Inset of that circle by
  1 cm: under 0.001 mm from the 9 cm circle.
- Page run: the imported rectangle's sides came back 25.00 and 40.00 cm (points are kept to 0.1 mm); the grid fitted to 0.0 mm at
  three further crossings. That photo is drawn, exact and unblurred: it proves the plumbing, not the accuracy on a real photo.

## Seen working

Screenshots at both sizes looked at: the marked photo with residual labels, the flattened photo with the drawn cm grid lying on
the mat's own lines, the traced outline, the piece on the pattern canvas. A finger tap places nothing; pinch zooms x5.
`verify-draper.mjs --no-browser` 192 passed (privacy check V included).

## Approximate, or not done

- No correction of lens distortion; it is only measured by the grid check.
- The inset for an included seam allowance is exact for straight sides and circular arcs; where a curve is tighter than a few
  allowances, or a curve meets a corner, it is first-order. The report says "approximate" when the outline has curves.
- A curve needs at least one tapped point between its ends; with none it is drawn straight and says so. A curve's end tangent comes
  from its first three points.
- Paper thickness, curled paper and a mat that is not flat are not modelled. Not tried on Safari, a real Pencil or a real photo.
- The photo is not kept: closing the page loses an unfinished trace.
- On the folded phone the panel is about 210 px high, so the trace canvas (30 % of the screen height) fills it; the panel is scrolled
  by dragging outside the canvas.
- Darts, notches and internal marks of the paper are not traced; only outline and grainline.

## Decisions for Eva

1. **The first side tapped is the "width".** Corners are marked going round the rectangle; taps 1→2 are the width, 2→3 the height.
2. **The grid check's limit is 2 mm** (the accuracy goal). Tighter flags honest photos because of tapping error.
3. **Further crossings are fitted in only when the check passes**; when it fails the four corners alone are used and the warning stays.
4. **A piece with no drawn grainline gets one along the marked rectangle's long side, flagged `grain_assumed`** on the piece and in the report.
5. **A traced piece has seam allowance 0 unless the paper is said to include one**; then the outline is moved in by it and the piece gets that allowance.
6. **A run of curved stretches is one edge** (tapped points become joints inside it); corners are `p1…`, edges `e1…`. Rename after.
7. **The photo is not stored with the project** (privacy, and size). Keeping it as a reference would be one line.
8. **The trace canvas lives in the panel.** Using the large pattern canvas area for the photo would be easier on the folded phone; it needs a change to the page layout.
