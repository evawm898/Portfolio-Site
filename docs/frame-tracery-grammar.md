# The grammar of tracery and of frames, from two books

Written for `/frame`'s compass tracery (`tracery: 'compass'`, charter §20). It has two sources and no others:

- **Billings** — Robert William Billings, *The Power of Form Applied to Geometric Tracery: One Hundred Designs and
  Their Foundations Resulting from One Diagram* (1851). archive.org `powerofformappli00bill_0`.
- **Meyer** — Franz Sales Meyer, *A Handbook of Ornament* (English edition). archive.org `handbookoforname00meyeiala`.
  Used: the geometrical motives (Plates 13–20, pp. 20–33) and the Frames chapter (Plates 261–264, pp. 461–467).

**What is quoted, what is read and what is ours.** A rule marked **[B]** or **[M]** is stated in the book's text or
drawn on the plate named. **[read]** means it was measured off a plate and the exact construction fitted to it (§3 says
how well). **[ours]** means neither book gives it and it was derived here so the generator could be written.

Lengths are fractions of the outer circle's radius, R = 1. Angles are degrees anticlockwise from the right. A circle is
`(centre, radius)`; `P(θ, d)` is the point at distance d from O in the direction θ.

---

## 1. Billings' one diagram

"The variation of design upon the same diagram may be regarded as so many modes of expression, or in fact as so many
varied faces having the same bones" (p. 19) **[B]**.

| step | operation | result |
|---|---|---|
| 0 | circle (O, 1) | the outer circle |
| 1 | with the same radius, strike from the top round the rim | six rim points P(90 + 60k, 1) |
| 2 | join opposite points | three diameters through O; six directions |
| 3 | three equal circles in contact with one another and with the outer circle | the **primaries** |

**Step 3 as a compass operation.** Two neighbouring primaries are mirror images in a diameter, so they touch on it. A
primary's centre is on the direction 90° at distance q from O, its radius is r, and:

- touching the outer circle: q + r = 1;
- touching the diameter at 30°, which is 60° away: q·sin 60° = r.

So **q = 1/(1 + sin 60°) = 4 − 2√3 = 0.535898** and **r = 2√3 − 3 = 0.464102**. The first set, **A**, stands at 90°,
210° and 330°. The same three circles turned through 60° are the second set, **B**, at 30°, 150° and 270°. Neighbours
touch at distance q/2 from O, on the diameters of the other set.

Measured over all 100 diagrams, the printed primary centres stand at 0.536 R (the fitted outer circle is within 1.4 px
in 890).

**How a design is read off a diagram.**

- The diagram shows one third. The rest is that third turned through 120° and 240°. **[B]**, and it holds on every
  plate read. Many designs are mirror-symmetric as well; many are not (XXI, LIV: they turn one way).
- The curves are numbered "in order of formation" **[B]**.
- A dashed stretch is constructed and then left out of the stonework **[B]**.
- The lines are **centrelines**. Circles touch centreline to centreline, so two touching bars overlap by a whole bar
  at the contact. That is what makes the panel one piece of stone.
- The diagram gives the framework only. The cusps are a second, thinner order inside it: "none of the ordinary figures
  appertaining to Gothic Architecture have been used, excepting indeed as perfectly subsidiary to the general form"
  (p. 19) **[B]**.

## 2. The operations

Every step in the thirteen designs traced below is one of these eight.

| op | gives | how it is constructed |
|---|---|---|
| `circle(c, ρ)` | a circle | centre and radius already on the drawing |
| `line(p, q)` | a straight bar | a diameter, a chord, or a radius of a primary |
| `touch(x, y, z)` | the circle touching three things already drawn | each of the three is a circle touched outside (distance = R + ρ), a circle touched inside (distance = R − ρ), or a line (distance = ρ). Three equations, three unknowns |
| `on(axis) + touch(x, y)` | the same, its centre held on a diameter or on the rim | two contacts and the line or circle that carries the centre |
| `contact(x, y)` | a point | on the line of centres of two touching circles; the foot of the perpendicular for a line |
| `cut(x, y)` | a point | where two drawn curves cross |
| `keep(x, from, to)` | the part of a curve that is built | between two contacts or cuts; the rest is the dashed line |
| `turn(n)`, `mirror` | copies | about O; in a diameter |

**The recurring move is `touch` then `keep`.** A circle is fitted into the space left between three bars, and the part
of it that faces the space's narrow corner is taken away. What stays is a loop with a point: Billings' teardrop. It is
how I, XI, LIV and LXXXIII fill every space.

## 3. Thirteen designs traced

**The six redrawn from their operations** (`docs/img/tracery/billings-*.svg`, written by
`tools/frame-tracery-redraw.mjs`; plates beside them on `docs/img/frame-tracery-billings.jpg`). Only one third is given.

