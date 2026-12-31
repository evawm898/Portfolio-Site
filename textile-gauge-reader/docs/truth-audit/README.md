# Truth audit of the gauge fixtures

Every recorded truth (wales per inch, courses per inch, px per inch) re-measured from the photo itself,
with no call into `analysis/`. **No truth, pin or analyzer was changed here**; each correction is a
separate ruling per fixture. Reproduce with `python tools/truth_audit.py`.

**Ruled 2026-12-22: all five DISPUTED rows were corrected** (jersey wales 4.69; `knit_06` wales 3.52 at 171.6 px/cm;
`knit_07` 287 px/in; `knit_09` 4.59 wales and 6.85 courses at 170.5 px/in), and `knit_08` wales, the jersey's
photograph, was set to 4.69 as well. **Ruled 2026-12-31: the same photograph gets one course truth**, 6.85, the jersey
count below (jersey was 7.2, `knit_08` 6.9). The table below is the audit as run, so
"recorded" means the value before those rulings. What the corrections moved is in `README.md`, "Second truth audit".

## Result

Verdict: AGREES = within 5% of the recorded value. Difference = re-measured against recorded.

| fixture | axis | recorded | re-measured | difference | px/in recorded → measured | verdict | image |
|---|---|---|---|---|---|---|---|
| jersey | wales | 5.0 | 4.69 | −6.1% | 166.25 → 166.1 | **DISPUTED** | [image](jersey_wale_count.jpg) |
| jersey | courses | 7.2 | 6.85 | −4.8% | 166.25 → 166.1 | AGREES (close to the line) | [image](jersey_course_count.jpg) |
| teal | wales | 3.5 | 3.52 | +0.6% | 272.8 → 271.0 | AGREES | [image](teal_wale_count.jpg) ¹ |
| teal | courses | 5.0 | 5.09 | +1.7% | 272.8 → 269.3 | AGREES | [image](teal_course_count.jpg) |
| knit_01 | wales | 3.8 | 3.93 | +3.4% | 333 → 335.3 | AGREES | [image](knit_01_wale_count.jpg) |
| knit_01 | courses | 5.7 | 5.79 | +1.5% | 333 → 337.7 | AGREES | [image](knit_01_course_count.jpg) |
| knit_02 | wales | 3.66 | 3.66 | 0.0% | 1073 → 1072.7 | AGREES | [image](knit_02_wale_count.jpg) ¹ |
| knit_05 | wales | 4.7 | 4.79 | +1.8% | 320 → 324.1 | AGREES | [image](knit_05_wale_count.jpg) |
| knit_05 | courses | 6.7 | 6.63 | −1.1% | 320 → 324.3 | AGREES | [image](knit_05_course_count.jpg) |
| knit_06 | wales | 3.8 | 3.52 | −7.3% | **468.4 → 435.9** | **DISPUTED** | [image](knit_06_wale_count.jpg) |
| knit_06 | courses | 5.2 | 5.08 | −2.2% | 433.5 → 434.3 | AGREES | [image](knit_06_course_count.jpg) |
| knit_07 | px/in only | 423 | 287 | −32% | **423 → 287** | **DISPUTED** | [image](knit_07_ppi.jpg) |
| knit_08 | wales | 4.5 | 4.69 | +4.3% | 346 → 346.0 | AGREES (same photo as jersey) | [image](knit_08_wale_count.jpg) |
| knit_08 | courses | 6.9 | 6.83 | −1.0% | 346 → 346.0 | AGREES | [image](knit_08_course_count.jpg) |
| knit_09 | wales | 5.1 | 4.59 | −10.0% | **187 → 170.5** | **DISPUTED** | [image](knit_09_wale_count.jpg) |
| knit_09 | courses | 7.6 | 6.85 | −9.9% | **187 → 170.5** | **DISPUTED** | [image](knit_09_course_count.jpg) |

No row is CANNOT TELL: every axis with a truth could be counted.

¹ Images from the 2026-12-11 audit. Their headers quote the truths recorded then (4.0).

Not audited: `knit_02` courses and `knit_07` wales and courses (recorded `None`), and `knit_03` and
`knit_04` (no recorded truth or px/in).

## Two photos appear twice

Feature matching (`duplicates()` in the tool) shows that four fixtures are two photographs:

- **`knit_08` is the jersey photo**, enlarged 2.083× (4,134 of 4,180 matches, no rotation). Its recorded
  346 px/in is the jersey's 166.25 × 2.083. One fabric therefore has two recorded wale truths, 5.0 and
  4.5. The count is 4.69 on both files. Whatever is ruled for jersey wales should be ruled for `knit_08`
  too.
- **`knit_06` is a crop of the teal photo**, enlarged 1.614×. The counts agree across the two files
  (wales 3.52 and 3.52, courses 5.09 and 5.08).

So the nine audited photos with a ruler are seven independent photographs, and a score averaged over the
fixtures counts two of them twice.

## Checking the disputed rows by eye

Pixel distances below are in the original photo; the saved images are rescaled.

