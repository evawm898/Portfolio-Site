# Draper: cloth simulation spike

**Page:** `/draper-sim` (noindex, unlinked). **Branch:** `claude/admiring-fermi-hhnc4a`. **Started:** Dec 22, 2026.

**Goal:** prove that a cloth engine for a personal pattern-and-drape tool can (a) take numbers measured on a real fabric
and reproduce them, and (b) run at a usable speed on an iPhone Duo in Safari. A spike: feasibility and calibration, not UI.

**Answer so far:** (a) yes, for both invented cards, with one limit on which drape coefficients can be reached. (b) yes:
1 m² of cloth runs at 60 fps on the phone at every mesh size tried, down to 10 mm, on WebGPU and on plain JavaScript. With
self-collision it is JavaScript only, and about 45 fps at 10 mm by estimate.

## Privacy: the rule for every session

**Nothing the user enters leaves the device.** Fabric cards, body meshes and measurements are never uploaded, committed or
deployed. They live in the browser (IndexedDB) and in files the user exports, nowhere else.

- No request may carry them: no analytics, no error reports, no "share" that goes through a server.
- Never copy a real card, a real measurement or a body mesh into this repository, its docs, a test or a screenshot. Everything
  in the repository is invented, and says so.
- The same goes for the pattern core when the two are joined.

## Backlog and status

| # | Item | Status |
|---|---|---|
| 1 | Solver: per-piece warp / weft / bias / bending / mass / friction, static-mesh collision, seams, WebGPU with a fallback | done |
| 2 | Fabric card, `docs/fabric-card.md` | done |
| 3 | Calibration: strip, cantilever and drape-circle tests, auto-tuner, residuals | done, both cards converge |
| 4 | Mixed demo: knit seamed to woven over a cylinder, strain heat map | done |
| 5 | Benchmark: vertex count against fps | done, on the phone |
| 6 | Self-collision at an interactive rate | done |
| 7 | The drapey end of the range: silk satin, chiffon, viscose jersey, lace | next |
| 8 | The same drape at any mesh size, calibrated without being asked | |
| 9 | Privacy: the rule below held by a check | rule written |

## Bars, set before anything has run (Dec 22)

These are not to be moved to fit a result. If one is missed, the result says so.

| | Check | Bar |
|---|---|---|
| P1 | Strip under load, warp / weft / 45°, against Hooke's law for an orthotropic sheet | within 1 % |
| P2 | Cantilever overhang at 41.5° against the elastica (solved separately) | within 3 % at the working mesh |
| P3 | The same equilibrium at half and double the substeps | within 1 % |
| P4 | Cloth on a slope: sticks and slides either side of atan(μ) | within 1° |
| P5 | Seam gap under the card load | under 1 % of the mesh edge |
| P6 | Depth into the collider at rest | under 0.1 mm |
| C1 | Calibrated stretch, warp and weft, against the card | within 2 % of the card value |
| C2 | Calibrated recovery | within 1 percentage point |
| C3 | Calibrated bending length, warp and weft | within 2 % of the card value |
| C4 | Calibrated drape coefficient, mean of three placements | within 2 percentage points |
| D1 | Mixed demo: knit strain against woven strain | at least 10 × |
| D2 | Mixed demo: woven piece's length change | under 2 % |
| B1 | Benchmark, on the phone | over 20 fps at a useful resolution |

**Useful resolution** means a mesh edge of 1.5 cm or finer on 1 m² of cloth, which is about 5,100 vertices.

**Second round,** set in its brief:

| | Check | Bar |
|---|---|---|
| X1 | A circle and a flounce draped over a cylinder: how often the cloth passes through itself | 0 |
| S1 | Silk satin's drape coefficient, 50 on its card | within 2 points |
| M1 | The knit's drape coefficient at 10, 15 and 20 mm | within 2 points of its card |

## Results against the bars