**I.** Primaries A.
1. In A₁, `line` from its centre at 30° + 60k° to distance r/√3 (six).
2. `circle(A₁ + P(60k, 2r/3), r/3)` (six): touching A₁ inside and one another on the lines of step 1. `keep` the outer
   240°, from tangent to tangent.
3. On the diameter at 30°, a pair of circles either side of it touching it at the same point, the outer circle and the
   nearer primary: contact at x, radius s, with s = (1 − x²)/2 and x = 0.819760, s = 0.163997. `keep` from the
   diameter round by the rim to the primary.
4. `line` on the diameter from the contact of the primaries (q/2) to x.

**XI.** No primary is drawn first; three larger circles are.
1. `circle(P(30 + 120k, d), 1 − d)` with **d = (√3 − 1)/2 = 0.366025**: each touches the rim and passes through the
   centres of the other two, because √3·d = 1 − d.
2. Primaries A.
3. `touch`(A₁ inside, the circle at 30° inside, the circle at 150° outside): centre (0.281, 0.677). `keep` from A₁
   round to the circle at 150°. Mirror.
4. `touch`(A₁ outside, the circle at 30° inside, the diameter at 30°): centre (0.609, 0.546). `keep` from the diameter
   round to A₁. Mirror in the diameter.
5. `line` on the diameter from the centre of step 1 to the contact of step 4.

**XXI.** Primaries B. This design turns one way.
1. `circle(P(90), ρ)`, centred on the **rim** and touching both neighbouring primaries: ρ = √(1 + q² − q) − r =
   0.402716. `keep` from its contact with the primary at 150° to the rim on the right. With the primary it makes an ogee.
2. From each primary's centre, `line` at 30°, 150° and 270° to the primary's own circle, except the one that points at
   the next primary, which runs on to touch it, 3q/2 long.
3. Each primary is open between its contacts with that next primary and with the arc of step 1.

**LIV.** This design turns one way.
1. Three circles in contact round O, each touching (from inside) the point nearest O of its primary's far side: centre
   P(90, d), d = q/(1 + √3/2) = 0.287187, radius d√3/2 = 0.248711. They reach A₁'s centre. `keep` 300°, open toward O.
   `line` from O to their contacts, at 30°, 150° and 270°, d/2 long.
2. `circle(P(90, 1 − r/2), r/2)`, filling what is left of A₁ above, whole.
3. `touch`(A₁ inside, 1 outside, 2 outside). `keep` from 2 round to A₁. Mirror.
4. On the diameter at 30°, the circle touching the rim and both primaries: t = 0.775930, radius 1 − t = 0.224070.
   `keep` from the rim round to one primary only.
5. A₁ itself survives over the top, between its contacts with the two circles of step 4.

**LV.** The whole diagram, both sets.
1. `circle(O, r)`, equal to the primaries.
2. A and B, each `keep` outside step 1.
3. `line` from r to 1 on all six directions, and from O to r at 90°, 210° and 330°.

**LXXXIII.** Primaries A.
1. `line` from A₁'s centre to the rim points at 30° and 150°. They fall slightly, from y = 0.5359 to ½: they are **not**
   the inscribed triangle's side, which is level at ½. The plate and the diagram both show the fall.
2. In A₁, four equal circles in contact, ρ = r/(1 + √2) = 0.192237, at A₁ + (±ρ, ±ρ). The upper two `keep` from A₁
   round to their contact with the lower two; the lower two from there round to A₁. Mirror.
3. On the diameter at 30°, the circle touching the bar and both primaries beside it: t = 0.692297, radius 0.164756.
   `keep` from the bar round to the primary. Mirror in the 30° diameter: a leaf with two points.
4. Centred on the rim, touching the same bar on its other side and A₁: centre (0.6681, 0.7441), radius 0.235673.
   `keep` from A₁ to the bar. Mirror.

**Seven more, traced and not redrawn.** "Fits" is by eye on the printed diagram with the exact curve laid over it.

| design | operations | status |
|---|---|---|
| **XII** | a concentric circle of radius 1 + r/2 (the plate's own scale divides A₁'s diameter in four and adds one part outside); circles centred on it through two rim points | steps 1–2 recovered; the last two centres measured only |
| **XXIV** | A and B, joined by ogees: arcs centred on the rim, each with a second arc concentric with a primary | A, B and the rim arc's side recovered; the second arc's radius (0.492 measured) **not** recovered |
| **XXVIII** | both triangles; `circle(A₁, r/2)`; three circles in contact round O each touching it; circles touching two sides of the triangles and those | recovered |
| **L** | LIV's step 4 on all six directions, and circles in the primaries | step 4 recovered |
| **LXXII** | circles centred on each primary's centre through the two rim points beside it, radius √(1 + q² − q) = 0.866818 | recovered; two further centres measured only |
| **LXXXIX** | arcs whose radius is the **diameter** of the outer circle | recovered |
| **XCV** | the same arcs joining opposite rim points: radius 2, centres (±√3, 0) and turned; `circle(A₁, ρ)` touching both | recovered except one centre |

