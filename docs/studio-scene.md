# Scene 4 — the studio bay window, three cats, rain, and the hour

`/scene.html?scene=4` (`?dev=1` for the tuning harness, `?eyes=0` for the cats without eyes).
A real bay window drawn from its photograph, a perch graph, three black cats, permanent rain,
and the light of whatever time it is in Boston.

**Read the first two sections first.** "The cats redrawn, and the day" supersedes everything
older about how a cat LOOKS, how many there are, and the light. "The reference overhaul"
supersedes everything older than it about how the room looks and the walk.

## The cats redrawn, and the day (Dec 31, the second brief)

### OPEN: the eyes. Eva's to rule, not a session's
Classic silhouettes are usually eyeless. The large white eyes were what kept the cats readable
on dark furniture. Both are drawn by the same code: plain white almonds (the default, only
because the page had eyes before), or none (`?eyes=0`). The pair:
`node tools/shot-scene-studio-style.mjs <out.png> --set eyes`. Either way a cat turned away
shows no eyes (ruled Nov 5, still standing).

### Withdrawn
The cute-cartoon target of Nov 5: no visible legs, ring eyes, whiskers, the oversized head,
ears cut from paper to face the camera. The section "The visual style (Nov 5)" is history
except for: one ink fill, pure `#000000`, one winding, tangent bands, no eyes on a back view.

### What was wrong with the cats, ranked (from a sheet of every pose)
1. No legs: four stumps under a slab. Nothing said elbow, stifle or hock.
2. The trunk was a slab: no deep chest, no tuck; its outline was hull facets.
3. The head was a ball on a stalk, a third oversize, round from every side.
4. The tail was bolted on: it left the rump at an angle, one width all along.
5. Sitting was a straight ramp: no haunch on the floor.
6. In the air it was an otter: the stretch of a jump was missing.
7. The loaf was a sausage with a head at one end.
8. The curl was a lump.
9. Turning on the spot folded the body into a question mark.
10. The ears were thin spikes set far back, and differed by view.
11. The ring eye and whiskers did the work the outline should do.

### The cat now
- **The trunk is a run of sections** (`studio-rig.js`): a dozen named stations from the root
  of the tail to the back of the skull, each with a depth and a width, on one curve. Deep at
  the ribs, tucked at the loin.
- **The legs are the IK, on screen**: root, elbow or stifle, wrist or hock, paw, toes. A foot
  rolls over its toes. Every limit is soft (tanh, quintic), because a knee is a drawn point
  now and the continuity checks watch it.
- **The tail is the spine carried on.** The ears are leaves stood on the skull, so they are
  triangles from every side. A cat that sits or loafs lays its tail to the side where it is seen
  (`postureFor`): behind the body it read as a knot.
- Still one path and one fill. `STYLE` in `studio-draw.js` holds every proportion.
- **The walk was re-judged with the legs showing.** The body motion that stood in for them
  came down. A stride shortens with speed, a walk from a stand starts on the paw that lags
  most, and in a turn the paws step ahead of the body.
- `node tools/shot-scene-studio-poses.mjs <out.png>` draws every pose on one sheet: idles from
  five sides, the actions, a walk's phases, an up-jump and a down-jump. `--root <tree>` draws
  another tree's.

### Three cats
`jet` joins `ink` and `soot`. The rules were measured over an hour before any was relaxed:
- **Never two on one perch is KEPT.** With three cats on five perches and the floor no leg was
  ever blocked for want of room, and sharing the sill changed the pace of jumps by a seventh.
  A perch passed through on the way is held as well as the one at the end (it was not, before).
- An action every **4 to 10 s** across the room (was 5 to 12 for two).
- At most **two** travel at once; a click may send off a third.
- No two begin the same kind of thing within 4 s, two sleepers never wake together, and no two
  do one small action at once.

### The hour
`studio-light.js`. **The sun's height over Boston is computed from the clock** (the low-precision
solar position; within about a minute of the almanac), so there is no table of sunsets and no
time zone in it. Three states are rows of one table, by that height: **day** above 10°, **dusk**
between 2° and −5°, **night** below −16°, mixed smoothly between.

    seen = paint × (ambient + window + lamps) + lift

