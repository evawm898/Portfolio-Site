# /draper — build plan and checkpoint

The durable memory of this build. A fresh session reads this FIRST and resumes from **NEXT**.

`/draper` is a private (unlinked, noindex) pattern-drafting tool for one user, on an iPhone Duo with the
Apple Pencil in mobile Safari. Session 1 builds the pattern core. No 3D.

**NEXT:** session 1 is finished. The open points at the end are where a second session starts.

## Backlog

| # | Item | Status | Where |
|---|------|--------|-------|
| 1 | Pattern format, docs, bodice example | done | `draper/model.js`, `docs/draper-format.md`, `draper/examples/bodice.json` |
| 2 | Seamly2D import / export (.sm2d, .smis) | done | `draper/seamly.js`, `draper/formula.js`, `draper/xml.js` |
| 3 | Geometry operations + unit tests | done | `draper/geom.js`, `draper/ops.js` |
| 4 | Seam walk check (> 3 mm flagged) | done | `draper/walk.js` |
| 5 | Canvas: pencil edits, finger pans and zooms, folded / unfolded | done | `draper.html`, `draper.css`, `draper.js`, `draper/view.js` |
| 6 | Construction order | done | `draper/order.js` |
| 7 | Tiled PDF, A4 / letter, test square, marks | done | `draper/print.js` |
| 8 | Page wiring: head tags, offline manifest, site gates, CI, merge | done | `tools/draper/verify-draper.mjs` |

Done means: the bodice loads, a slash-and-pivot dart transfer leaves the seam walk passing, and the print
export's test square measures true.

## Decisions (not rulings; Eva may overturn any)

- Units are cm, y points DOWN (screen and Seamly2D both do), pieces are drawn as they lie on the fabric, right side up.
- A dart is a MOUTH edge on the outline plus an apex inside it, so a seam skips it by name and the outline stays simple.
- A seam side is a list of RUNS (piece, edges, start point), so a sleeve cap can walk two armholes and a split piece
  keeps its partner whole.
- Seamly2D's source (GPL) is never read or copied. The importer is written from the file format as saved patterns show
  it; the Valentina binary (Seamly2D's parent program) is used only as a black box to compare results.
- The PDF is written directly (no library): it works offline and the test reads the numbers back.

## How it was checked

- `node tools/draper/verify-draper.mjs`: 158 checks (Node and Chromium); `--negative-control`: 24 of 24 mutants caught.
- 29,635 random operations, up to five in a row on the bodice (a throwaway script): no crash, no seam broken without being reported.
- Test square: the PDF states 141.732 pt (5 cm), and the page rendered at 254 dpi measures 500 pixels line to line both ways.
  Nothing has been printed on paper.
- Seamly2D files: compared with Valentina 0.7.52 run as a black box (126 pieces, 96 within 0.2 mm; the rest are explained in
  `docs/draper-format.md`). An exported bodice opened in Valentina, before and after a dart transfer. Not tried in
  Seamly2D itself.
- Folded and unfolded sizes (466 x 678, 626 x 890, 890 x 626) were tried in Chromium with simulated pen and touch. Not
  tried on the phone.

## Open points

- On the iPhone Duo: pencil against palm, and whether the drawing should stay on one side of the fold when unfolded.
- `apply-head.mjs` also wants to change `bloom.html`, `flower.html` and `flower-saved.html` (icon links `?v=3`). That drift was
  there before this work and was left alone.
- Fisheye darts and holes need a second outline per piece, which is a new format version.
- Grading, ease and fit are not touched. 3D is a later session.