So 6 of 13 are complete, 4 more are complete for the curves that make the framework, and three (XII, XXIV, LXXII) have
a centre whose rule was not found. Those are not in the generator.

### How well the six fit the printed page

Every built stroke was laid over the printed diagram and compared with the darkest line within ±0.02 R. This is the
check that the operations are his and not ours: the generator and the redraw share one reading of the plate, so they
would agree with each other even if the reading were wrong.

| design | strokes found on ink | rms offset (R) | at a 180 mm panel | the same at 5 % too small |
|---|---|---|---|---|
| I | 49 of 49 | 0.0070 | 0.63 mm | 0.0103 |
| XI | 22 of 22 | 0.0081 | 0.73 mm | 0.0116 |
| XXI | 16 of 16 | 0.0051 | 0.46 mm | 0.0115 |
| LIV | 22 of 22 | 0.0058 | 0.52 mm | 0.0117 |
| LV | 17 of 17 | 0.0031 | 0.28 mm | 0.0058 (10 of 17) |
| LXXXIII | 34 of 34 | 0.0085 | 0.77 mm | 0.0139 (24 of 34) |

The last column is the must-fail. Its rms saturates near 0.0115, which is what a random line in the window reads, so
the first column is meaningful and not by a wide margin: the engraving's line is itself 0.005 R thick. It did its work
once: LXXXIII was first read with the triangle's level side, three of its strokes were on no ink, and the bars turned
out to run to A₁'s centre.

## 4. Foils and cusps

- "Trefoil, quatrefoil, or cinquefoil … according to the number of circles used in their formation" (p. 20) **[B]**.
  "The projecting points are termed cusps, the voids between the cusps are termed foils" (p. 30) **[M]**.
- "By the close proximity of the circles" the points are "very thin"; "when the circles are smaller, and, consequently,
  more apart … the points become broader" (p. 21) **[B]**.
- "In minor tracery all the foil heads are repetitions of one circle" (LVI) **[B]**.

**As an operation.** n equal circles stand round a centre, each touching the enclosing circle (radius R) from inside.
Neighbours cross twice, and the crossing **farther** from the centre is the cusp: the stone between the two circles
comes to a point there. Let β be the angle of that point and s = sin(180°/n). The centres stand at R − ρ, so neighbours
are 2(R − ρ)s apart; two circles of radius ρ whose cusp has the angle β are 2ρ·cos(β/2) apart. Hence
**ρ = R·s / (s + cos(β/2))** **[ours**, from his description**]**. β is the cusp control. At β = 0 the circles only touch
and the points are as thin and as deep as they go, which is his "close proximity"; as β grows the circles overlap and
the points become short and blunt. His other case, circles too small to touch, with the points cut into leaves, is not
in the generator.

**A foiled arch head** **[ours]** is the same rule run along the arch instead of round a circle. The lobes are equal;
the first touches the arch at the springing and the middle one stands on the axis; the centres lie on the arch's own
curve moved in by ρ, at equal chords of 2ρ·cos(β/2). ρ is the one value for which the last centre lands on the axis.

## 5. Arches

Billings gives one: "the equilateral triangle, from the points of whose base the first pointed arch was struck"
(p. 12) **[B]**. Meyer's Plate 19 draws it, and Plate 20 the three-centred arch **[M]**. The names lancet, drop, ogee
and four-centred are this brief's; **neither book gives their centres**, so the placements below are ours. a is half
the span, the springing line is y = 0, and the arch is symmetrical about x = 0. Only the right half is given.

| family | centres and radii (right half) | apex |
|---|---|---|
| equilateral | (−a, 0), R = 2a: the opposite springing **[B, M]** | 1.732 a |
| lancet | (−2a, 0), R = 3a: outside the span | 2.236 a |
| drop | (−a/2, 0), R = 1.5a: inside the span | 1.414 a |
| ogee | (0, 0), R = a, from 0° to 60°; then a **reversed** arc of R = 1.5a whose centre lies on the same line beyond the joint, up to the axis | 1.336 a |
| four-centred | haunch (a/2, 0), R = a/2, from 0° to 60°; then R = 2a, centre on the line from the joint through (a/2, 0) | 0.685 a |

In the last two the second centre lies on the line through the joint and the first centre. That is the condition for
the two arcs to meet without a corner.

## 6. Lights

From Meyer's Plate 19, which shows construction and finished window side by side **[M]**:

- figs 6–7: **two lights** under one arch, a circle above touching both sub-arches and the arch;
- figs 8–9: **four lights** as two pairs. Each pair has its own arch and its own figure; the large circle stands over
  both pairs. The four-light window is the two-light rule applied twice;
