# M8: drape the pattern — notes

Every body, card and number used here is invented. Nothing is uploaded; the panel makes no network call.

## What was built

- `draper/drape.js` (pure, no DOM). `drapeScene(pattern, { h, material, body })` gives a scene for the cloth engine and a report.
  - Each chosen piece is meshed along its grain, on the stitching line (no seam allowance). Darts are closed by sewing their two legs.
  - A piece on a fold is mirrored into one whole piece; a piece cut twice becomes a left and a right.
  - Seams become engine seams: equal stitch counts are welded (`matched`), gathers and ease are tied point to point at the pattern's ratio.
  - Each piece takes its own material (`cardFor` on the page, then `pickMaterial`: tuned, nearest tuned, or a guess, and it says which).
  - Pieces are placed round the body before the first step: bodice panels as a tent off the shoulder line, sleeves as tubes round the arm, peplum and similar pieces hung from their seam.
  - `readStrain` / `strainMap`: stretch per triangle along warp and weft, the largest value and the piece it is on.
  - `demoBody` builds a torso and two arms from measurements; `bodyFrom` takes a mesh with marks from another source (for `draper/body.js`), with no import of that file.
- `draper/page-drape.js`: the `drape` panel. Solves in the sim worker, measures the frame time on the first frames, then runs live or still and says which, with the measured milliseconds. Fingers orbit. Heat map in petrol to plum, labelled "approximate", with the largest strain and where. Crossings at the start, at the worst and now are shown as numbers.
- `tools/draper/demos/demo-b-steps.txt`: Demo B with a flutter sleeve from the existing `sleeve` step (length 22, wrist 44). All 4 seams walk clean.
  **Dec 31:** the sleeve is now drafted straight and slashed and spread from the hem (four `pivot` steps), because widening the hem alone left four corners that stop export. A sleeve whose underarm edges open more than 20° is placed on the arm as a fan (`FAN`), not by level rows.
- Checks: `tools/draper/checks/drape.mjs` (33) and `tools/draper/e2e/drape.mjs` (31 over three runs).

## Changes outside my own files

- `draper/sim/model.js`: `sew()` takes `matched` (weld when the stitch counts are equal).
- `draper/sim/collider.js`: `joinColliders(parts, soft)`, several closed meshes as one body with a blended join. JavaScript solver only.
- `draper/sim/scenes.js`: `garmentScene()` and `class Draping`.
- `draper/sim/worker.js`: a `drape` message (trial frames, live or still, progress, rest) and `stop`.
- `draper/panels.js`: one line registering the panel.
- The GPU solver was not touched: a garment runs on the JavaScript solver (self-collision exists only there).

## Measured here (Node and headless Chromium, this machine)

| | Demo B top | Demo A bodice |
|---|---|---|
| mesh at 20 mm | 1,386 spots, 2,320 triangles, 1,281 points | 2,506 spots, 4,316 triangles, 2,269 points, 116 ties |
| build | about 1 s | about 1 s |
| crossings at start / worst / end | 0 / 0 / 0 | 0 / 0 / 0 |
| at rest after | 2.35 s of cloth time | 6.65 s |
| per step in Node | 20 to 25 ms | about 25 ms |
| largest strain | about 26 % (hips, a knit with negative ease) | 1.4 % |

In the browser, folded (382×618) Demo B ran live at 16.5 to 17.5 ms a frame. The still mode was forced in one run to test it. Demo A ran live.

Gates: `verify-mega --only=drape` 33 passed; `e2e-mega --only=drape` 31 passed; `verify-sim` 281 checks pass; `verify-draper --no-browser` 192 passed. Not run: `verify-sim-page`, any negative control.

## Approximate

- The strain map is the stretch of the mesh triangles, not a fabric test. It leaves out the tightest 1 % when it sets the colour scale.
- The body is an invented placeholder shape unless measurements are in the project; arms are held out at 40°.
- Gathers are spread evenly along the seam.
- Cloth thickness is 2 mm for every card.

## Known gaps

- **Only the 20 mm mesh starts uncrossed.** At 15 mm Demo B starts with 44 crossings and Demo A with 30; at 10 mm Demo B starts with 196. The panel offers the finer meshes and shows the count honestly, but the zero-crossing gate holds at 20 mm only.
- Demo A's lace overlay, lining, interfacing, facings and cuffs are left out, and the panel says so.
- Not placed: kimono or cut-on sleeves, a skirt with no bodice, collars, yokes, princess panels, a piece cut once sewn to a pair.
- A panel with no armhole that covers the arm root starts crossed.
- A very wide short flutter (wrist 56, length 14) makes sliver triangles and never comes to rest; this is why the demo sleeve is 22 / 44.
- A small dark sliver shows at one shoulder: the body's surface shows through a flat cloth triangle.
- On the folded phone only part of the canvas is on screen at once.
- In live mode the second half of the time allowed uses at least 20 iterations so that Demo A rests; a slower phone may fall to still.

## Decisions for Eva

1. Demo B's sleeve: length 22 cm, wrist 44 cm, default cap.
2. Arms at 40° from the body.
3. 20 mm as the default mesh; whether to hide 15 and 10 mm until they start uncrossed.
4. Live when a frame takes 50 ms or less; 12 s is the longest a solve may run.
5. When a project has no fabric card, the example "Stiff woven" card is used and said.
6. Whether the placeholder body should be shared: `drape.js` holds its own copy.

## Changes needed from the page owner

- The privacy check allows only the exact worker text, so the draper page cannot import `draper/sim/fit.js` (it starts its own worker). The panel mirrors `Fitter`'s choice in `pickMaterial` and runs its own tuner. Sharing `Fitter` would need that rule widened.
- There is no hook on `window.__draper` for the drape; the end-to-end test reads data attributes on `#drapeSay`, `#drapeMode`, `#drapeCross`.
- `draper/body.js` can feed the drape through `bodyFrom(mesh, marks)`; it needs the marks (top, neck, chest, floor, arm joint, angle, radius, armpit). Not wired.
