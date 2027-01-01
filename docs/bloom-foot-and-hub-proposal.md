# Proposal: Foot width and Hub size, in place of Foot delicacy and Spread

**Not built.** Eva, Jan 1: record it, do not start; it belongs to the usability pass. This page holds the problem, the
measurements, the proposal and how saved designs would be converted. Pictures: `docs/img/bloom-foot-and-hub.png`
(`node tools/shot-bloom-tube-on-bells.mjs <png> --foot`).

## The problem

The foot is the strip of petal that lies on the hub. **Foot delicacy** sets its width; the hub's radius is then worked out
from the feet, and **Spread** multiplies that:

    foot  = 0.4 x Petal width x Foot delicacy        (1.6 mm at least, and never more than the space it has)
    hub radius = Spread x sqrt(petals x foot x sheet thickness / pi)

So neither control does one thing. Foot delicacy moves the hub too, and Spread's result depends on the foot, the petal
count, the petal width and the sheet.

| Foot delicacy, default flower | foot | hub | gap between feet |
|---|---|---|---|
| 1.00 | 6.4 mm | 17.7 mm | 0.5 mm |
| 0.75 | 4.8 mm | 15.3 mm | 1.2 mm |
| 0.50 | 3.2 mm | 12.5 mm | 1.7 mm |
| 0.25 | 1.6 mm | 8.8 mm | 1.9 mm |

- The foot goes to a quarter and the hub to half, so the petals close in and overlap instead of the join getting finer.
- It can only go narrower. 1.00 is the maximum, and that is 40 % of the petal's width.
- On narrow petals half the travel is dead: on the first lily of the valley (8 mm petals) 0.50 and 0.25 are the same
  flower, the foot already at its 1.6 mm floor.
- From ten petals up at the default width, the top of the travel is capped by the space each foot has.

**What else reads the two numbers.** The foot's width: the petal's outline over its lowest 30 %, and the hub. The hub's
size: where the petals start, how far the feet run inward, the room for the flare into the stem, the furthest a stamen can
stand, where the sepals attach, the dome's height (Head rise is a share of the hub), and the overall size of the flower.

## The proposal

- **Foot width**: the share of its own space each foot fills, from the floor up to 100 % (feet touching).
- **Hub size**: the hub's diameter, in millimetres.

Each moves one thing. The second and third rows of the picture are the two on their own.

## Converting saved designs

Both new values can be read off the hub the old design builds: Hub size = 2 x the first ring's radius; Foot width = the
asked foot over its space, at most 100 %. Measured over the 1,739 matrix rows and the four starter designs:

| | rows |
|---|---|
| one pair of values says the whole design | 1,642 |
| the layers need different foot widths (some layers at the floor or the cap, a layer's own ring or width) | 101 |
| a foot at the 1.6 mm floor | 90 |
| a foot at the cap, which converts to 100 % | 317 |

(The last two overlap the first two.) Hubs run from 1.2 to 499 mm.

**Slider steps move a design if the value is rounded to them.** The worst case over every row:

| step | hub off by | foot off by |
|---|---|---|
| 0.5 mm and 1 % | 0.25 mm | 0.21 mm |
| 0.1 mm and 1 % | 0.05 mm | 0.15 mm |
| 0.05 mm and 0.5 % | 0.02 mm | 0.06 mm |

So a converted design has to keep its exact value until the control is moved, or it will not look exactly the same.

**The plan.**

1. The two old controls are retired and converted on load (`migrateBy`, as the role controls were), once, and told.
2. The converted value is kept exactly and the slider shows the nearest step; a hand on the slider rounds it.
3. Foot width becomes a value a layer may own, for the 101 rows whose layers differ. Layer ring stays a share of the hub.
4. The frozen matrices load through the same conversion, and the proof is the usual one: every stored row built on both
   trees, no coordinate moved.

## Questions to settle first

1. **Should the hub still grow when petals are added?** Today going from 8 petals to 16 grows it from 17.7 to 25.0 mm by
   itself. A size in millimetres stays put and the feet get narrower instead. An **Auto** position (today's rule) on
   Hub size would keep both.
2. **What does Hub size mean for the small flowers on a raceme or an umbel?** Each works out its own hub from its own petal
   count and size. Of the 175 matrix rows with an inflorescence only 4 have florets with the head's petal count at full size, so a
   single number in millimetres cannot convert the rest. Auto for the florets, or the head's hub scaled by Floret size
   (which changes existing designs), are the two ways.
3. **Round hub sizes need a guard.** At whole millimetres, 18 of 68 stem and hub combinations put a hub point exactly on
   the stem's edge; the two parts then read as one and the check reports 480 to 1,132 false self-crossings. Every one
   clears when the hub is 0.01 mm larger. Spread hardly ever lands on one; a millimetre slider would all the time.

## Meanwhile

Base taper at 0.30 closes most of the gaps at the top of a bell with separate petals, and the tube closes them all
(`docs/bloom-tube-on-bells.md`).
