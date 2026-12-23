# Fabric card

A fabric card is what you measure on a real cloth and what the draper reads. One JSON file per fabric. The simulator is
tuned until its own versions of these tests give the numbers on the card (`draper/sim/calibrate.js`), so a card has to hold
test results, not guesses at stiffness.

**Your cards are private.** You add them on the page (`/draper-sim`, Fabric cards), and they stay in that browser and in the files you
export. They are never uploaded, and a real card never goes into this repository.

You need a strip cutter or rotary blade, a scale, a ruler, a few weights, and a printed 41.5° slope. No lab machine.

## The file

```json
{
  "format": "em-fabric-card",
  "version": 1,
  "name": "Stiff woven",
  "kind": "woven",
  "source": "invented",
  "weight_gsm": 270,
  "stretch": { "load_N_per_m": 98.1, "warp_pct": 0.8, "weft_pct": 1.5 },
  "recovery_pct": 95,
  "bending_length_cm": { "warp": 3.4, "weft": 2.6 },
  "drape": { "coefficient_pct": 78, "sample_cm": 30, "disc_cm": 18 },
  "friction": 0.35
}
```

**Warp** is the length direction: warp yarns in a woven, wales in a knit. **Weft** is across: weft yarns, or courses.

`recovery_pct` and `bending_length_cm` take either one number for both directions, or `{ "warp": …, "weft": … }`. Measure
both if you can. A cloth that bends differently along and across hangs in fewer, deeper folds.

## Fields

| Field | Unit | Allowed | Needed | What it sets in the simulator |
|---|---|---|---|---|
| `format`, `version` | | `em-fabric-card`, `1` | yes | |
| `name` | | text | yes | |
| `kind` | | `woven`, `knit`, other text | no | Nothing. For you. |
| `source` | | text | no | Nothing. Say `measured`, and when, or `invented`. |
| `weight_gsm` | g/m² | 10–2000 | yes | Mass |
| `stretch.load_N_per_m` | N per metre of width | 1–2000 | yes | The load the next two were read at |
| `stretch.warp_pct`, `stretch.weft_pct` | % | 0.05–300 | yes | Stretch stiffness along and across |
| `recovery_pct` | % | 1–100 | yes | How much of a stretch stays after the load comes off |
| `bending_length_cm` | cm | 0.3–15 | yes | Bending stiffness along and across |
| `drape.coefficient_pct` | % | 5–100 | yes | How freely the threads move past each other (see "What the drape coefficient decides") |
| `drape.sample_cm`, `drape.disc_cm` | cm | sample larger than disc | no, 30 and 18 | The size of the test |
| `bias.load_N_per_m`, `bias.stretch_pct` | N/m, % | 0.5–200, 0.1–40 | **no, but worth it** | Shear stiffness, which is stretch on the bias |
| `friction` | | 0–2 | no, 0.35 | Grip on the body |

A card with a missing or impossible number is refused, with every bad field named. Only the defaults in the table are ever
filled in.

## How to measure each one

Let the cloth lie flat overnight first, unstretched. Cut on the grain. Do each test on three specimens and use the mean.

### Weight

Cut a 10 × 10 cm square, weigh it in grams, multiply by 100.

### Stretch and recovery

1. Cut a strip **5 cm wide**, long enough to mark **20 cm** in the middle and still clamp both ends. One along the warp,
   one along the weft.
2. Clamp the top across its full width. Clamp a bar across the bottom and hang the weight from it. Count the bar and clamp
   as part of the weight.
3. Wait a minute and measure between the marks. **Stretch % = (length − 20) / 20 × 100.**
4. Take the weight off, wait a minute, measure again. **Recovery % = (loaded − after) / (loaded − 20) × 100.**

Write the load per metre of width: `load_N_per_m = kg × 9.81 / 0.05`. **500 g on a 5 cm strip is 98.1 N/m**, and all
the example cards use it. Any load works as long as the card says which. Use the same one for fabrics you want to compare.

The ASTM stretch test for wovens (D3107) uses a fixed load too, so a mill's figure can go straight in if you convert its
load to N per metre of width.

### Bending length

1. Cut a strip **2.5 cm wide and about 20 cm long**, one along the warp and one along the weft.
2. Lay it on a smooth table with the end at the edge. Put a ruler on top and slide both out together, slowly.
3. Stop when the tip touches a slope falling away at **41.5°** from the table edge.
4. Measure the overhang and **divide by two**. That is the bending length in centimetres.

Do each strip face up and face down, from both ends, and take the mean of the four. This is ASTM D1388, option A. A mill
may quote flexural rigidity instead: bending length = ∛(rigidity ÷ weight), in matching units.

A knit that curls will not lie flat for this. Use a wider strip, or flatten the edges with a little starch and note it.

### Drape coefficient

1. Cut a circle **30 cm across**. Centre it on a disc **18 cm across**, standing at least 10 cm off the table, with a
   second disc on top to hold it.
