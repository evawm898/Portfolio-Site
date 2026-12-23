# Draper: cloth simulation spike

**Page:** `/draper-sim` (noindex, unlinked). **Branch:** `claude/admiring-fermi-hhnc4a`. **Started:** Dec 22, 2026.

**Goal:** prove that a cloth engine for a personal pattern-and-drape tool can (a) take numbers measured on a real fabric
and reproduce them, and (b) run at a usable speed on an iPhone Duo in Safari. A spike: feasibility and calibration, not UI.

**Answer so far:**

- (a) Yes. Six invented fabrics, from a stiff woven to viscose jersey, come out within 1.2 points of the drape coefficient on
  their cards, at a 10, 15 and 20 mm mesh alike. A new card is tuned by the page itself.
- (b) Yes. 1 m² of cloth ran at 60 fps on the phone at every mesh size tried, down to 10 mm. With self-collision it is about
  45 fps at 10 mm, by estimate.
- Cloth folds onto itself without passing through: no crossing in any frame of any run.
- Light cloth stays where friction should hold it. Draped as a circle or a flounce, all six fabrics come to rest within ten seconds.

## Privacy: the rule for every session

**Nothing the user enters leaves the device.** Fabric cards, body meshes and measurements are never uploaded, committed or
deployed. They live in the browser (IndexedDB) and in files the user exports, nowhere else.

- No request may carry them: no analytics, no error reports, no "share" that goes through a server.
- Never copy a real card, a real measurement or a body mesh into this repository, its docs, a test or a screenshot. Everything
  in the repository is invented, and says so.
- The same goes for the pattern core when the two are joined.

What holds it today:

| | |
|---|---|
| The page | Its own policy, at the top of `draper-sim.html`, lets it open no connection and send no form, and take pictures only from the site. |
| The device | `draper/sim/library.js` keeps cards and what was tuned for them in IndexedDB. Removing a card removes both. Export and Import are files. |
| `verify-sim.mjs`, V | Reads every script of the page and fails on anything that could send, load from elsewhere or run text as code. In CI, also when only the page changes. |
| `verify-sim-page.mjs`, cards | Enters a card, tunes, exports and imports it in a real browser, and looks for its name and numbers in every request made. |
| `.gitignore` | Lists the file name Export uses, `fabric-cards*.json`. |

Something new that keeps data (a body mesh, say) goes through `library.js`, and its file goes on the list in V.

## Backlog and status

| # | Item | Status |
|---|---|---|
| 1 | Solver: per-piece warp / weft / bias / bending / mass / friction, static-mesh collision, seams, WebGPU with a fallback | done |
| 2 | Fabric card, `docs/fabric-card.md` | done |
| 3 | Calibration: strip, cantilever and drape-circle tests, auto-tuner, residuals | done, all six cards converge |
| 4 | Mixed demo: knit seamed to woven over a cylinder, strain heat map | done |
| 5 | Benchmark: vertex count against fps | done, on the phone |
| 6 | Self-collision at an interactive rate | done |
| 7 | The drapey end of the range: silk satin, chiffon, viscose jersey, lace | done |
| 8 | The same drape at any mesh size, calibrated without being asked | done |
| 9 | Privacy: the rule above, held by checks | done |
| 10 | Light cloth that stays on the body: threads solved end to end | done |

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

**Useful resolution** means a mesh edge of 1.5 cm or finer on 1 m² of cloth, which is about 5,000 points.

**Second round,** set in its brief:

| | Check | Bar |
|---|---|---|
| X1 | A circle and a flounce draped over a cylinder: how often the cloth passes through itself | 0 |
| S1 | Silk satin's drape coefficient, 50 on its card | within 2 points |
| M1 | The knit's drape coefficient at 10, 15 and 20 mm | within 2 points of its card |

## Results against the bars