| | Result | |
|---|---|---|
| P1 | Warp and weft 0.00 % off. 45° at a light load 0.5 % off. At 4.9 N/m the 45° strip stretches 4 % less than Hooke says; so does the exact answer for this material law, which the solver matches to 0.00 % | met, for the small strains Hooke's law covers |
| P2 | 0.1 to 0.6 % off at the working mesh of 10 mm | met |
| P3 | 1, 2, 4 and 8 substeps give the same stretch to 0.00 % | met |
| P4 | Holds at 0.5° under the friction angle, slides at 0.5° over it (friction 0.1, 0.35, 0.4) | met |
| P5 | 0 where the points match, 0.032 mm (0.3 % of an edge) where 11 points are sewn to 8 | met |
| P6 | 0.009 mm at most, under 98.1 N/m | met |
| C1 | 0.01 % off, both cards | met |
| C2 | 0.01 points off | met |
| C3 | 0.08 % off at most | met |
| C4 | Woven +0.02 points, knit −0.64, over five placements the tuner never saw | met |
| D1 | Sewn end to end 29 ×, side by side 17 × | met |
| D2 | Woven 0.16 % and 0.17 % longer than cut | met |
| B1 | 60 fps at 5,206 points (15 mm), and at 11,653 (10 mm), on both solvers | met |
| X1 | 0 in every frame, at 15 and at 10 mm, stiff, soft and as limp as chiffon | met |

`node tools/draper/verify-sim.mjs` runs all of these again in about a minute.

### Calibration

At a 10 mm mesh edge, from a textbook first guess:

| | Card | Stiff woven | Card | Soft knit |
|---|---|---|---|---|
| Stretch, warp | 0.8 % | 0.80 | 25 % | 25.00 |
| Stretch, weft | 1.5 % | 1.50 | 45 % | 45.00 |
| Recovery, warp / weft | 95 % | 95.01 / 95.00 | 88 % | 88.00 / 88.00 |
| Bending length, warp | 3.4 cm | 3.40 | 1.5 cm | 1.50 |
| Bending length, weft | 2.6 cm | 2.60 | 1.1 cm | 1.10 |
| Drape coefficient | 78 % | 78.02 | 28 % | 27.36 |
| Folds | | 4 | | 7.6 |
| Trials, time | | 8, 20 s | | 10, 10 s |

From badly wrong starts (stiffnesses 0.25 to 4 times what they should be) the woven comes back in 15 trials (drape −0.00
points, worst number 0.5 % off) and the knit in 18 (drape −1.01 points). The knit's coefficient scatters by 1.3 points from
one placement to the next, which is most of what is left over.

**Six more invented cards,** run to see how far the tuner carries. They have no bars, and nothing was changed to suit them.
Stretch, recovery and bending length came within 0.3 % on all six.

| | g/m² | Bending length, warp / weft | Drape on the card | Simulated | Time |
|---|---|---|---|---|---|
| Chiffon | 50 | 1.7 / 1.4 cm | 40 % | 40.0 | 71 s |
| Silk satin | 90 | 2.2 / 1.6 cm | 50 % | 52.9, the lowest this model gets | 40 s |
| Power mesh | 200 | 1.0 / 0.9 cm | 22 % | 18.0, the highest this model gets | 8 s |
| Rib knit | 250 | 1.4 / 0.8 cm | 25 % | 24.1 | 13 s |
| Denim | 400 | 4.5 / 3.2 cm | 90 % | 89.8 | 6 s |
| Wool coating | 500 | 3.0 / 2.8 cm | 80 % | 79.8 | 6 s |

### Mixed demo

30 × 40 cm of each, over a 16 cm cylinder, 0.6 kg in each hem.

| | Woven stretch | Knit stretch | Woven load | Knit load |
|---|---|---|---|---|
| Sewn across the top | 0.162 % | 4.73 % | 20.9 N/m | 21.1 N/m |
| Sewn down the middle | 0.207 % | 3.42 % | 26.7 N/m | 15.3 N/m |

Two layouts, because one cannot show both things asked for. Sewn end to end, the two sides are in series and must carry the
same load, so the map shows who stretches. Sewn side by side they share the load, and the woven takes 1.7 times as much.