- figs 10–11: the same with a square figure of four circles above;
- fig. 5: the two sub-arches' heads with a curved triangle between them.

Rules built from it:

1. The clear width is divided into equal lights between centrelines. The jamb carries half a bar, so all lights come out
   equal.
2. Each light has a sub-arch of the same family **[M]**, figs 5–11.
3. Two lights: one sub-arch each, and the space above is one region. Four lights: two arches of two, each filled by the
   two-light rule. Three lights: three equal sub-arches and one region above **[ours]**. One light: the arch itself,
   foiled.

## 7. Regions, and why there is no last design

A **region** is a space enclosed by bars. Both books do one thing to it:

> **Fit the largest circle that touches the bars round it. The circle is one new region; each corner left over is
> another.**

Billings' step 3 is this rule on a circle, three at a time. His I applies it again inside each primary; LIV fits three
sizes in turn into what is left. Meyer's Plate 19 applies it to the space above two lights.

What may fill a **circle**:

| fill | construction | source |
|---|---|---|
| foil, n = 3 … 6 | §4 | **[B, M]** |
| k circles in contact, k = 3, 4 | Billings' step 3 for any k: ρ = R·s/(1 + s), s = sin(180°/k) | **[B]** for 3 |
| one of the six designs above | §3, scaled to the circle | **[B]** |
| daggers | six arcs of the circle's own radius, each centred on a rim point: his step 1, with the arcs drawn. Six pointed petals | **[B]**, step 1 |
| mouchettes | from O to the rim, k half-circles on the radii; k curved daggers all turning one way | **[read]**, the ogee of XXI |

What may fill a **corner** (a space between three bars): the largest circle, foiled, and so on into its corners; or
nothing. When its opening is smaller than can be made, it is left solid.

**Where the recursion stops.** Bars get thinner with each order: Billings' primary mouldings run unbroken over the
secondary (p. 15) **[B]**. The region also shrinks. It stops when the bar would be under the floor or the opening would.

**Symmetry.** A window is its own mirror image. So a region on the axis takes a fill symmetrical in the axis, and a
region off it comes with its mirror, turned the other way. The one-way designs (XXI, LIV, mouchettes) are allowed only
off the axis, in pairs.

**The seed.** Billings' hundred plates are one diagram and a choice at each step. The seed makes those choices: for each
region it orders the fills, and the first that keeps every bar and every opening above the floor is built. The others
are named in the read-out with the measurement that refused them.

## 8. Frames, from Meyer

**The parts** (pp. 461–467, Plates 261–264) **[M]**: a **field** (the picture, the glass), a **border** round it, and on
the border the **corners** and the **centres** of the sides. A frame must stand "in relation and proportion to the
object to be framed".

**Two kinds of composition [M]:**

- **mon-axial** — ornament at top and bottom, for a frame that hangs on a wall. The upper part is an **erect triangle**,
  "a cresting feature … free-ending upwards"; the lower "a suspended triangle … free-ending downwards", like a console.
  "As a rule the one or the other will always predominate."
- **bi-axial** — "symmetrical on all sides, without regard to top or bottom", for horizontal surfaces.

**Corners [M]** (Plates 13–16, the oblong): "the diagonal is not used as an auxiliary line, but is replaced by the
mitral line of the angle, as this latter alone gives equal breadths of the border". A corner motif stands on the mitre,
at 45°, and never on the rectangle's diagonal.

**The oval [M]** (Plates 18, 20, 261 figs 5–6, 263 figs 1, 7, 8): no corners. The border is divided at the ends of the
two axes. A circle should be divided by arcs, not "merely by radii".

### Mapped onto the frame's anchors and its weight field

`frame-vine.js` gives each anchor an amplitude by class and lets it fall off along the run to the next anchor: the
weight field w(s). Meyer's rules set those amplitudes and the shape of the fall-off, nothing else.

| Meyer | anchor | mon-axial | bi-axial | today |
|---|---|---|---|---|
| erect triangle | `topCentre` | 1.00, falling in a **straight line** to the corner | 0.60, straight | 1.00 |
| suspended triangle | `bottomCentre` | 0.80, straight | 0.60, straight | 0.70 |
| corner, on the mitre | `cornerTR`, `cornerBR` | 0.55 | 0.80 | 0.75 |
| centre of the side | `sideR` | 0.45 | 0.60 | none on the rectangle; 0.75 on the oval |

A triangle's weight falls in a straight line from its axis to its end, so w does too. The amplitudes are **ours**: Meyer
ranks (top or bottom first, corners after) and never measures. **Which kind a frame is:** taller than wide hangs on a
wall and is mon-axial; otherwise bi-axial **[ours]**, read from his "horizontal surfaces".