- **The palette is still one table, and it is the room by day**: at day the light is 1 and the
  lift 0, by branch. No second palette was made.
- `lift` is the dark's own colour. It holds every painted thing above the cats at night. **The
  cats are never multiplied by anything.** The darkest paint in the room, unlit, is 1.21 to 1
  against a cat; round a cat's outline at night the middle value is 1.5 to 2.1.
- **What reaches each place is worked out once per view** (`createLightMap`): a sight line per
  4 px out to the wall, floor, ceiling or sill, and there the light from each window and each
  lamp, less the furniture in its way. The hour only mixes those maps, so a scrub costs 1 ms.
- Furniture is lit part by part (its top, front and side each as it faces), kept per light.
- The street has its own light, lit windows behind the maple, and two streetlights that bloom
  on the wet glass.

**Scrolling moves the hour.** A day is about 4,400 px of wheel. Through sundown and sunup the
clock moves an eighth as far, so half the wheel's travel is mostly dusk. Let go and after 0.9 s
it eases back to now, the short way round.

**The lamps** (`LAMPS`, two rows): a table lamp on a side table against the left wall, its bulb
at 96 cm, and a floor lamp behind the chaise at 151 cm. They come up as the sun falls from 6.5°
to 0.5°.

**The art** (`ART`, eight rows): two pieces over the table lamp, six over the chaise. Each has an
`id`, a wall, a place, a frame, a mat and one of a few brushed ideas. A later session makes one
answer a click; nothing else knows how many there are.

**Chosen without a ruling:** the side table (the brief's "left surface"; the floor there is closed
to the cats); where the streetlights stand; dawn is lit as dusk is; the third cat's name; the
lamps' colour and reach; the pictures' subjects.

**Measured:** `verify-scene-studio.mjs` 52 of 52 (41 in Node, 11 on the page); `--negative-control` 27
of 27; `verify-scene.mjs` 145 of 145. Every program's worst velocity refinement ratio 0.52, its
acceleration 0.71; forepaws meet a surface at 0.29 cm/s at most. Over 25 minutes: 207 actions, 7.2 s
apart on average, a cat busy 89 % of the time, two travelling at once 6.9 %. A frame costs 4.1 ms in
the middle, 5.2 at p99, 7.4 at the worst (it was 2.6 at p99 with two cats and one light); laying
the paint afresh after a resize costs about 200 ms once.

## What existed, and what this extends

- **There are no sandpipers in the repo.** Scene 3 (the beach) publishes
  `swashYAt` / `highWaterYAt` "for birds later" and builds none, so there was no
  creature rig to extend. The only creature system is scene 1's koi (a steering
  school with a spine chain), which shares nothing with a legged animal.
- So the cat rig is new, built in the scene conventions: DOM-free modules plus one
  wiring file, the seeded stream (per-cat, carried in the cat's state so a snapshot
  replays exactly), shell-owned loop and input, `state()` / `__pump` test chrome,
  and a Node gate. Slot 4 (slot 2 is where `verify-scene.mjs` injects its probe).
- Shell change, two fields on the host: `dev` (`?dev=1`) and `panel()` (a
  container mounted inside the stage). No scene module reads `location` or touches
  `document`; the shell's listener count is unchanged.

## Files