These are the JavaScript solver's. WebGPU gives 4.81 % and 0.164 % across the top. Friction lets the cloth rest anywhere in
a small range, and JavaScript moves about as far when given forty iterations instead of ten (4.63 %).

### Speed

1 m² of cloth, half woven, half knit, dropped over a 30 cm cylinder. Two substeps of ten iterations a frame.

**On the phone:** iPhone Duo, Safari 27.2, Low Power Mode off, Dec 22. No self-collision. The page never runs faster than 60
steps a second, so "could do" is what the solve and the drawing would allow without that cap.

| Mesh edge | Points | WebGPU: solve + draw | shown, could do | JavaScript: solve + draw | shown, could do |
|---|---|---|---|---|---|
| 30 mm | 1,312 | 6.0 + 1.0 ms | 57, 143 fps | 4.0 + 0.0 ms | 60, 250 fps |
| 20 mm | 2,927 | 7.5 + 1.0 | 60, 118 | 6.0 + 0.5 | 60, 154 |
| 15 mm | 5,206 | 8.0 + 2.0 | 62, 100 | 8.0 + 1.0 | 60, 111 |
| 12 mm | 8,110 | 10.0 + 3.0 | 60, 77 | 11.0 + 1.0 | 60, 83 |
| **10 mm** | **11,653** | 10.0 + 3.0 | 60, 77 | 13.5 + 1.0 | 60, 69 |

- **WebGPU ran.** Safari gave it an adapter, its answers agreed with JavaScript's to 0.1 %, and it held 60 fps throughout. It did
  not fall back to JavaScript, and nothing had to be fixed.
- **It is not faster at these sizes.** Handing work to the GPU costs about 6 ms a frame whatever the cloth, then 0.4 ms per
  thousand points. JavaScript costs 3 ms, then 0.9. They cross near 6,000 points.
- **Recommended mesh, without self-collision: 10 mm** for up to 1 m² of cloth. A whole garment has two to four times that. Drawn
  out along the lines above, 4 m² at 15 mm (about 21,000 points) is 24 ms on JavaScript, around 40 fps, and 20 ms on WebGPU.

**This server, for comparison:** one core of a 2.1 GHz Xeon, plain JavaScript. The phone takes 0.4 to 0.5 times as long as
JavaScriptCore here from 15 mm down, and 0.3 times as long as Node, so a speed measured here can be turned into one for the phone.

| Mesh edge | Points | Node (V8) | JavaScriptCore, Safari's engine | Whole page in WebKitGTK, software drawing |
|---|---|---|---|---|
| 30 mm | 1,312 | 6.4 ms | 4.9 ms | 48 fps |
| 20 mm | 2,927 | 14.4 ms | 9.9 ms | 35 fps |
| 15 mm | 5,206 | 23.7 ms | 15.8 ms | 27 fps |
| 12 mm | 8,110 | 34.8 ms | 24.2 ms | 21 fps |
| 10 mm | 11,653 | 48.0 ms | 34.3 ms | 15 fps |

**With self-collision** (JavaScript only). Measured here in Safari's engine and turned into the phone's by the ratios above, so
these are estimates until the benchmark is run on the phone again. It now has rows for them.

| | Points | Here, without | Here, with | On the phone, with |
|---|---|---|---|---|
| 1 m² at 15 mm | 5,206 | 16.2 ms | 22.3 ms | 11 ms, 80 fps |
| 1 m² at 12 mm | 8,110 | 25.3 | 39.4 | 18 ms, 53 fps |
| **1 m² at 10 mm** | **11,653** | 37.7 | 54.3 | 21 ms, 45 fps |
| Flounce at 10 mm, landing | 2,428 | 8.8 | 26.5 | 16 ms, 59 fps |

- **Recommended mesh with self-collision: still 10 mm** for up to 1 m². A whole garment of 4 m² at 15 mm comes to about 28 fps.
- **The worst moment is a flounce opening up,** when every layer moves past every other: 62 ms here, about 38 ms or 26 fps on the
  phone, for less than half a second.