| | Result | |
|---|---|---|
| P1 | Warp and weft 0.00 % off. 45° at a light load 0.7 % off. At 4.9 N/m the 45° strip stretches less than Hooke says; so does the exact answer for this material law, which the solver matches to 0.00 % | met, for the small strains Hooke's law covers |
| P2 | 0.4 to 0.6 % off | met |
| P3 | 1, 2, 4 and 8 substeps give the same stretch to 0.00 % | met |
| P4 | Holds 1° under the friction angle, slides 1° over it (friction 0.1 and 0.35) | met |
| P5 | 0 where the points match, 0.033 mm (0.3 % of an edge) where 11 points are sewn to 8 | met |
| P6 | 0.012 mm at most, under 98.1 N/m | met |
| C1 | 0.01 % off at most, six cards at three meshes | met |
| C2 | 0.01 points off at most | met |
| C3 | 0.04 % off at most | met |
| C4 | 1.16 points off at most, over eight placements the tuner never saw | met |
| D1 | Sewn end to end 29 ×, side by side 17 × | met |
| D2 | Woven 0.16 % and 0.17 % longer than cut | met |
| B1 | 60 fps at 5,206 points (15 mm), and at 11,653 (10 mm), on both solvers | met |
| X1 | 0 in every frame, at 10, 15 and 20 mm, stiff, soft and as limp as chiffon | met |
| S1 | 50.3, 50.0 and 49.4 at 10, 15 and 20 mm | met |
| M1 | 28.3, 28.2 and 27.1 at 10, 15 and 20 mm. The card says 28 | met |

`node tools/draper/verify-sim.mjs` runs all of these again, but B1, in about a minute and a half.

## Calibration

Drape coefficient, simulated. Each is the mean of eight placements the tuner never saw.

| | g/m² | Bending length, warp / weft | Card | 10 mm | 15 mm | 20 mm | Folds |
|---|---|---|---|---|---|---|---|
| Stiff woven | 270 | 3.4 / 2.6 cm | 78 % | 78.4 | 76.8 | 78.5 | 4 |
| Silk satin | 90 | 2.2 / 1.6 cm | 50 % | 50.3 | 50.0 | 49.4 | 6 |
| Chiffon | 50 | 1.7 / 1.4 cm | 40 % | 40.9 | 40.8 | 39.0 | 7 to 8 |
| Stretch lace | 110 | 1.6 / 1.2 cm | 32 % | 32.6 | 32.2 | 31.3 | 7 to 8 |
| Soft knit | 170 | 1.5 / 1.1 cm | 28 % | 28.3 | 28.2 | 27.1 | 8 |
| Viscose jersey | 190 | 1.2 / 0.9 cm | 18 % | 18.0 | 18.1 | 17.8 | 9 to 10 |

- **All six are invented** and were written before the tuner saw them. Drape, bending length and weight are chosen to go
  together as they do in Cusick's 1965 regression ([as quoted here](https://www.sciencedirect.com/topics/engineering/drapemeters),
  not checked against a second source).
- **From badly wrong starts,** stiffnesses 0.25 to 4 times what they should be, the woven comes back in 15 trials (78.2 %) and the
  knit in 19 (27.1 %).
- **One placement scatters** by 0.3 to 1.9 points, as it does in a lab. The tuner works on five and is checked on eight others.
- **Time,** one card on one core here: 32, 14 and 8 s at 10, 15 and 20 mm. The phone should need about two thirds of that.
- **Safari's engine agrees.** JavaScriptCore gives the same means to 0.07 points at 15 and 20 mm.

### How far drape can be turned

With stretch, recovery and both bending lengths matched, this is what is left for the drape coefficient to be. 30 cm circle on
an 18 cm disc, 15 mm mesh, 150 g/m².

| Bending length, mean of warp and weft | Wovens | Knits |
|---|---|---|
| 0.8 cm | 10–20 % | 10–18 % |
| 1.0 cm | 13–27 % | 13–26 % |
| 1.3 cm | 18–41 % | 17–38 % |
| 1.6 cm | 24–54 % | 23–50 % |
| 2.0 cm | 34–69 % | 33–68 % |
| 2.4 cm | 44–82 % | 42–81 % |
| 3.0 cm | 61–92 % | 60–91 % |
| 3.8 cm | 80–97 % | 77–97 % |

- **The three example wovens reach 24 to 92 % between them,** the three knits 13 to 45 %. Silk satin alone reaches 32 to 67 %. In the
  first round it stopped at 53.