| file | owns |
|---|---|
| `scene/studio-room.js` | the camera, the room constants, the FURNITURE, LAMPS and ART lists (data), the perch NODES and EDGES, route finding |
| `scene/studio-cat.js` | one cat: channels, eased tweens, foot planting and the gait, every program (up-jump, down-jump, step across, actions) |
| `scene/studio-rig.js` | the drawable skeleton: a trunk of sections, two-bone IK legs with a foot that rolls, a 3-D head, the tail |
| `scene/studio-light.js` | the hour: the sun over Boston, the three states, what the windows and lamps reach, the scroll clock |
| `scene/studio-cats.js` | the director: three cats, the room's clock, the mirror rule, the shared floor, clicks, dozes, the dev scrub/replay |
| `scene/studio-paint.js` | how a mark is made: LINE, MASS, the recorder and replay, all over scene 3's `brush`; the PALETTE table |
| `scene/studio-backdrop.js` | everything that never moves: the street, and the room (its canvas is open where the glass is), painted once per resize and laid in the hour's light |
| `scene/studio-rain.js` | the rain beyond the glass and the water on it, a pure function of the rain's clock |
| `scene/studio-draw.js` | the front plane: furniture and cats in one painter's order; the silhouette |
| `scene/studio-dev.js` | the `?dev=1` harness and overlay — the only DOM module, fenced to its container |
| `tools/verify-scene-studio.mjs` | the gate (Node + browser; `--negative-control`, 27 mutants) |
| `tools/shot-scene-studio.mjs` | the key-frame contact sheets → `docs/img/studio-cat-jumps.png` |
| `tools/shot-scene-studio-poses.mjs` | every pose a cat can be in, on one sheet |
| `tools/shot-scene-studio-style.mjs` | every cat on every surface at any hour, with how well each reads there; `--set eyes` for the open question → `docs/img/studio-cat-style.png` |
| `tools/record-scene-studio.mjs` | moving pictures: the director at real speed, a walk or a leg at 240 Hz, the wheel through a day, and stills by the hour (exact frames, the shell paused; videos are NOT committed) |

## The reference overhaul (Dec 31)

Every earlier session built this room from written descriptions. This one had photographs.

**The state it was found in.** Room shell, brush treatment, perch graph, two cats, the
director and the dev harness were built. **Rain was not**: no module mentioned it.

**What was wrong, ranked by how much it hurt:**

1. The walk: a stiff skirt sliding. A rigid back, a bolted-on head, a fixed hook of a tail,
   the paws hidden.
2. The wrong windows: a mullioned grid where the real ones are one-over-one sashes.
3. The wrong bay: a 200 cm centre and 45° wings, no reveal.
4. The floorboards ran across the room; they run toward the window.
5. The room was too squat and the sill too high.
6. No curtains.
7. Values inverted: brown outline trim, where the woodwork is white paint told by shadow.
8. The view was a green blur.
9. The furniture was boxes.
10. Three lines for a deep moulded cornice; no panels, no radiators.
11. No rain.

**The room, measured.** The camera was solved from the photograph against the cornice foot
(300 cm): 136 cm high, 378 cm from the wall plane. From it: the opening 278 cm wide with a
39 cm reveal; the bay 97 cm deep in **three nearly equal facets (104 / 108 / 104 cm) at
34°**; glass 74 cm wide from 62 to 266 cm, the meeting rail at 162; sill at 60; ceiling at
322; the cornice projecting 23 cm. **The boards do not curve with the bay** (the brief
asked how they do): they run straight to the window, and only the mahogany border turns.

**The walk is in the body now** ("THE WALK, AS SEEN" in `studio-cat.js`, `cat.life`). The
gait, the planted feet and the IK are kept; a layer of offsets says with the body what the
legs no longer can:
- each end of the back rises over a planted leg and falls onto the next, half a bob apart,
  so the back see-saws; it lingers at the bottom, which is the weight;
- hips and shoulders swing over the bearing leg; the spine bends into a turn; the body
  leans back at a start and forward at a stop, and rocks once;
- the head is carried low and follows the shoulders late;
- **the tail is a chain of six links**, each following the one before, so a turn runs out
  along it after the body has made it and swings past;
- the stride is 24 cm (was 20; 18 when stepping over a gap) and a paw lifts 5.4 cm.
It moves nothing in the world and is zero on a cat standing still.

**~~The silhouette is hung on its legs~~** (superseded by the second brief: the legs are drawn). Each half of the body is one
hull of its spine, two leg masses, two shoulder blades (or haunches) and the belly, so a
step lifts the line of the back. Each mass follows its paw; a short stub joins them. A
planted paw stands below the body and one picked up goes into it. The two DRAPES and the
belly fillet described under "The visual style" are gone; every ruling there stands (one
ink, no legs, ring eyes, no eyes on a back view).

