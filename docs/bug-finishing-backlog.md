# /bug finishing backlog

The checkpoint for the finishing pass on `/bug` (Eva's brief, Dec 22). Read this first when resuming. The rules are in
`bug-project-design-doc.md`: §0 and every invariant in §2 bind each item.

**Status: RULED (Eva, Dec 22).** Direction 3, HYBRID. The list is approved as written and runs without further stops. Item 1 also
fixes the prototype's faults (walls under the floor, #9's square rim points, faceted hole edges) and runs the full gate. The
default print size was left as an unfilled choice between 72 and 105 mm, so the 72 mm default stands; the cutouts are checked at
both. Moving it is one default, open for Eva.

## The four cutout directions (built as a prototype, measured)

The prototype's code was `tools/bug-cutout-proto/` (PR #682; removed once `bug-cutouts.js` shipped). All four go through the one model and both exporters. Floor 1.0 mm, smallest hole
1.5 mm, default bug at a 72 mm wingspan. "Walls" is the narrowest wall measured between two holes, then between a hole and
the wing's edge.

| Direction | Holes a side | Wing area cut, fore / hind | Walls (mm) | Smallest hole (mm) | Triangles | At 105 mm span |
|---|---|---|---|---|---|---|
| 1. Organic venation | 17 | 42 / 45 % | 1.01, 0.91 | 1.58 | 140,144 | 27 holes; web at the root 1.22 to 1.77 mm |
| 2. Ground plan | 18 | 15 / 14 % | 1.15, 1.01 | 1.48 | 127,312 | 28 holes |
| 3. Hybrid | 24 | 39 / 40 % | 1.01, 1.00 | 1.48 | 161,520 | 36 holes; spots 1.6 to about 2 mm |
| 4. Current HOLES | 16 | 49 / 52 % | 1.16, 1.02 | 1.5 (its setting) | 95,376 | 20 holes |