- **It reaches as low as real cloth.** Cusick's regression puts the lowest a cloth can hang at 13 % for 1.0 cm, 26 % for 1.5 cm and
  43 % for 2.3 cm. This engine gets to about 13, 22 and 41.
- **Outside the range** the tuner says so, says how near it got, and still matches the rest of the card.

### How the drapey end was reached

Silk satin could not be made to hang lower than 52.9 %. Three things were in the way, none of them the solver:

1. **The circle was dropped, not let down.** Dropped at once, cloth crumples into more folds than it needs and stays that way.
   Fewer and deeper folds hang lower and hold less energy. Labs bounce a specimen until it finds its natural folds; here its
   weight comes on over four seconds. Silk satin went from 55.0 to 50.1 %, chiffon from 46.9 to 37.8, the knit from 28.3 to 25.4,
   the woven from 84.4 to 84.1.
2. **A strip pushed over an edge feels stiffer than cloth that has settled.** Part of what a cantilever measures is threads
   rubbing on each other, 30 to 40 % of it for light knits by published hysteresis figures. Draped cloth hardly feels that. It is
   now its own number, `rub`.
3. **The mesh got in the way of folds.** It was made of equal triangles. It is now a square grid along the threads, which took silk
   satin from 49.7 to 45.3 % with nothing else changed. Turning it hardly matters any more: 45° moves the drape by 0.5 to 2.3
   points, where 15° used to move the woven by 5.

A fourth pulled the other way: **bending was too weak in sharp folds.** The simple formula resists a 90° fold a third less than it
should, and drapey cloth on a 10 mm mesh is folded that sharply all over. It is now right within 1 % up to 60° and 11 % short at
90°, which puts silk satin and chiffon back up by 3 points and the woven by half of one.

**One dial.** A card leaves three things open: `shear`, `twist` (bending on the bias) and `rub`. Where threads slide easily, the first
two are low and the third is high, so one number moves all three from loose (−1) through middling (0) to tight (1), and the drape
coefficient finds it. A bias strip on the card fixes shear, and the dial then moves the other two. What each is worth alone:

| Drape coefficient, 15 mm | Shear 8 → 150 N/m | Twist 0 → 2 | Rub 0.6 → 0 | All three |
|---|---|---|---|---|
| Stiff woven | 82 → 84 | 77 → 88 | 71 → 89 | 62 → 92 |
| Silk satin | 49 → 54 | 44 → 58 | 38 → 59 | 32 → 67 |
| Chiffon | 36 → 45 | 34 → 47 | 30 → 46 | 24 → 58 |
| Soft knit | 24 → 28 | 23 → 31 | 19 → 31 | 17 → 39 |

### The same at any mesh

A fold can only turn at a mesh edge, so a coarse mesh folds too easily and hangs too low. How many times stiffer the bending has
to be for a mesh to drape like one of 7 mm:

| | 10 mm | 15 mm | 20 mm |
|---|---|---|---|
| Silk satin | 1.33 | 1.70 | 2.32 |
| Chiffon | 1.35 | 1.70 | 2.42 |
| Viscose jersey | 1.20 | 1.49 | 2.03 |
| Soft knit | 1.28 | 1.62 | 2.12 |
| Stiff woven | 1.20 | 1.25 | 1.55 |
| **1 + (h / 19 mm)², built in** | 1.28 | 1.62 | 2.11 |

With that built in, one material on every mesh:

| | 7 mm | 10 mm | 15 mm | 20 mm |
|---|---|---|---|---|
| Silk satin | 51.2 | 50.2 | 49.9 | 48.8 |
| Chiffon | 38.6 | 37.4 | 37.8 | 36.1 |
| Viscose jersey | 17.6 | 18.1 | 18.1 | 17.9 |
| Soft knit | 25.3 | 25.3 | 25.4 | 25.2 |
| Stiff woven | 78.5 | 79.8 | 84.2 | 85.3 |

**The tuner does the rest, unasked.** Every material belongs to a card and a mesh. The page takes it from the 18 results it comes
with, or from this device, or tunes it there and then in the background, starting from the same card at another mesh if there is
one. Until that is done the cloth moves with what it started from, and the page says so. Results are thrown away when the engine
changes: they carry a fingerprint of it.

## Mixed demo