2. Lift it and let it fall. Take a photo from straight above, from as far away as you can and zoomed in, with something of
   known size at the height of the hem.
3. Measure the area of the shadow. **DC = (shadow − disc) / (circle − disc) × 100.** For these sizes the disc is 254 cm² and
   the circle 707 cm².
4. Lift it off and do it again. Use the mean of at least three.

High is stiff: paper is near 100, a soft jersey 20 to 40. This is the Cusick test (ISO 9073-9).

Do not skip the repeats on a soft cloth. It never falls into the same folds twice, and one placement can be a couple of
points off the mean. The simulated cloths scatter by one to two points for the same reason.

If the cloth lands in many small creases, lift the disc a little and let it down again a few times. It should end up in a few
deep, rounded folds. A crumpled circle reads several points too high.

**If your specimen is a different size, say so in the card.** A coefficient only means something with its two diameters.

### Bias stretch (optional)

The same strip as the stretch test, cut at 45° to the grain, with a **light** weight: **25 g on 5 cm is 4.9 N/m**. Read only
the stretch. Take the reading quickly and handle the strip gently, because a bias strip is easily pulled out of shape.

### Friction

Lay a piece on a board covered in what the body is made of and tip the board until it slides. Friction is the height the
board has risen divided by the distance along the floor. Skip it and the draper assumes 0.35.

## What the drape coefficient decides

Stretch, recovery and bending length each set one thing. Three more have to come from somewhere: how easily the threads slide into
diamonds (shear), how stiffly the cloth bends on the bias, and how much of its bending is only threads rubbing on each other. They
go together. Where threads move freely, the first two are low and the third is high. So the simulator has one dial for all three, from
loose to tight, and turns it until the drape coefficient is the one on the card.

## What this card cannot tell the simulator

**Without the bias stretch, shear is a guess.** The dial gives it a value, but the drape coefficient hardly depends on shear alone: nineteen
times the stiffness moves it by 2 to 9 points. Anything cut on the bias, and how a skirt drops at its bias seams, does depend
on it. A 45° strip and a 25 g weight fix that.

**Stretch is one point on a curve.** The draper draws a straight line through it. Real knits start soft and stiffen, so
the card is most accurate near the load you measured at. For a cloth that will be worn at 10 % stretch, measure at a load
that gives about 10 %.

**Recovery is one hold.** The part that stays is set by the largest stretch, not by how long it was held or how often.

**Some cards are out of reach.** Once the bending lengths are matched, the dial can only turn the drape coefficient so far:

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

(30 cm on 18 cm, 150 g/m². Other weights move these by a few points.) If your card falls outside, measure the bending length and the drape
again first: a real cloth should rarely be there. The simulator says so, gives the nearest coefficient it found, and still matches
everything else.

## Which mesh

You never tune by hand. A material is tuned for one mesh, and the page does it for the mesh in use: 10, 15 or 20 mm. The example cards
come tuned for all three. A card of your own is tuned the first time it is used at each, in the background, in seconds to a
minute, and the result is kept on the device. The same card drapes within 2 points of its number on all of them.

On the command line, `node tools/draper/calibrate.mjs --card my-card.json --h 0.015` does the same. Keep the file outside the repository.

## The example cards

All six are invented, written before the tuner ever saw them and not changed since. They are in `draper/sim/card.js`.

| | Stiff woven | Silk satin | Chiffon | Stretch lace | Soft knit | Viscose jersey |
|---|---|---|---|---|---|---|
| Weight, g/m² | 270 | 90 | 50 | 110 | 170 | 190 |
| Stretch at 98.1 N/m, warp / weft | 0.8 / 1.5 % | 1 / 2 % | 1.5 / 2.5 % | 12 / 35 % | 25 / 45 % | 30 / 60 % |
| Recovery | 95 % | 90 % | 88 % | 90 % | 88 % | 85 % |
| Bending length, warp / weft | 3.4 / 2.6 cm | 2.2 / 1.6 cm | 1.7 / 1.4 cm | 1.6 / 1.2 cm | 1.5 / 1.1 cm | 1.2 / 0.9 cm |
| Drape coefficient, 30 cm on 18 cm | 78 % | 50 % | 40 % | 32 % | 28 % | 18 % |
| Friction | 0.35 | 0.25 | 0.25 | 0.3 | 0.4 | 0.35 |

## Adding your own

On the page, under Fabric cards, choose "New card…". It opens with example numbers; replace them with yours. Save checks the card, names
every number that is missing or impossible, and starts tuning.

Export writes all your cards to one file, `fabric-cards.json`. Import reads that file back, or a single card:

```json
{ "format": "em-fabric-cards", "version": 1, "cards": [ { "format": "em-fabric-card", "…": "…" } ] }
```

A browser can clear what it keeps, so export now and then. In a private window nothing is kept, and the page says so.
