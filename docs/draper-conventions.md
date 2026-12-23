# Draper conventions

The rules every pattern, tool and instruction in this project follows. They are Eva's, given on Dec 23, 2026. A line marked
*(filled in)* was decided while writing this page because the rule left it open. Those can be overturned.

## Units

- Geometry is in **centimetres**. Tolerances and errors are in **millimetres**.
- Units are required data. A file that does not say its units is refused. Nothing guesses them, not from the size of the
  numbers and not from a default.

## Seam allowance

| Where | Allowance |
|---|---|
| Necklines, armholes, sleeve caps, any tight curve | 1 cm |
| Side, shoulder, centre back and centre front seams | 1.5 cm |
| Hem, woven | 2.5 cm |
| Hem, knit | 2 cm |
| An edge on the fold | 0 |
| Waist, yoke, princess and other joining seams | 1.5 cm where nearly straight, 1 cm where tightly curved *(filled in)* |
| An edge left raw | 0 *(filled in)* |

- The **stitching line and the cutting line are both drawn**, on screen and on paper.
- Both sides of a seam get the same allowance. *(filled in)*

## Drafting

- **No named block system.** Blocks come from the dress-shell pipeline (body measurements and a traced silhouette) and generic
  flat-pattern principles. No document says "Aldrich", "Armstrong" or the like.
- **Long torso is the routine fit adjustment.** Every bodice piece has a lengthen/shorten line. A bodice piece without one is not
  finished.

## Match points

- Match points are **numbered**, not cut as single and double notches. Point 1 on one piece meets point 1 on the other: 1↔1, 2↔2.
- A number is used for one place in the garment. The same number never appears at two unrelated places. *(filled in)*
- A gathered or ruched stretch has a match point at its **start** and at its **end** on both pieces.

## Ease

- **Woven:** ease is decided per design. It is a taste call. A session proposes a number and says what it will look like; Eva
  confirms it. It is never filled in silently.
- **Knit:** the default is **−10 %** (the garment is a tenth smaller than the body, across).
- A knit is **flagged when the fabric cannot stretch that far** in comfort. A garment at −10 % has to stretch 11.1 % to reach the body
  (1 / 0.9), before anyone moves. The flag goes up when the card's crosswise stretch is under **twice** that, 22.2 %. *(filled in: the factor of two is a rule of
  thumb, to be corrected by the first real garment)*

## Equipment and stitches

A **regular sewing machine only**. No pattern or instruction may need a serger or a coverstitch.

| | Use |
|---|---|
| Woven seams | straight stitch; edges zigzagged, bound or enclosed |
| Knit seams | the machine's stretch stitch, or a narrow zigzag |
| Knit hems | twin needle, or zigzag |
| Raw edges | wherever the fabric does not fray or run |

## Closures

1. Pull-on, wherever the fabric and shape allow.
2. Otherwise hooks and eyes, snaps, or lacing.
3. Avoid zippers and buttonholes. When only a zipper would work, **say so** and why, before drafting further.

A pull-on opening has to pass the widest part it goes over. Check it against the measurement, not by eye.

## Markings on every piece

Grainline · numbered match points · name and label · how many to cut and in which fabric · fold line · drill holes (dart points,
pocket corners) · lengthen/shorten line · stitching line and cutting line.

## Output

A home printer, tiled on **letter or A4**. Every sheet set has a 5 cm test square.

## Instructions

- Detailed, and each step says **why** it is done that way or at that point.
- Plain factual wording. No flavour text, no encouragement, no adjectives doing a number's job.
- Every length in a step is worked out from the pattern, never typed.

## Privacy

Nothing the user enters leaves the device: no measurement, body mesh, scan, fabric card, project or photo is uploaded, committed or
deployed. The rule and what holds it are in `tools/draper/PLAN.md`. Everything in this repository is invented and says so.