30 × 40 cm of each, over a 16 cm cylinder, 0.6 kg in each hem.

| | Woven stretch | Knit stretch | Woven load | Knit load |
|---|---|---|---|---|
| Sewn across the top | 0.160 % | 4.63 % | 20.6 N/m | 20.6 N/m |
| Sewn down the middle | 0.202 % | 3.36 % | 26.1 N/m | 15.0 N/m |

Two layouts, because one cannot show both things asked for. Sewn end to end, the two sides are in series and must carry the
same load, so the map shows who stretches. Sewn side by side they share the load, and the woven takes 1.7 times as much.

These are the JavaScript solver's at 20 iterations. WebGPU gives 4.64 % and 0.160 % across the top. At eight iterations the knit
stretches 4.67 %: friction lets the cloth rest anywhere in a small range.

## Speed

1 m² of cloth, half woven, half knit, dropped over a 30 cm cylinder.

**On the phone:** iPhone Duo, Safari 27.2, Low Power Mode off, Dec 22. Two substeps of ten iterations a frame, no self-collision. The
page never runs faster than 60 steps a second, so "could do" is what the solve and the drawing would allow without that cap.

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
- **Recommended mesh: 10 mm** for up to 1 m² of cloth, with self-collision too. A whole garment has two to four times that. Drawn out
  along the lines above, 4 m² at 15 mm is about 40 fps without self-collision and about 28 with it.
- **This table was measured before the softer drapes and the threads went in.** The mesh now has 13 % fewer points for the same edge,
  each costs more, and there are eight iterations where there were ten. Timed here in Safari's engine that comes to the same from
  20 mm down, so the JavaScript half of the table stands. WebGPU has not been timed with threads. Running the page's benchmark on
  the phone again would settle both, and would replace the estimates below.

**With self-collision** (JavaScript only). Timed here in Safari's engine and turned into the phone's by how the two compared above.

| | Points | Here, without | Here, with | On the phone, with, by estimate |
|---|---|---|---|---|
| 1 m² at 15 mm | 4,622 | 16 ms | 19 ms | 11 ms, 80 fps |
| 1 m² at 12 mm | 7,222 | 26 | 36 | 17 ms, 55 fps |
| **1 m² at 10 mm** | **10,201** | 35 | 48 | 20 ms, 45 fps |
| Flounce at 10 mm, landing | 2,176 | | 24 | 16 ms, 55 fps |

**Iterations by the clock.** Eight a substep are enough to keep every cloth on the body. What more of them buy is calm: silk satin and
chiffon go on creeping at eight, take ten seconds or more to come to rest at twenty, and about five at forty. So the page spends the
time a frame has left (`pace.js`): from 8 to 40, aiming at 13 ms, and at 26 once nothing moves faster than 5 cm/s, when thirty
pictures a second look like sixty. 1 m² at 10 mm gets eight. A circle or a flounce at 10 mm gets about twenty while it falls and
nearly forty as it settles.

When each comes to rest that way, with the phone's frame times put in by estimate:

| Seconds | Circle, 10 mm | Flounce, 10 mm | Circle, 15 mm | Flounce, 15 mm |
|---|---|---|---|---|
| Stiff woven | 4.5 | 3.3 | 2.4 | 3.0 |
| Silk satin | 4.9 | 5.8 | 2.9 | 3.2 |
| Chiffon | 6.5 | 8.9 | 3.5 | 3.5 |
| Stretch lace | 2.9 | 4.6 | 2.3 | 2.5 |
| Soft knit | 2.7 | 6.2 | 2.3 | 2.3 |
| Viscose jersey | 2.7 | 3.0 | 2.4 | 5.3 |

At 20 mm each of them takes 2 to 4.

**This server, for comparison:** one core of a 2.1 GHz Xeon, plain JavaScript, no self-collision, the first round's engine. The phone
takes 0.4 to 0.5 times as long as JavaScriptCore here from 15 mm down, and 0.3 times as long as Node, so a speed measured here can
be turned into one for the phone.