**The jumps**, judged on the silhouette: phases, apex rule and forepaw-first are kept.
- A lander looks up and ahead at touchdown. It used to keep looking at its landing spot, by
  then between its own feet, which hid its ears.
- A down-jump over a gap too long for its drop is pushed off, just enough to keep the
  crossing under `HOP_SPEED` (290 cm/s). In the corrected bay the chairs stand 73 cm from
  the sill and 15 cm below it: a pure step-off crossed that at 17 m/s.
- The painter's order judges a cat paw by paw, so one reaching off the chaise is no longer
  covered by it for a few frames.
- Loafing and sleeping cats lay their tails down.

**The rain** (`studio-rain.js`). Always on: no clear state, no toggle. Three distances of
falling strokes, and on each window 44 clinging beads and 5 runs that hang, slip, and
leave a trail that breaks up. It is a pure function of one clock, so it has no first
frame and no seam. Intensity wanders between 0.66 and 0.90 on periods of 43, 71 and
113 s. **Reduced motion runs the clock at 0.22; it does not stop.** The rain has its own
canvas between the street and the room, clipped to the glass: nothing inside is wet.

**Chosen without a ruling:**
- The sill is 25 cm deep and continuous round the corners, so a cat can walk it. The real
  one is shallower.
- The chaise is not in the photographs; it stays, as staged furniture. The dress form, cat
  tree, glass cloche and wisteria were left out. The windows are shut, because it rains.
- The chairs' carved backs and the painted table top follow the photographs; the chairs are
  turned out half a radian so a cat has somewhere to land.
- Rain falls far slower than water does: it is a drawing of rain, seen from indoors.
- Reduced motion slows the rain only; the cats are as they were.

**The floor > sill route** costs `0.8 + 0.8 (rise/30)^2.5` now. At the corrected heights the
old curve sent a third of the trips straight up; it is 2 % again.

## The motion, and where each rule of the brief is kept

- **Up-jump** = notice → approach (walk to a launch spot squared up; from the floor
  the standoff is `0.42 × rise` from the target's edge) → gather (500–1200 ms,
  weight back, haunches down, head locked, tail twitch, sometimes a hind tread and a
  butt wiggle; sometimes +300 ms hold; sometimes an abort and a re-gather) → launch
  (80–120 ms, a Hermite from rest into the arc's initial velocity) → flight → touch
  → compress → recover → settle.
- **The flight is solved, not tweened.** Given the planned T (250–450 ms by height)
  and the apex (drawn 15–25 % of the rise above the landing surface), gravity is
  solved and held constant along the arc; horizontal speed decays under a light drag
  (near-linear, measurably not linear). The landing pose is solved so the posed
  forepaw meets the target surface exactly at T, then the hind paws are swung down
  60–100 ms later. Forepaw-first is a construction, and the gate measures it off the
  paw heights, not the event log.
- **The arc reference** is the body centre less 21 cm (the standing centre height),
  i.e. "where the paws would be" — the quantity the apex rule is measured on.
- **Down-jump** is its own program: notice → approach → peer → reach (forepaws over
  the edge) → pour (the body tips nose-down over the edge, hind paws still planted)
  → fall (true free fall, 981 cm/s², hind paws leave last) → touch → a deeper,
  longer compress → recover → settle.
- **Step across** (table ↔ sill, 4 cm, a 10 cm gap) is *walked*: the gait plants each
  paw on whichever surface is under it, and a paw that would land in the gap is
  carried over or held back to the nearer edge.
- **No linear easing anywhere**: there is no linear ease to ask for (`tween()`
  throws), walking speed surges with the gait, turns are springs. The gate samples
  every channel of every program at 1/240 s and fails on a run of constant
  non-zero slope; it caught one (a turn-rate cap I added), which is why it is gone.
- **Feet do not slide**: a lateral-sequence walking gait (HL → FL → HR → FR, quarter
  cycle apart, landing half a stride ahead) and a threshold shuffle at rest, with a
  stance minimum so a diagonal pair cannot starve the other.

## The continuity pass (Nov 5) — one curve per channel, every seam C2

Eva's brief after viewing #493: motion was not smooth, stillness was the default,
and four defects. What changed, and where it is kept:

- **Tweens carry velocity.** `tween()` builds quintic Hermite segments (position,
  velocity and acceleration at both ends); the first segment starts from the
  channel's own rate (`chanRate`: the running segment's derivatives, else what the
  last step measured), waypoints take PCHIP velocities, and only the true ends rest.
  An ease name is now a SKEW on the quintic (`out`, `in`), which keeps the end
  derivatives — so "ease-out" means "arrives slower", never "starts from rest".