## Self-collision

Two parts of a cloth can only pass through each other at a point meeting a triangle or an edge meeting an edge. Three files,
each with its reasoning in the header:

- **`search.js` finds the pairs that could meet.** Nine tenths of the time went on neighbours in one layer, so the cloth is cut
  into tiles of twelve triangles, and a stretch of tiles that can be shown not to be folded is skipped whole. The list is
  kept until a point strays a millimetre from where it was going.
- **`self.js` keeps them apart, twice.** Inside the solve, pairs nearer than 2 mm push and rub, so folds rest on each other,
  slide and carry weight. After the solve, a guard holds every pair to its own side of a plane between the two. Only the
  guard has to be right: a step that starts with nothing crossed ends with nothing crossed, however little of the solve was
  finished.
- **`crossings.js` is the judge.** It counts edges through triangles and shares no code with the other two. The page runs it
  all the time, in a worker, and marks what it finds.

| Every frame counted, page settings | Crossings, on | Off, at worst |
|---|---|---|
| Circle 56 cm across over a 16 cm cylinder, 15 mm mesh, knit | 0 | 123 |
| The same, stiff woven | 0 | |
| Flounce, two full circles round a 10 cm limb, 15 mm, knit | 0 | 1,642 |
| The same, as limp as chiffon | 0 | |
| Circle and flounce at 10 mm, knit | 0 | about 120 and 3,800 |
| Circle thrown together from all sides at up to 5 m/s, limp and stiff | 0 | |

**What it took for layers to behave like cloth, and not only to stay apart:**

- **They come to rest.** Judged by speed alone, a pair at rest was let go in one step and caught in the next, for ever. Pairs are
  also judged by the forces on them. The knit circle now rests after 6.9 s, the flounce after 10.1.
- **They slide as friction says.** At first a sheet on a slope 3° past the friction angle crept at 15 mm/s for ever. Pairs are now
  measured where the step ends and not where it starts, and friction is drawn from what each point has to carry and not from
  springs halfway through a solve. Half a second on that slope: 68.8 mm where theory says 68.0, and 64.1 where it says 64.5.

**What it does not do.** Every cloth is 2 mm thick to itself. It runs on the JavaScript solver only. And it keeps cloth from
crossing, it does not undo a crossing: the cloth has to start out uncrossed, which a garment put together from its pattern has
to be made to do.

## Design, and what changed from the plan

- **Units are SI throughout.** Stiffnesses are N/m, bending is N·m, so a calibrated number can be checked against a
  textbook formula instead of only against the test it was tuned on.
- **Stretch is per triangle, not per spring.** Each triangle knows its warp and weft directions, so a pattern piece can
  have any outline, any mesh and any grainline.
- **WebGPU first, plain JavaScript as the fallback.** The page runs three small scenes on both and only trusts the GPU if
  they agree (below).

### XPBD was replaced

The plan was XPBD. It is too stretchy to calibrate: how far cloth stretches depends on the time step and the mesh, far more
than on the material. A 50 cm strip that should stretch **1.10 %** under the card load (9,000 N/m, 98.1 N/m on it):

| Substeps a frame | 10 | 20 | 40 | 80 |
|---|---|---|---|---|
| 15 mm mesh | 369 % | 90 % | 24.5 % | 6.8 % |
| 10 mm mesh | 724 % | 204 % | 52.6 % | 13.9 % |

The solver now minimises the same thing XPBD does each substep (positions, inertia and material energy) but across the
whole cloth at once, with a few conjugate-gradient iterations that start from the cloth's real forces. At rest those forces
balance and there is nothing left to solve, so wherever the cloth comes to rest, it is the material holding it there and not
an unfinished solve. That is what makes calibration possible. The header of `draper/sim/cpu.js` has the equations.

**Patches.** Ten iterations carry a correction ten vertices far, so on their own they make a stiff sheet fall in slow
motion. Up to 40 patches, each able to shift as one, are solved exactly beside them:

| | 5 iterations | 10 | 20 |
|---|---|---|---|
| Woven swinging, off by: without patches / with | 74 / 12 % | 71 / 3.8 % | 59 / 2.3 % |
| Knit | 69 / 0.6 % | 49 / 0.1 % | 30 / 0.0 % |

**Contact.** A point counts as touching if the force on it would push it through against its own stiffness. Judged by its
mass alone, 6 of 16 demo settings were still twitching after 8 seconds. No point moves faster than 10 m/s: without that cap,
ten times the card's load put on all at once ran away in 3 tries of 12 instead of recovering.

**Friction pressure** is the push that would balance each point, including what the unfinished solve still owes. Reading it
from the contact spring alone made sliding cloth stop in half the distance. Millimetres slid along a cylinder in a third of
a second:

| | Converged | Now, 2 × 10 | From the spring |
|---|---|---|---|
| Woven, 0.8 m/s | 80 | 61 | 50 |
| Woven, 0.4 m/s | 25 | 19 | 19 |
| Woven off centre, 0.6 m/s | 64, still rising | 38 | 17 |
| Knit, 0.8 m/s | 70 | 66 | 27 |
| Knit, 0.4 m/s | 23 | 24 | 11 |
| Knit off centre, 0.6 m/s | 51 | 37 | 14 |

### The drape coefficient sets bending on the bias, not shear

The plan was to find shear from the drape coefficient. It barely moves it: twenty times the shear stiffness, 10 to 200 N/m,
took the woven from 76.8 to 80.6 % and the knit from 26.2 to 29.3 %. That is too little to tune against. How stiffly the
cloth bends on the bias (`twist`) moves it by 8 to 14 points over its range, so that is what is tuned. Shear is a textbook
42 N/m unless the card has the optional 45° strip, which `docs/fabric-card.md` recommends.

### Smaller changes

- **Stitched points are one point.** Stiff springs between them gave load spikes along the seam. Where the two sides have
  different numbers of points, springs are still used.
- **The mesh lattice lies along the grain.** Turning it 15° moved the woven's drape coefficient by 5 points.

### Does the GPU agree?

`checkGpu()` runs a woven sticking out of a clamp, a weighted pair cut on the bias, and a knit sliding along a cylinder on
both solvers. The page refuses the GPU at 2 % disagreement. Faults planted on purpose:

| Correct | Weft +20 % | Warp +20 % | Shear +20 % | Bending +20 % | Friction +20 % | Wall 0.75 mm low | Gravity +5 % | Air drag +50 % |
|---|---|---|---|---|---|---|---|---|
| 0.13 % | 19.5 % | 16.6 % | 21.8 % | 5.5 % | 33.7 % | 31.5 % | 5.1 % | 4.2 % |

## Limits

- **One phone.** WebGPU has run on the iPhone Duo and on two software adapters, Chrome's and Firefox's (wgpu, through Deno).
  All three agree with JavaScript to 0.13 % or better.