| Mesh edge | Points | Node (V8) | JavaScriptCore, Safari's engine | Whole page in WebKitGTK, software drawing |
|---|---|---|---|---|
| 30 mm | 1,312 | 6.4 ms | 4.9 ms | 48 fps |
| 20 mm | 2,927 | 14.4 ms | 9.9 ms | 35 fps |
| 15 mm | 5,206 | 23.7 ms | 15.8 ms | 27 fps |
| 12 mm | 8,110 | 34.8 ms | 24.2 ms | 21 fps |
| 10 mm | 11,653 | 48.0 ms | 34.3 ms | 15 fps |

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

| Every frame counted, for 6 to 30 seconds or until it rests | Runs | Crossings |
|---|---|---|
| Circle 56 cm across over a 16 cm cylinder: the six fabrics and the loosest chiffon; 10, 15 and 20 mm; 8 to 40 iterations, and as many as the page would give it | 79 | 0 |
| Flounce, two full circles round a 10 cm limb: the same | 79 | 0 |
| Two sheets thrown flat at each other at 5 m/s each, soft and stiff, eight iterations | 2 | 0, each still on its own side |
| A soft sheet held along its middle and let go, so that its halves swing shut | 1 | 0 |
| For comparison, three seconds of the knit at 15 mm with self-collision off | 2 | 91 at worst on the circle, 322 on the flounce |

**What it took for layers to behave like cloth, and not only to stay apart:**

- **They come to rest.** Judged by speed alone, a pair at rest was let go in one step and caught in the next, for ever. Pairs are
  also judged by the forces on them. The knit circle now rests after 2.1 s, a viscose jersey flounce after 3.1 (15 mm, 20
  iterations). And halfway through a step, a pair that was pressing is not let go for being a twentieth of a millimetre too far
  apart: at eight iterations that is only an unfinished solve. Without that rule, 21 of 24 flounces in knit, jersey and lace were
  still trembling after 15 s, with it 8.
- **They slide as friction says.** Pairs are measured where a step ends and not where it starts, and friction is drawn from what
  each point has to carry. Three degrees past the friction angle a sheet speeds up at 0.525 m/s² where theory says 0.544. Three
  degrees under it, it creeps 0.3 mm in six tenths of a second.
- **They start uncrossed and unsqueezed.** The flounce used to start as two circles' worth of cloth pressed into a ring. Chiffon
  stayed jammed 9 cm up the limb with a third of its mesh folded sharply. It now starts in eight flutes, and falls to 4 or 5 cm
  below where it is held with 2 to 4 % folded sharply. (Threads solved end to end have since freed the other start too: it ends up
  hanging the same, a second or two later.)

**What it does not do.** Every cloth is 2 mm thick to itself. It runs on the JavaScript solver only. And it keeps cloth from
crossing, it does not undo a crossing: the cloth has to start out uncrossed, which a garment put together from its pattern has
to be made to do.

## Design, and what changed from the plan

- **Units are SI throughout.** Stiffnesses are N/m, bending is N·m, so a calibrated number can be checked against a
  textbook formula instead of only against the test it was tuned on.
- **Stretch is per triangle, not per spring.** Each triangle knows its warp and weft directions, so a pattern piece can
  have any outline, any mesh and any grainline.
- **WebGPU first, plain JavaScript as the fallback.** The page runs four small scenes on both and only trusts the GPU if
  they agree (below). A device that is lost, or a browser without WebGPU, goes on in JavaScript and says why.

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

### Threads and patches

On its own an iteration carries news one mesh edge, from point to point, and there is time for eight to forty of them. So two kinds of
parts are solved exactly as part of every iteration:

- **Threads.** Cloth is stiff along its threads and loose across them, so a pull runs along a thread. Every line of mesh points along
  the warp and along the weft is solved from end to end, on across seams (`layThreads` in `model.js`, `Threads` in `cpu.js`).
- **Patches.** Up to 40 parts of the cloth can each shift as one, which carries the large movements (`cutPatches`, `Patches`).

What four iterations leave of a step, and how far off a sheet is that has swung down from the horizontal for 0.3 s with eight:

| | Left of a step: patches only | both | Swing off by: patches only | threads only | both |
|---|---|---|---|---|---|
| Stiff woven | 15.8 % | 12.5 % | 3.3 % | 29 % | 2.0 % |
| Silk satin | 26.8 % | 10.2 % | 11.9 % | 44 % | 6.6 % |
| Soft knit | 10.2 % | 8.8 % | 0.1 % | 10 % | 0.1 % |
| Chiffon | 16.2 % | 6.2 % | | | |