- **jersey wales**: in [the image](jersey_wale_count.jpg), count the columns between red line 0 and red
  line 19: there are 19 over 4.05 in (a little more than the ruler's 0 to 4), where 5.0 would need 20.
- **knit_06 wales**: in [the image](knit_06_wale_count.jpg), check the ruler first: neighbouring cm lines
  (green 0 to 9, under the printed 10 to 1) are 171.6 px apart, not the recorded 184.4, and the 12 columns
  between red lines 0 and 12 cover 8.65 of those centimetres (3.41 in).
- **knit_07 px/in**: in [the image](knit_07_ppi.jpg), the tape's inch lines 1 to 5 (green 0 to 4) are
  1147 px apart, so one inch is 287 px, not 423.
- **knit_09 wales**: in [the image](knit_09_wale_count.jpg), check that the tape's 1 and 5 lines are about
  682 px apart (170 px per inch, not 187), then count the 18 columns between red lines 0 and 18.
- **knit_09 courses**: in [the image](knit_09_course_count.jpg), with the same tape, count the 33 rows
  between red marks 0 and 33 in the zoomed strip.

For `knit_06` and `knit_09` the recorded stitch pitch in pixels was about right and the scale was wrong:
the same marks read at the recorded px/in give 3.79 (`knit_06` wales), 5.03 and 7.52 (`knit_09`), which
are the recorded 3.8, 5.1 and 7.6.

## Method

- **px/in** is a least-squares fit over the longest run of ruler marks in the photo (green in each image).
- **A count** is one red mark per stitch column, or per row on one column strip. Per inch = (marks − 1) ÷
  (first-to-last distance in inches). The marks are searched at the pitch of the photo's own
  autocorrelation, never at the recorded truth.
- **Cross-checks**, printed in each header: a least-squares pitch through the marks, and the
  autocorrelation pitch over the whole region. They agree with the counted value within 1.6% on every row.
- **Rows**: every half-column strip was tried; the drawn one is the most evenly spaced among the long
  strips within 1% of the autocorrelation pitch. The header says how many strips land within 3% of it.
- Every image was read over by eye for skipped or doubled marks.

## What limits each count

| fixture | note |
|---|---|
| jersey, knit_08 | Low resolution on jersey (35 px per column). Its course figure, 4.8% under the recorded 7.2, is close to the line; the same photo at `knit_08` size reads 6.83. |
| teal | The left quarter-inch marks give 269.3 px/in and the bottom inch lines 271.0; the recorded 272.8 is within 1.3%. |
| knit_01 | The four scales disagree: 330.7 (top), 340.0 (bottom), 336.6 (left), 338.9 (right), so about 3% of keystone or drawing error. The mean of the two scales along each axis was used; either scale alone leaves both axes within 5%. A red embroidered row splits the fabric, so both axes are counted below it. |
| knit_02 | Soft focus (see the 2026-12-11 notes below). |
| knit_05 | The swatch curves at the sides, so columns fan out; wales are counted in the middle band. |
| knit_06 | The top ruler is in cm and the left in inches, but they are the same scale (435.9 and 434.3 px/in). The note in `knit_sample_ground_truth.py` that they are at different physical scales is wrong. |
| knit_07 | Still on the needles and pinned. The tape sags and its inch gaps read 281 to 292 px; a pin covers the 4 in line. |
| knit_09 | Columns lean about 2°; wales are counted in a short band with the lean removed. The tape is straight to within 2° (under 0.1% on length). |

## 2026-12-11: teal W and knit_02 W

The first audit re-measured these two wale truths. Both disagreed with the photo by more than 5%. Eva
checked the annotated counts and ruled: correct both. Teal W is 3.5 (was 4.0; px/in stays 272.8).
knit_02 is 3.66 WPI at 1073 px/in (was 4.0 at 1187). What moved is in the main README, "Truth audit:
teal W and knit_02 W".

### Teal (`sarahmaker-knitting-gauge.jpg`)

- Recorded then: 4.0 WPI at 272.8 px/in. Provenance in the repo: "hand-counted by the person who took
  the photo" (README, "A real second photo"); no span or method is recorded.
- Ruler: the frame's own inch scale, lines 0 to 4 in at x = 85, 355, 625, 897, 1169, so
  271.0 px/in (the recorded 272.8 is within 0.7%).
- Count: 13 whole stitch columns span 1001 px = 3.69 in, which is **3.52 WPI**. Least-squares
  pitch over 27 leg valleys, in four separate height bands: 77.5 / 77.6 / 77.6 / 78.4 px,
  i.e. 3.46 to 3.50 WPI. Across the whole 4.00 in window that is 14.0 columns, not 16.
- Against the recorded 4.0 that is **-12%**, which is the app's reading (-11% to -13%) and the
  verify-by-counting reading (-11%).

![teal](teal_wale_count.jpg)

### knit_02 (`knit_sample_02.jpg`)

- Recorded then: 4.0 WPI at 1187 px/in. Provenance: "AI-estimated, human-verified (not hand-counted)",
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