- **Self-collision runs on JavaScript only,** with one thickness of 2 mm for every cloth.
- **Some drape coefficients are out of reach** for a given bending length. The range is in `docs/fabric-card.md`. Cusick's
  1965 regression ([as quoted here](https://www.sciencedirect.com/topics/engineering/drapemeters), not checked against a
  second source) puts a 2.3 cm cloth that shears easily near 43 %; this model stops at 66 %. Likely cause: real cloth gets
  softer as it bends further, and this bending is linear.
- **`twist` holds for one mesh size.** Tuned at 10 mm, the knit reads 27.4 % there, 29.9 % at 7.5 mm and 23.3 % at 15 mm.
- **Stretch is a straight line** through the card's one load.
- **Sliding cloth can stop up to 40 % short** at the page's speed. Cloth that holds still is exact.
- **Light cloth rests where friction leaves it.** With 0.6 kg in the hems, ten iterations end within 1.4 mm of eighty. With
  nothing in them, up to 11 mm away, because it came down slightly differently.
- **How soft cloth falls decides which folds it keeps.** Solved with sixteen times the work, the calibrated knit drapes to
  28.8 % instead of 27.4 and the chiffon to about 43 % instead of 40. The woven gives 78.0 % both ways.
- **Recovery** is modelled in the strip test only, not in the demo or on the GPU.
- **A seam has no stretch or stiffness of its own.**

## Joining the pattern core

The pattern tool at `/draper` (`tools/draper/PLAN.md`) was built in a parallel session, so this spike moved to a page of its
own and shares nothing with it yet. To drape its patterns, something has to turn `docs/draper-format.md` into what
`buildCloth` takes:

- pieces are in centimetres with y down; the engine wants metres, y along the warp, corners counter-clockwise
- edges are Bézier curves, to be sampled at the mesh edge length, with the same number of points on both sides of a seam
- a seam side is a list of runs over several pieces; here a seam joins one side of one piece to one side of another
- darts have to be cut and sewn shut, and pieces on a fold or cut as mirrored pairs need their other half
- the pieces need a starting place round the body

## Where things are

| | |
|---|---|
| `draper/sim/cpu.js`, `draper/sim/gpu.js` | the two solvers |
| `draper/sim/self.js`, `draper/sim/search.js`, `draper/sim/crossings.js` | self-collision, its search, and the count that judges it |
| `draper/sim/model.js`, `draper/sim/mesh.js`, `draper/sim/collider.js` | cloth from pieces and seams, outlines to triangles, the body |
| `draper/sim/card.js`, `draper/sim/tests.js`, `draper/sim/calibrate.js`, `draper/sim/calibrated.js` | the card, the virtual lab tests, the tuner, its stored results |
| `draper/sim/scenes.js`, `draper/sim/bench.js`, `draper/sim/view.js`, `draper/sim/worker.js`, `draper-sim.html/.css/.js` | the page |
| `tools/draper/calibrate.mjs` | tune a card from the command line |
| `tools/draper/bench.mjs` | the solver's speed without a screen |
| `tools/draper/verify-sim.mjs` | the bars; `--negative-control` breaks the engine 32 ways and wants each one noticed |
| `tools/draper/verify-sim-page.mjs` | the page in Chromium, WebGPU included; `--negative-control` breaks it 7 ways |

`verify-sim.mjs` runs in CI (`draper-sim-gate.yml`). The page check wants a browser with WebGPU and is run by hand.

Sources: [drape coefficient](https://eprints.whiterose.ac.uk/id/eprint/82935/1/Fabric),
[ISO 9073-9](https://www.iso.org/standard/41375.html), [ASTM D3107](https://store.astm.org/d3107-26.html),
[Kawabata shear](https://www.sciencedirect.com/topics/engineering/kawabata-evaluation-system),
[WebGPU in Safari from iOS 26](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status).

## Log

- **Dec 22** Plan written, bars set.
- **Dec 22** XPBD built, measured, replaced. Bending matched to the elastica after a first version came out three times too
  stiff.
- **Dec 22** Tuner converges on both cards. Shear could not be tuned from the drape coefficient; bias bending took its place.
- **Dec 22** WebGPU solver, demo, page, benchmark. The demo would not come to rest on JavaScript: contact was being judged by
  mass. Fixed in both solvers.
- **Dec 22** The GPU self-check turned out blind to weft, shear and friction. Rebuilding it showed that sliding cloth stopped
  too soon; the friction pressure was changed in both solvers.
- **Dec 22** Moved from `/draper` to `/draper-sim`: the pattern core had taken that page.
- **Dec 22** Six more fabrics through the tuner: four converge, two ask for a drape this model cannot reach.
- **Dec 22** Second round: the phone's benchmark is in, and self-collision, softer drapes, a calibration that holds at any mesh
  and the privacy rule are next, in that order.
- **Dec 22** Self-collision. The first search took longer than the solve; asking whole tiles first brought it down to a fifth
  to two fifths of a frame. A slope test written for the gate showed that layers hardly slid at all, which no count of
  crossings would ever have said.
