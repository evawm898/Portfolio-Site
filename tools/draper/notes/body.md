# M4 — style lines on the body

Dec 25, 2026. Every body in the repository is the PLACEHOLDER demo body or an invented shape written inside a check.

## What was built

| File | What |
|---|---|
| `draper/body.js` (pure) | A body from measurements or from an OBJ / STL scan, with one interface: a triangle mesh, its levels, `quarter(h, side, hand)`, `place`, `locate`, `hit` (ray), and the map between a bodice piece and the body (`pieceMap`, `blockMap`, `landmarks`). |
| `draper/styleline.js` (pure) | `plan(pattern, body, points, { block })`: the line on the body, laid on the piece it crosses and written as existing steps (`true-dart` when the legs differ, `split`, `match-point`). Tried on a copy, seams walked, described in words. |
| `draper/page-body.js` | The **body** tab. Pencil draws by ray; fingers and mouse turn and zoom. Preview in words and as dashed outlines on the pattern; "use this line" goes through `ctx.attempt` / `ctx.act`, so undo works. Scan import, reference pictures, flat drawing. |
| `draper/body-view3d.js` | The three.js view. Loaded by `import('./body-view3d.js')` only when the tab is opened. |
| `tools/draper/checks/body.mjs` | BD1–BD31. |
| `tools/draper/e2e/body.mjs` | EB1–EB16 at 382 × 618 and 626 × 890. |
| `draper/panels.js` | One line added. |

No new step was added, so `steps.js`, `docs/draper-ops.md` and `make.js` are untouched.

### The body from measurements (dress-shell input contract)

- **Measured, frozen:** bust, underbust, waist, hip circumferences; back length, front length, bust height, armhole depth, waist to hip, shoulder, neck.
- **Authored, each listed on the tab as "assumed":** every front and back depth (no side view exists), shoulder slope, neck rise and drop, underbust level, width above the bust. `fromMeasurements(m, { depths })` takes depths read off a side view; those are then marked measured.
- **Solved, reported:** the half width of each measured level, from its circumference (two half ellipses sharing the width).
- A value the block does not have is taken from the PLACEHOLDER body and flagged.

### The map

By height and girth, one quarter of the body at a time. A height on the piece is a height on the body, in bands between waist, bust point, underarm, front or back neck, shoulder tip and neck point. A share of the way across the piece (dart taken out) is the same share of the way round the quarter. The tab calls it approximate. The front piece lies on the wearer's left, the back on the right, as the pieces are drawn.

## Numbers measured

- PLACEHOLDER body, solved widths: hip 36.8 cm, waist 26.9, underbust 28.5, bust 31.9. Each level's circumference is within 0.01 mm of the measured one (BD2).
- Reported, not measured: underarm level 87.6 cm round, shoulder tip level 84.5 cm.
- Mesh: 9,984 triangles, closed.
- Piece to body and back: worst 0.1 mm over more than 250 places outside the dart (BD16).
- The block's bust point lands 8.5 cm from the centre front on this body; half the bust span is 9.2 cm. The tab prints both.
- Princess line from the shoulder on the bodice example: `split piece=front from=shoulder@6 to=dart:waist_dart …` and `match-point`. Two pieces, 4 seams all walking, both sides 41.39 cm (0.0 mm apart), area 834.65 − 40.00 = 794.65 cm², match point 25.2 cm from the shoulder.
- Also checked: from the armhole; on the back after the front (4 pieces, 5 seams); on the block drafted by `blocks.js` from the PLACEHOLDER measurements; a line across the chest (upper and lower front, dart kept).

## Gates run

- `verify-mega.mjs --only=body`: 31 passed, 0 failed.
- `e2e-mega.mjs --only=body`: 34 passed, 0 failed (EB1–16 at two sizes, Z1, Z2). Screenshots were looked at: 3D with the line and the dashed pieces, the words, the flat drawing, the scan with a reference picture.
- `verify-draper.mjs --no-browser`: 192 passed, 0 failed. Privacy check V passes with no change to the checker.
- `verify-mega.mjs` (all): 534 passed, 4 failed. The four are W5 and W22 in `checks/reference.mjs`, another helper's file.
- Not run: the 466 × 678 and 890 × 626 sizes, `--page-control`, Safari, a real Pencil.