**What threads are for is light cloth staying where it is.** Solved point by point, ten iterations left most of a chiffon's weight
hanging on the unfinished solve. The body felt 0.3 to 0.7 of it, friction was as much too weak, and the cloth went round the cylinder
and off. With threads it feels 0.96 to 1.04 once it has landed, at eight. How far the seam of two pieces ends from the top of the
cylinder, 10 mm mesh, nothing in the hems:

| | Patches only, 10 iterations | 20 | Threads and patches, 8 | 40 |
|---|---|---|---|---|
| Chiffon and stretch lace | off after 2.9 s | off after 5.5 s | 2 mm | 2 mm |
| Silk satin and chiffon | off after 3.4 s | off after 7.8 s | 10 mm | 2 mm |
| Silk satin and soft knit | off after 3.3 s | 7 mm | 0 mm | 1 mm |
| Silk satin and stretch lace | off after 3.9 s | 52 mm | 19 mm | 1 mm |
| Stiff woven and soft knit | 9 mm | 6 mm | 26 mm | 0 mm |

An iteration costs a third more for it, so a frame of eight takes up to a fifth longer than one of ten did. Bending is not in the
links between the points of a line, only in each point's own share.

### Contact, friction and folds

**Contact.** A point counts as touching if the force on it would push it through against its own stiffness. Judged by its mass
alone, points that only hover are dragged to the wall and let go again, and the lightest cloth never stops trembling: silk satin
sewn to chiffon was still moving at 5 cm/s after 8 seconds and had slid 9 cm, where it should have stayed within one (10 mm, eight
iterations). No point moves faster than 10 m/s: without that cap, ten times the card's load put on all at once ran away in 3 tries
of 12 instead of recovering.

**Friction pressure** is the push that would balance each point, including what the unfinished solve still owes. Reading it
from the contact spring alone made sliding cloth stop in half the distance. Millimetres slid along a cylinder:

| | Converged | 20 iterations | 8 iterations |
|---|---|---|---|
| Woven, thrown at 0.8 m/s | 81 | 83 | 87 |
| Woven, 0.4 m/s | 25 | 23 | 25 |
| Knit, 0.8 m/s | 71 | 72 | 54 |
| Knit, 0.4 m/s | 23 | 23 | 22 |

**Folds are measured afresh every substep.** A frame old, the extra stiffness of sharp folds can feed them more than they lose, and a
few points tremble for ever.

**Stitched points are one point.** Stiff springs between them gave load spikes along the seam. Where the two sides have different
numbers of points, springs are still used.

### Does the GPU agree?

`checkGpu()` runs a woven sticking out of a clamp, a weighted pair cut on the bias, a knit sliding along a cylinder and a limp cloth
folded sharply, on both solvers. The page refuses the GPU at 2 % disagreement. Faults planted on purpose:

| Correct | Weft +20 % | Warp +20 % | Shear +20 % | Bending +20 % | Friction +20 % | Wall 0.75 mm low | Gravity +5 % | Air drag +50 % | Sharp folds left out | 20 % weak |
|---|---|---|---|---|---|---|---|---|---|---|
| 0.02 % | 18.4 % | 18.3 % | 32.0 % | 13.6 % | 33.7 % | 7.2 % | 5.0 % | 4.5 % | 15.4 % | 2.8 % |

## Limits

- **Eight iterations show on light cloth.** That is what 1 m² at 10 mm gets on the phone. Silk and chiffon go on creeping, up to 5 cm/s
  at the hem, and cloth with nothing in its hems lands up to 26 mm from where it should (table above). With 0.6 kg in the hems it is
  half a millimetre. What the solve leaves undone is smooth movement of whole folds, wider than a thread and smaller than a patch, so
  smaller patches are the thing to try.
- **One phone.** WebGPU has run on the iPhone Duo and on two software adapters, Chrome's and Firefox's (wgpu, through Deno). Those two
  agree with JavaScript to 0.02 % as the engine is now. The phone agreed to 0.1 % before the drapey end and the threads went in, and has
  not run it since.