- **The free body is data.** In a jump or drop the body's s / y / pitch / length are
  chains of pieces on the cat (`seg`, `glide` under drag, `ballistic` under constant
  gravity), each piece handed the previous one's state at its start, so the push →
  arc → landing seams are C2 by construction and scrub/replay stay exact.
- **The landing is set down, not stopped.** At touchdown the descent continues from
  the arc's own velocity into the crouch in the longest time that stays monotone,
  the forward travel stops in the longest time that does not roll back, and the
  cat is grounded only at the end of recover, at rest. The forepaws swing in the
  last 70 ms of the arc as world-space curves that arrive at rest exactly at its end
  (measured contact speed ≤ 0.37 cm/s); the hind paws peel off at liftoff starting
  from minus the hip's velocity, so they leave at rest instead of being dragged.
- **Paws are continuous arcs.** A swing starts from the paw's own velocity and
  acceleration and ends at rest; its lift vanishes with two derivatives at both ends.
  A step that would over-reach on the gait's schedule is taken early (≥ 3 paws down).
- **No knee flips.** The leg IK's reach is a soft (tanh) limit from 0.86 to 0.985 of
  the leg's length, the same at the folded end, and the scapula/hip slide takes the
  rest — so the knee's motion is continuous in acceleration even at full stretch.
- **The witness is refinement, not a threshold.** Every drawn point (spine, head,
  each knee and paw, the tail tip) is simulated at 1/960 and 1/1920 s; the largest
  per-step change of velocity (and of acceleration) must halve when the step halves.
  A seam reads ~1. Covered: all 21 edges and a chain of nine back-to-back actions.

**The ambient spec, revised** (`studio-cats.js` header):
- a deliberate action every 5–12 s across the PAIR (the pair clock), chosen for the
  cat and its surface: walk somewhere on the floor (wander), sit, look, groom,
  stretch, reposition, a jump, a doze; an action often chains a follow-up;
- both cats may move at once, but the second may not start the same KIND of thing
  within 4 s (`MIRROR_WINDOW`), and a small action is never done by both at once;
- the floor is shared; two cats on it keep `FLOOR_APART` (55 cm) at rest, at a
  walk target, a landing and a launch, and a walk never passes the other cat;
- a doze is 8–20 s and ends on its own; a sleeper wakes before it moves;
- every other surface still holds one cat, and no position is ever set directly.

**The four defects:**
1. **White seams in the silhouette.** A cat is now ONE ink fill (tail, spine, neck,
   near legs, head, muzzle, ears), every subpath wound one way, and every capsule is
   built on its true external tangents (a band on the perpendicular leaves a sliver
   where it meets a disc of a different radius). The far legs are a separate lighter
   fill underneath, on purpose. Not reproducible in headless software raster before
   or after; removed by construction and gated (`draw/…one-ink-fill…`).
2. **Leg over-reach on the pour.** The pour's reach point moved 3.5 cm back from the
   edge and 0.5 cm up (`solveDownJump`), and the IK's soft reach takes the rest;
   largest limb shortfall now 0.60 cm on sill > floor.
3. **The sill's top edge** stopped short of the back wall; it is now cut at the
   wall plane, its aprons follow it, and a nosing line marks the edge.