## Approximate, and known gaps

- The map is height-and-girth. A line is moved to the nearest edge within 3 cm, and a line within 2.5 cm of a dart's point is taken to go over it.
- Lengths taken down the surface (back length, front length, bust height, armhole depth) are used as heights.
- The body has no bust points, arms or shoulder blades: it is a dress-form shape.
- The waist of the front piece is not level, so places within about 1.5 cm of the waist map less well. Ends are snapped to the edge anyway.
- A dart that opens sideways (a side-seam bust dart) is not taken out by the map; the tab says so.
- A new seam is straight between the drawn points and has a corner at the bust point. Smoothing it is a hand edit (`curve`, `pull-handle`); the planned `smooth` step would do it.
- One line cuts each piece once. A line that crosses the centre or comes back uses its longest stretch per piece and says so.
- After a design has moved points, the map still comes from the block, so it drifts by what the design moved.
- Scan: levels start as shares of the scan's height (guesses, flagged), to be typed. The trunk is read as the nearest surface from the middle line, so arms held against the body are part of it. `hit` tries every triangle: fine to about 200,000; a larger scan will draw slowly. The flat drawing shows at most 40,000 triangles of a scan.
- Scan with a real body file was not tried: only invented shapes (a cube, two triangles, a tube).
- The mouse turns the body and cannot draw; at a desk without a pen there is no way to draw a line.
- The drawn line in 3D is one pixel wide plus dots.
- Reference pictures live only while the page is open.

## Decisions for Eva

Each was needed to go on; each can be overturned.

1. **Depths with no side view:** total depth 23.5 / 24.5 / 25 / 27 % of the circumference at hip / waist / underbust / bust, with 42 / 50 / 50 / 58 % of it in front. Listed as assumed. A side view replaces them.
2. **Shoulder slope 20°**, neck taken as round, neck point a sixteenth of the neck above the nape, front neck the neck's half width plus 1.5 cm below the neck point, underbust level 7.5 cm below the bust, depth at shoulder-tip height 8.5 cm front and 9 cm back.
3. **The side seam is the widest point of each level**, and the armhole edge is the side line above the underarm.
4. **Which body:** the block's own measurements when it has bust and waist, else the PLACEHOLDER body. Missing values come from the PLACEHOLDER body, flagged.
5. **Snap distances:** ends within 3 cm of an edge, dart point within 2.5 cm, lines under 3 cm ignored.
6. **Names:** the half with the centre keeps the piece's id and is "Centre front"; the other is `side_front`, "Side front". A line across gives "Lower front" (keeps the id) and `upper_front`. Seam `front_princess` when a dart goes in, else `front_style`.
7. **Seam allowance of the new seam:** 1.5 cm; 1 cm when the line turns more than 70° in all or 35° at one point.
8. **Match point:** one numbered point at the dart's point (the bust point), else half-way. The split's own unnumbered notch stays.
9. **When the dart's legs differ by more than 1 mm** a `true-dart` step goes first.
10. **Scan axes:** with z up, the scan's −y is taken as the front; "turn it round" flips it. Levels as shares of height: waist 63 %, bust 73 %, underarm 75.5 %, shoulder tip 81.5 %, neck point 86 %.
11. **A "flat drawing" switch** is offered even when 3D works (kept per device), and is forced when there is no WebGL.
12. **The body tab is 38 % of the window height**, between 210 and 480 px.

## Needed from the page owner

- `tools/pwa/build-offline-manifest.mjs` has to be run: new files `draper/body.js`, `body-view3d.js`, `styleline.js`, `page-body.js`, and the page now reaches `dress/vendor/three.module.js` and `controls/OrbitControls.js`.
- `MEGA-PLAN.md` status row M4 and the gate counts.
- Nothing is needed in `draper.js`, `steps.js` or `make.js`. One thing would help: `ctx.act` returns `null` in a read-only tab without saying so; `page-body.js` checks `S.ro` itself.
- `tools/draper/privacy.mjs` was not changed. `committed()` lists `*.obj` and `*.ply` but not `*.stl`; adding `*.stl` there would cover scans in that format.