- **Self-collision runs on JavaScript only,** with one thickness of 2 mm for every cloth.
- **Stretch on the bias is a guess without a bias strip.** The dial finds it from the drape, and drape hardly depends on it. The stiff
  woven comes out with a shear of 26, 18 and 15 N/m on the three meshes. A 45° strip on the card settles it for all of them.
- **The ends of the dial are a guess.** Its middle is from published Kawabata figures. How far it goes either way is not.
- **Stretch is a straight line** through the card's one load.
- **Sliding cloth stops up to a quarter too soon or too late** at eight iterations, 6 % at twenty. Cloth that holds still is exact.
- **Folds past 60° come out up to 11 % soft,** and up to 12 % stiff along the mesh's own diagonals.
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
- each piece has to be meshed along its own grain: `spin` in `meshPiece`, the same angle as `grain` in `buildCloth`. Threads are solved
  along lines of the mesh, and a mesh laid at another angle has none that follow them
- the pieces need a starting place round the body, uncrossed and not squeezed
- the materials come from `Fitter` (`fit.js`), which wants a card and the mesh edge and does the rest

## Where things are

| | |
|---|---|
| `draper/sim/cpu.js`, `draper/sim/gpu.js` | the two solvers |
| `draper/sim/self.js`, `draper/sim/search.js`, `draper/sim/crossings.js` | self-collision, its search, and the count that judges it |
| `draper/sim/model.js`, `draper/sim/mesh.js`, `draper/sim/collider.js` | cloth from pieces and seams, outlines to triangles, the body |
| `draper/sim/card.js`, `draper/sim/tests.js`, `draper/sim/calibrate.js`, `draper/sim/calibrated.js` | the cards and the dial, the virtual lab tests, the tuner, its stored results |
| `draper/sim/library.js`, `draper/sim/fit.js` | what this device keeps, and which material a card gets at a mesh |
| `draper/sim/scenes.js`, `draper/sim/bench.js`, `draper/sim/pace.js`, `draper/sim/view.js`, `draper/sim/worker.js`, `draper-sim.html/.css/.js` | the page |
| `tools/draper/calibrate.mjs` | tune a card from the command line; `--write` tunes the six again and stores them |
| `tools/draper/bench.mjs` | the solver's speed without a screen |
| `tools/draper/verify-sim.mjs` | the bars and the privacy rule; `--negative-control` breaks a copy 55 ways and wants each one noticed |
| `tools/draper/verify-sim-page.mjs` | the page in Chromium, WebGPU included; `--negative-control` breaks it 14 ways |

`verify-sim.mjs` runs in CI (`draper-sim-gate.yml`). The page check wants a browser with WebGPU and is run by hand. After a change to
the solver, the lab tests or a card, run `calibrate.mjs --write`: the gate fails until the stored results are the new engine's.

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
- **Dec 22** The drapey end. Silk satin was out of reach because it was dropped and not let down, because a cantilever feels threads
  rub and draped cloth does not, and because of the mesh. Sharp folds, too easy until now, are right as well. All six cards converge.
- **Dec 22** One material for every mesh to within 2.5 points for drapey cloth, and the tuner for the rest, by itself, in the background.
- **Dec 22** Cards of the user's own on the page, kept on the device. The privacy rule is now held by the page's policy and two gates.
- **Dec 22** Repeating the crossing runs for this document showed light wovens sliding off at ten iterations. Cause and cure measured,
  the cure to be built next.
- **Dec 23** Threads solved end to end, in both solvers. Light wovens stay on the body at eight iterations. The document had said that
  twenty used to be enough; that was so at 15 mm and not at 10. All cards tuned again, in a third less time.
- **Dec 23** Cloth that hardly moves gets twice the time for a frame, which lets it come to rest instead of creeping on.
- **Dec 23** With the better solver, seven of the faults planted in the gate no longer did any harm its checks could see. Those checks
  now measure what each rule is for: two sheets thrown at each other, the closed threads of a sleeve, layers dropped halfway through
  a step, the lightest cloth on the body, how a flounce starts, and how smoothly the droop of a strip follows its stiffness.
