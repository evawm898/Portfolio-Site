# Truth audit: teal W and knit_02 W (2026-12-11)

Step 0 of the wale-bias PR. Both recorded truths were re-measured from the photos themselves,
with no call into `analysis/`. Reproduce with `python tools/truth_audit.py`.

**Result: both recorded wale truths disagreed with the photo by more than 5%. Eva checked the annotated
counts and ruled (2026-12-11): correct both. Teal W is 3.5 (was 4.0; px/in stays 272.8). knit_02 is 3.66 WPI at
1073 px/in (was 4.0 at 1187). What moved is in the main README, "Truth audit: teal W and knit_02 W".**

## Teal (`sarahmaker-knitting-gauge.jpg`)

- Recorded: 4.0 WPI at 272.8 px/in. Provenance in the repo: "hand-counted by the person who took
  the photo" (README, "A real second photo"); no span or method is recorded.
- Ruler: the frame's own inch scale, lines 0 to 4 in at x = 85, 355, 625, 897, 1169, so
  271.0 px/in (the recorded 272.8 is within 0.7%).
- Count: 13 whole stitch columns span 1001 px = 3.69 in, which is **3.52 WPI**. Least-squares
  pitch over 27 leg valleys, in four separate height bands: 77.5 / 77.6 / 77.6 / 78.4 px,
  i.e. 3.46 to 3.50 WPI. Across the whole 4.00 in window that is 14.0 columns, not 16.
- Against the recorded 4.0 that is **-12%**, which is the app's reading (-11% to -13%) and the
  verify-by-counting reading (-11%).

![teal](teal_wale_count.jpg)

## knit_02 (`knit_sample_02.jpg`)

- Recorded: 4.0 WPI at 1187 px/in. Provenance: "AI-estimated, human-verified (not hand-counted)",
  from the tape in the photo.
- Tape: 29 eighth-inch ticks, least-squares 134.1 px each, so **1073 px/in**; the mm scale on the
  same tape gives 1080 px/in. The recorded 1187 is 10% high. (Inch lines 1 to 4 sit at x = 657,
  1750, 2815, 3861: 1068 px/in on average, narrowing left to right from 1093 to 1046.)
- Count: 12 whole columns span 3513 px (upper pale row) and 3531 px (lower pale row), so
  **3.66 and 3.65 WPI**. Counted directly against the tape, 11.0 stitches lie between the 1 in and
  4 in lines.
- The recorded PITCH (1187 / 4.0 = 296.75 px) is within 1.6% of the counted 292 px. So the two
  errors nearly cancel in pixels: the app's 263.8 px reading is about +11% against the counted
  pitch, as it is +12.5% against the recorded one. Correcting this truth does not explain
  knit_02's bias; it changes the WPI and px/in the fixture is scored with.

![knit_02](knit_02_wale_count.jpg)