4. **The chaise** did not read as one: its raised end is now at the bay end, the
   cushion, end and low back are separate parts, and the painter's order is by
   SEPARATING PLANES per part (a cat is in front of a part if it is on the camera's
   side of one of the part's camera-facing faces, or above its top), so a cat on,
   beside, or behind it is drawn correctly.

## The visual style (Nov 5) — WITHDRAWN Dec 31, kept as history

Eva's brief: one pure black fill, no outline, no shading; NO VISIBLE LEGS (paws only
as nubs); large white ring eyes visible down to profile; ears as sharp triangles; three
fine white whiskers a side; a thick tapered tail; soft rounded proportions. Only
`drawCat` changed (plus the head reporting its own frame from the rig) — motion, the
director, the perch graph and the IK are untouched, and the gate's motion checks read
identically.

- **The body is the spine's discs plus two DRAPES**: each the convex hull of the lower
  half of every torso disc and one pair's paws (fore, hind). Each covers the whole torso,
  so their union reaches the surface as one mass with a shallow arch under the belly. The
  arch's V is rounded by a fillet (a fan of triangles from the crossing to the near arc of
  a 3.2 cm circle). The paws are 2 cm nubs, the drape's foot 2 cm above them so they read.
  The legs are solved and discarded at draw time; no knee or joint survives.
- **Proportions** (all drawing-only, `CAT_STYLE` in `studio-draw.js`): spine discs ×1.1,
  head and everything on it ×1.34 about its centre, a small muzzle (×0.8), tail 2.5 → 0.8 cm.
- **Ears are cut from paper facing the camera**: the rig's ear is a flat triangle seen
  edge-on head-on; the drawing keeps its base and tip but gives it its true width across
  the screen line, the tip at least 1.35 base-widths out.
- **Eyes**: pure white rings (1.6 cm, stroke 0.45 cm, never under 1.4 px), drawn while
  the eye faces the camera down to 0.15 past profile — head-on, three-quarter and profile.
  Foreshortened to no less than 0.62 of their width, kept inside the head disc; two rings
  that would touch are one eye seen past the other and the nearer is drawn alone. Shut:
  a white arc. **A cat with its back to the camera shows no eyes — RULED (Eva, Nov 5):** a
  cat whose face is turned to the window shows no eyes. Do not add eyes to a back view.
- **Whiskers**: three a side from the cheek, fanned, while that cheek faces the camera.
- **Ink**: `#000000`, never lightened. **The same path is also stroked 1 px in the same
  ink**: Skia's analytic antialiasing leaves a faint seam (~7 % short of full cover) along
  an INTERNAL edge of an overlapping nonzero path — measured on a 2× headless raster, on
  `main` too (198 seam pixels on one back-view still). The stroke takes the stills from 344
  seam-like pixels to 40 (the remainder is whisker and eye antialiasing). One path, one
  fill, every subpath one way and every capsule band tangent, as the gate requires.
- **Measured**: `node tools/verify-scene-studio.mjs` 44/44, the frame-cost check reading
  p99 3.8 ms, worst 6.9 ms over 40 s (was p99 1.2 / worst 2.1 — the hulls and the stroke;
  the bar is 8 / 16.7). The mutant `the-silhouette-is-two-fills` was re-anchored onto the
  new code (no mutant added). Sheets: `docs/img/studio-cat-style.png` (every surface ×
  five poses) and `docs/img/studio-cat-jumps.png` (re-rendered: the up-jumps and the
  down-jump through their extreme frames).

## The room treatment (Nov 9) — brush and palette