- All four survive printing at 72 mm. Three walls in the prototype come out just under the floor: 0.91 mm (organic, at a
  scallop notch) and 0.99 / 0.97 mm (ground plan and hybrid on #58). Item 1 brings every wall to at least 1.0.
- At 72 mm the web is near the floor everywhere (1.22 mm at the root, 1.00 at the margin), so its taper barely shows. At
  105 mm it runs 1.77 to 1.16 on the forewing and reads.
- Gate row clauses (`verify-bug.mjs --rows`) on the default, library #9 and three-pair #58: 6 of 9 pass every clause. The
  three failures are all #9, all clause E3 (4 rim points left square on the forewing).
- Recommendation: 3, hybrid.

## Backlog

Size: S is under half a session, M about one, L more than one. One PR per item, or a small group. Every item: gate and
negative control green, before/after renders in the PR, this file updated after the merge.

| # | Item | What changes | Why | Verified by | Size | Status |
|---|---|---|---|---|---|---|
| 1 | Cutouts: the chosen direction in the builder | `bug-cutouts.js` and the triangulator move into the site; the plan reads the other wings' outlines through a real argument; walls held at the floor everywhere; hole edges sampled finely enough to read as curves; the rim defect on #9 fixed | The current holes read as a maze | New gate family: walls and holes measured off the emitted model, every hole corner at least 0.75 mm radius, spot row even and inside the margin band, no hole over or under another wing. A mutant for each. Rows: default, 6 library shapes, a 3-pair entry, tail, 4 pairs | L | done, `b3a57f4` |
| 2 | Cutouts: speed | Plan time from 0.4–1.5 s a bug to under 0.3 s; a dragged slider draws the plan at a coarser step, the full plan on release | The prototype is too slow to drag | Timed before/after; the released model equals a fresh build | M | done, `b3a57f4` |
| 3 | Cutouts: controls and default | One choice: Solid / the new direction / Mesh (the current HOLES) / Ridges. Sliders: openness, web width, spot size, smallest hole. The default bug gets the new cutouts. Old designs load as saved | One finished look on load; the wing now has 12 vein sliders | Saved v8 designs build bit-identically; design version 9 round trip; mutant | M | done, `b3a57f4` |
| 4 | Scallops drawn as curves | The scallop is sampled finely with round lobes, and fades in and out at its ends | Each lobe is 3 or 4 straight chords, visible in the SVG and the print | Turn per vertex on a scalloped margin; saved designs keep the old scallop | S | done, `ea752f5` |
| 5 | Antenna tips | A smooth club that closes in a round tip, no spike; 20 sides instead of 10; a thinner shaft where the floor allows | A 10-sided bulb with a cone stuck on it; in the SVG the spike separates into loose specks | Turn along the club's profile; SVG antenna is one loop with no speck; mutant | S | done, `ea752f5` |
| 6 | Wing-over-wing seam and root shading | Remove the stepped blocks along the forewing's trailing edge near the body, and the dents where the wing sinks into the body | Visible in every 3/4 view | Curvature of the skin across the blend; junction clauses JB1–JB3 unchanged | M | done, `ea752f5` |
| 7 | Library outlines: costa bumps | The notch on the leading edge beside the head on #4, #9, #47 and any others like it is smoothed. Nothing else on the shape moves | Leftovers of the image fit; they read as mistakes | Outline moves only within the bump; before/after sheet of every shape changed | M | done, `ea752f5` |
| 8 | Legs | Tapered joints instead of balls wider than the leg; tarsus ends in a point without a collar | Bee and spider read as ball-and-stick | Joint radius against the segments it joins; floor; mutant | S | done, `ea752f5` |
| 9 | 3D material and light | Softer key light, a fill from below, contact shading; wing and body as two close materials instead of one flat pale green | The bug looks like foam: no depth on the wings | Renders only; exports byte-identical | S | done, `8c817d9` |
| 10 | Views | The bug fits the free area at every window size, phone included; 3/4 turned so the body reads upright; view buttons merged with Render / SVG in one bar | The phone crops both wings and hides the hindwings behind the panel; the bug fills under half the desktop view | Bounding box inside the free area at 1440, 1024, 390, checked in the browser | S | done, `8c817d9` |
| 11 | Panel regrouping | Order: Wings (shape, pairs, cutouts) · Body · Legs · Antennae · From a picture · Print · My designs. Each opens on its 2 to 4 main controls; the rest go under "More". Export stays fixed at the foot. The gallery shows 8 shapes and "Show all" | 4,866 px of panel; 56 thumbnails and file management come before the first body control | Every control reachable, each id unchanged; panel height; mobile gate counts drop and their DESIGN.md rows are deleted | M | done, `8c817d9` |
| 12 | Copy rewrite | Description and every label, tooltip and message in plain facts (table below). The read-out keeps size, triangles and problems; build statistics go | Labels are spec sentences; one shows a code constant | No label over 28 characters; a word list ("Phase", "ROOT_", "§") fails the gate | S | done, `8c817d9` |
| 13 | Final sheet | Before/after of the default and 4 library shapes, final panel screenshot; design doc section | Close-out | | S | done, `8c817d9` |

CI is near its limit (gate 23 of 30 min). The new rows and mutants go in a third parallel job, not on top of the two.

## Copy, before and after

| Now | Proposed |
|---|---|
| Phase 2 — body, legs, antennae, drawn wings with rounded edges, and venation. One 3D model; the SVG is … | Makes an insect or spider and exports it as an SVG or a printable STL. |
| Size — body length as a proportion of the wingspan | Body length |
| Width — slender ↔ stout (head, thorax and abdomen together) | Body width |
| Fine controls — head, thorax, abdomen, cross-section, segments | More |
| Terminations pointed — abdomen, tarsi, antennae (off: rounded ends) | Pointed tips |
| Segments — groove (incised lines) ↔ bulge (beaded) | Segment style |
| Reach — tucked under ↔ splayed out | Reach |
| Club length — of the antenna (0: a round knob) | Club length |
| Edge — thickness tapers root → margin (0: even slab) | Thickness taper |
| Edge — chamfer width to the floor at the margin (0: none) | Edge chamfer |
| Edge — round radius, × half the local thickness (1: full half-round bead; 0: square wall) | Edge rounding |
| Root — pinch where the wing meets the body (0: the straight root chord, 1: a neck at ROOT_NECK_AT_FULL of the drawn root) | Root pinch |
| Junction blend — fills gaps between wing and body narrower than about 2× this, and rounds the corners … | Body blend |
| Wing angle — the blade turned about its hinge, root kept square to the body | Wing angle |
| Stretch — chord scale of the drawn curve | Wing width |
| Tilt — dihedral / Tilt — pitch | Raise / Twist |
| Venation (Phase 2) / None (Phase 1 wings) | Cutouts / Solid |
| Smallest hole across — smaller cells merge | Smallest hole |
| Min feature diameter (STL floor) | Thinnest part |
| Click a shape to give the wings its outline — outlines only: the body, legs, antennae … | Sets the wing outlines. |
| Cut-safe SVG (one connected region) | One-piece SVG |

## Left out, on purpose

- The margin fringe (§9.7) stays undecided. The parked lace import (§3.7) stays parked.
- The fitter redesign for four deferred crops (§18.7) needs its source sheet attached.
- Eyespots with rings: the inner ring is an island and falls out of the print.
