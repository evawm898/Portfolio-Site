# The nodding stem: arching stems and hanging flowers

Eva, Dec 31: "We still don't have a way to make things like Lily of the Valley that are sort of like curved stems with
inflorescence." This is that. Block 88, `frozen/phase97`, families BD0 to BD4.

![Twelve plants](img/nodding-stem.png)

## The controls

Six, all off by default. With none of them on, the code below is never reached and every design builds as it did.

| Section | Control | Range | Default | What it does |
|---|---|---|---|---|
| Stem | Arch | 0–180° | 0 | how far the stem has turned by the time it reaches the flower |
| Stem | Arch starts | 0–0.9 | 0.35 | how far up the stem the turn begins, from the foot |
| Stem | Arch tightens | 0–1 | 0.25 | 0 is an even arc, 1 a crook at the tip |
| Inflorescence | Hang | 0–1 | 0 | how far each stalk curves over; at 1 every flower faces the ground |
| Inflorescence | Side | all round / one side | all round | one side gathers the flowers in two rows on the side the stem bows to |
| Inflorescence | Flowers reach down to | 0.20–0.95 | 0.86 | the lowest flower's place, a fraction of the stem from the head |

Arch works on any stem: one flower, an umbel, a raceme, with nodes and leaves. The last three are the raceme's.

## How it is built

**The plant is built straight and bent last.** Every builder still works on the vertical axis. When the whole plant is
finished, relief included, `bendPlant` carries it onto a curved axis:

- the stem, an umbel's swelling and every flower stalk are **swept** along a curve;
- the head, each leaf and each flower are moved **rigidly**, by the frame of the axis where they stand.

So no part changes shape, no builder learns about curvature, and every record on the build is still the straight plant's.
The page says so where it quotes a height ("measured along the stem, before it was bent").

- **One law.** The curve is `spineLaw`, the one the petals and the stamens use, through `axisBend`. There is no second
  integrator. A stalk uses the same function, standing on its root.
- **The fold limit** is the petals' own: no radius under 1.25 times the rod's. Past it the turn is clamped and told.
- **Stations.** A straight tube needs two rings, a curved one more. The node placer already puts rings where a chord would
  stand off by more than the tube's own facets do; it now reads the bend's curvature too (`stemLadder`).
- **Down** is the direction from the upright foot of the stem, so a stalk is told how far its node leans.
- **Room.** The flowers' spacing law and the clearance under the head were written for a straight stem. On a bent plant they
  are asked of the flowers as they will stand (`occupancy`). If they would touch, there are fewer nodes or they start lower,
  and the read-out says which.

## Lily of the valley

**[Jan 1: the starter design now has fused bells, `docs/bloom-tube-on-bells.md`; this is the plant as it first shipped, kept as the matrix row `NOD: LILY OF THE VALLEY`.]**
The starter design `valley-lily`: a 120 × 3 mm stem arched 120°, five bells, 126,878 triangles, 6.1 MB, 0 open edges,
one connected piece. Each bell is six 20 × 8 mm petals with a drawn curve along their length, cupped 0.5.

What keeps it from the real plant, all from limits that were there before:

- **The bells are large for the stem.** A petal is at least 20 mm and a stem at most 120 mm, so it carries 5, not 10 to 15.
- **All bells are one size.** The real ones shrink toward the tip.
- **No broad leaves at the foot.** On a raceme a leaf sits under each flower stalk; there is no leaf from the base.
- **There is always a flower at the very tip.** A raceme's head is the first flower.

Also: Hang is for racemes only; a petal may stand in the stem at some settings, which is reported and never limited (the lily
clears its stem); **Get grid** still exports the straight head alone, for `/plot`.

## Checks

- `tools/bloom-bend.mjs` holds the bend written a second time from the controls, by another route, and compares the exported
  file with it vertex by vertex (0.002 mm). Every other gate is blind to a flower hung the wrong way: it is a closed solid with
  the same triangles. BD0 to BD4 run on every row of both STL gates.
- `node tools/verify-bloom-bend.mjs [--control]`: seven plants clean, eight deliberate faults each caught. The defaults-bar
  gate runs it, so it is in CI with no workflow change.
- Clauses that read a straight stem off the file read the straight twin (`unbent`) instead, which BD1 ties to the file.
- Panel route (au), two mutants. Sheet: `node tools/shot-bloom-nodding-stem.mjs docs/img/nodding-stem.png`.
- `phase97Matrix()` is in `tools/bloom-frozen-phases.mjs`, not in the harness: the harness is near Cloudflare's 25 MiB file limit.
  New phases go there.

Nothing has been printed.

## Offered, not built

Smaller florets on racemes, flowers that shrink toward the tip, basal leaves, a raceme with no flower at the tip, and a
hand-drawn stem curve.