Eva's brief: the room is DRAWN, not filled. Only `studio-draw.js`'s room and furniture
marks changed (and the cat's shadow tint, now a palette entry); the motion, the
director, the perch graph and the cat's silhouette are untouched.

- **One brush, scene 3's.** Every room mark goes through `brush` in `beach-brush.js`,
  imported, never forked: a tapered stroke whose width swells along its length, laid in
  two or three overlapping passes when it is long. The one change there is that the
  shared `P.runs` buffer GROWS rather than being replaced in `ensureField` — the change
  its own header asked for once `brush` had an outside caller. For scene 3 alone the two
  forms are the same buffer (`ensureField` runs first, at its constant), so scene 3 draws
  identically; `node tools/verify-scene.mjs` holds its pixel controls.
- **Three kinds of mark**: a LINE (a stroke along a projected edge — frames, sash bars,
  crown, chair rail, baseboard, corners), a MASS (a solid fill whose every edge is also
  stroked in its own colour, so the boundary is a brush edge — the floor, the walls'
  wash, each face of the furniture), a CUT (a stroke in the bare paper colour — a few
  boards catching the window, the lit near edge of a furniture top). Light areas are the
  paper left bare: the ceiling, the sky, the sill's top and apron.
- **Beyond the glass** is one plane 11 m out, projected and clipped to the three panes:
  a few pale blocks with no detail fading out at their tops, soft green crowns and a
  hedge line as radial-gradient discs (no blur filter, which not every canvas has).
- **Every stroke is drawn off its own seeded stream named by what it is**, so a resize
  redraws the same marks and nothing crawls. The room is still drawn once per resize
  onto the back canvas. The furniture is on the front plane in painter's order with the
  cats, so its brush marks are COMPUTED once per view (a recording context over the same
  `brush`) and REPLAYED every frame as plain filled polygons, the colour resolved by
  palette KEY at replay.
- **The palette is one named table, `PALETTE`**: cream paper, the walls' two washes,
  honey oak and its joints, the drawn-line trim, the green and the distance beyond the
  glass, the furniture's tones as top / front / side per FURNITURE tone, the shadow, the
  cat's ink and its eyes. **The cats are the only true blacks**: `draw/the-cats-are-the-
  only-true-blacks…` holds every other named colour above a luminance floor (0.015, a
  contrast of 1.3 against black) and every fill the front plane makes over 240 director
  frames to the table; the darkest furniture colour is `#3a2b21` (0.027).
- **Chosen without a ruling**: the furniture's three tones per part; a cut only on a top
  no other part of the same piece sits on, and only where the top is larger than 6 cm
  both ways; roughly one board in three past 70 cm from the bay catching the light; the
  blocks across the street at 2.3–3.4 m and eleven tree crowns; the drawn-line colour.
- **Measured**: `node tools/verify-scene-studio.mjs` 45/45, the frame-cost check reading
  p99 2.60 ms, worst 6.90 ms over 40 s (the bar is 8 / 16.7); `--negative-control` 25/25.
  The room's redraw costs 8–11 ms once per resize (61 ms cold), the furniture's marks ~14 ms
  once on the first frame after it, and a frame's furniture-and-cats draw then 0.70 ms
  median, 1.80 worst (headless Chromium, 1280×800). The gate's mutant trees now copy
  `beach-brush.js` beside the studio modules (`STUDIO_DEPS`), never mutating it.
- **Scene 3 is unchanged**: `node tools/verify-scene.mjs` 145/145, and every canvas call
  `draw()` makes on `main`'s beach-brush.js and on this one compared, 330,117 calls over
  18 frames at three sizes, 0 differing — also after a 1,200-point outside stroke has
  sized the shared pool past the beach's own.
- Sheets re-rendered on the new room: `docs/img/studio-cat-style.png` (both cats, five
  poses, every surface) and `docs/img/studio-cat-jumps.png`.

## Decisions made without a ruling

1. **~~Greyscale daylight palette.~~** Superseded Nov 9 by Eva's room-treatment brief
   (the section below).
2. **Chairs face the table**, backs outward, so floor → chair is taken diagonally over
   the seat's open corner (a jump straight into the room's depth reads as a column
   from behind). Most of the bay's furniture is "into the picture", so several jumps
   are foreshortened; that is the camera the brief asks for.
3. **~~"Never the same surface" includes the floor.~~** Superseded Nov 5: the floor is
   shared, at `FLOOR_APART` 55 cm (a chosen number: about two cat lengths at rest).
4. **~~Spontaneous relocation every 20–60 s; sleep after 45–95 s idle.~~** Superseded
   Nov 5 by the revised spec above. Chosen without a ruling: the 4 s mirror window, the
   55 % chance an action chains a follow-up, a 1 s retry when no action can start,
   and "a deliberate action" counting a wander, a jump, a groom, a look, a stretch, a
   reposition, a pose change and a doze alike.
8. **The chaise's raised end moved to the bay end** (Nov 5) so the cushion faces the
   room; the edges to and from it were re-measured.
9. **The body's per-step speed bar is 6 cm per 1/120 s** (was 4): the legal
   floor > sill jump moves the body 4.78 cm in one step at the top of its push, and
   the old bar was below that on `main` too (4.64). Paws keep 15 cm.
5. **Clicks**: one queue slot per cat; ≥ 4 clicks in 5 s → ear flick and 6 s of being
   ignored; a second accepted click inside 1.2 s → ear flick. A click on a floor cat
   relocates it (if the other cat is still); on a perch it picks stretch / groom /
   look-at-viewer / reposition / settle-down, never the action the other cat is doing
   and not the one it just did.
6. **Direct floor → sill** is legal and chosen ~8 % of the time (route costs grow as
   rise^1.8 with per-plan jitter).
7. **Reduced motion** slows the rain (Dec 31); the cats are not specialised yet.

## Measured (gate and sheet, seed-fixed)

**Nov 5 (the continuity pass):**
- Velocity continuity: worst refinement ratio **0.51** over 22 programs × 17 drawn
  points (a seam reads ~1); acceleration **0.60**; forepaw contact ≤ 0.37 cm/s.
- 25-minute director soak (seed 21): 167 actions, **mean 9.0 s apart**; a cat busy
  **83 %** of the time; both travelling at once 1.4 %; closest on the floor 102 cm;
  7 dozes of 9.6–14.3 s; 0 shared perches; 0 same small action together.
- Largest limb shortfall 1.67 cm (sill > table), 0.60 cm on the pour.
- Frame cost under the director, headless Chromium 1280×800, software raster:
  over 180 s, 10,798 frames: **p50 0.40 ms, p99 1.00 ms, worst 5.90 ms** a frame; frame
  interval p99 16.8 ms, 2 frames missed (worst interval 33.4 ms, while another gate
  ran on the same box). The gate holds p99 < 8 ms, worst < 16.7 ms, ≤ 1 % missed.
- `node tools/verify-scene-studio.mjs`: **44/44** (Node 35 + browser 9, the frame-cost check reading
  p99 1.20 ms, worst 2.10 ms, 0 missed over 40 s); `--negative-control`: **25/25** (23 in
  one clean sweep; the two it missed were a mutant list short in the honest direction and a
  real hole — the one-fill check could not see a non-tangent capsule band — both fixed and
  re-run). `node tools/verify-scene.mjs`: **145/145**. Do not run the two gates at once
  on one tree: verify-scene.mjs sweeps `scene/__mutant__*`, which is why this gate now
  names its trees `__studio_mutant__*`.

**Before (Phase 1, #493):**

- Apex 15.8–23.8 % of the rise; fore → hind 71–96 ms (up), 70–120 ms (down);
  gravity constant within 0.00 % per flight; launch squared up within 3.4°.
- Ten gathers from ten seeds: 617–1183 ms, all distinct.
- 25-minute soak: 0 steps with both cats moving, 0 sharing a surface, 0 running one
  action together, every surface change at the end of its own leg; worst body step
  3.5 cm per 1/120 s (flight).
- Largest limb shortfall 1.5 cm (stretched over the table/sill gap).
- Draw cost 0.36 ms a frame; 60 fps headless.
- `node tools/verify-scene-studio.mjs`: 38/38; `--negative-control`: 16/16 mutants
  caught. `node tools/verify-scene.mjs` (shell + scenes 1, 3): 145/145 with its
  registry checks updated for three built scenes.
