# Toiles and the fitting method (M11)

`draper/toile.js` (pure) and `draper/page-toile.js` (the "toile" tab). Checks: `tools/draper/checks/toile.mjs` (W1–W46, 48 checks),
`tools/draper/e2e/toile.mjs` (EW1–EW21, folded and unfolded, 42 checks). Every card, body and number used is invented
(`tools/draper/demos`). Nothing below was measured on a garment.

## What was built

1. **Substitute toile.** `substitute(pattern, A, B)` gives a derived copy of the pattern for cloth B in place of cloth A: every piece
   scaled across and along its own grain by stated factors, `fabric: 'toile'`, named "…, toile in B". Allowances are not scaled;
   notches keep their place along their edge; a stated seam ease grows with its seam. The pattern it was given, the project's steps
   and the block are not changed. `transfers(A, B)` lists what such a toile shows and does not. `mapBack` turns an amount measured
   on the toile into the amount on the pattern; `toileFitting` makes a fitting that `draper/fit.js` plans and applies as any other.
   `compatible(A, B)` refuses a stand-in that is too far away, with the numbers and with what would do.
2. **Wearable toile.** `wearable(pattern)` gives a derived copy with 2.5 cm on the fitting seams, each widened piece saying so in its
   name (which `print.js` prints on it). `print.js` was not changed: allowance is edge data, so the variant is a pattern.
3. **Fitting-method decision.** `decide(pattern, project, { replaceable })` recommends one of four ways with reasons, numbers and
   what each of the four costs and shows. `choose` keeps the choice in `project.choices` (`id: 'fitting-method'`, with `recommended`
   and `replaceable`); `history` shows it above the fittings.
4. **The tab.** The question, the recommendation and the four options with "choose this"; the substitute toile's numbers, the two
   lists, its PDF; "Measured on the toile" (a correction form, the amount carried back shown with what it will do, apply to the
   block); the wearable toile with its PDF; the history. Both PDFs are held by the same hard errors as the print tab
   (`rules.exportBlock` on the derived pattern).

## The rules, with their numbers

**Compensation.** As worn a knit is stretched `need = body / pattern − 1`. `need / card stretch` is the share of the card's load the
fit puts on the cloth. The toile is drafted so cloth B carries the same share: `need_B = need_A × stretch_B / stretch_A`,
`toile = body / (1 + need_B)`, `factor = toile / pattern`. Across uses `weft_pct`; along uses `warp_pct` and only when a length is
given (`opts.along`). Where the pattern is not smaller than the body, and between two wovens, the factor is 1.

Demo B: body 88, pattern 79.18. 88 / 79.18 − 1 = 11.138 %. Of 60 % that is 0.18563. Of 50 %: 9.281 %. Toile 88 / 1.09281 =
80.526 cm, 1.345 more, factor 1.01699. Along: 1. A 1.5 cm pinch on the toile is 1.5 / 1.01699 = 1.47 cm on the pattern.

**Which way an amount runs** (`mapBack`): across for back-neck, dart width, dart point to the side or centre, and take-in / let-out
at a seam that runs along the grain; along for lengthen, shorten, swayback, both shoulder corrections, dart point lower or higher,
and take-in at a seam that runs across (shoulder); an armhole pinch takes √((kx² + ky²) / 2). The result is rounded to 0.01 cm.

**Refusal** (`LIMITS`): one cloth under 10 % across and the other not (either way round); across stretch more than 25 % of the real
cloth's apart (60 against 40 is 33.3 %); the heavier more than 1.5 times the lighter. A stand-in for the demo jersey: 45 to 75 %
across, 127 to 285 g/m².

**What does not transfer**, listed when the cards differ by more than: drape coefficient 8 points; weight 15 %; stretch 5 points;
recovery 3 points. Seam behaviour is always on the list. Lengths, balance, neckline, dart placement, shoulder and armhole position
are always on the "shows" list.

**Wearable toile.** 2.5 cm on every edge in a seam whose id is or contains `side`, `shoulder`, `centre_back`, `underarm` (so
`peplum_side`, `sleeve_underarm`), and on the same edges of a layer cut from such a piece (`from`). Folds stay 0; a wider allowance
is never narrowed; necks, armholes, caps, hems only with `also`. Demo A: 18 edges on 9 pieces; each seam lets out 2 cm in all.

**Decision.** Close fit: a knit smaller than the body, or a woven under 10 cm of bust ease. Proven: the block has a fitting and nothing
open. Risk = (close ? 1 : 0) + (proven ? 0 : 1). Cloth from `project.stock[role]`, laid by `nest.nestRole` (the pattern, and its
wearable variant).

| | risk 2 | risk 1 | risk 0 |
|---|---|---|---|
| cannot be replaced | substitute if a stand-in card passes; else wearable if the toile and a second cut both fit; else substitute, stand-in still to find | same | wearable if it fits; else paper (woven) or straight |
| can be replaced | wearable if it fits; else substitute; else paper (woven) or straight | paper (woven); knit: wearable if it fits, else straight | straight |

A paper fit is never offered for a knit smaller than the body. Demo A, 2.30 m × 140 cm, cannot be replaced: garment 0.86 m, wearable
0.87 m, both fit, so the wearable toile.

## What is approximate

- Stretch is taken to grow evenly with load, so "same share of the card's stretch" stands for "same tension". The lines say so.
- "Across" for the body girth is `rules.girths`, which measures across the page; the scaling is across each piece's grain. They
  agree when body pieces are cut on the straight grain.
- The direction table in `mapBack` is by kind of correction, not by the geometry of the pinch.
- The room a wearable toile has (2 cm a seam) ignores what the stitching does to a curved seam when it is let out.
- The decision's cloth lengths are `nest.js`'s heuristic layout.

## Known gaps

- The toile pattern scales and prints every piece, layers and facings included, all as `fabric: 'toile'`. Choosing pieces is not built.
- Pieces on different grains (a bias flounce on a straight bodice) scale in different directions; the seam between them is reported as
  no longer matching, and is not trued.
- Along compensation has no body measure of its own: it is used only when a caller gives `opts.along`. The page never does.
- The page does not lay out the toile in cloth B's own width; the cost line uses the real cloth's layout length.
- On the print, the longer piece name sits on the lengthen/shorten line's words where the label already sat on that line.
- The toile tab's correction form is a second copy of the fit tab's (`places`, `groups`, the apply sequence), without "part-way: cm".
- Only the `main` role is judged by the decision; an overlay cloth that cannot be replaced is not asked about.
- Safari and a real Pencil were not tried.

## Decisions for Eva

1. The compensation rule itself: equal share of each card's stretch, per direction.
2. Stand-in limits: 25 % apart in across stretch, 1.5 times in weight, never across the 10 % line. No limit on drape or recovery; those go on the "does not show" list.
3. Thresholds of that list: drape 8 points, weight 15 %, stretch 5 points, recovery 3 points.
4. An amount mapped back is rounded to 0.01 cm (1.47, not 1.5).
5. Wearable toile: 2.5 cm; fitting seams found by seam name; layers follow their base; facings do not; hems, necks and armholes only when asked.
6. A widened piece's name on the print: "Back (wearable toile: 2.5 cm on shoulder, side)".
7. The decision table above, and what counts as a close fit (woven under 10 cm bust ease) and a proven block (one fitting, nothing open).
8. A proven block with a close-fitting woven in replaceable cloth gets "paper fit", not "cut straight".
9. Irreplaceable cloth with enough for two cuts and no stand-in gets the wearable toile, not "find a stand-in".
10. The choice is kept in `project.choices` (id `fitting-method`), and a toile fitting in `project.fittings` with `garment: 'toile'` and the stand-in as `fabric`.
11. The toile PDFs are held by the design's hard errors, like the print tab.

## Changes needed from the page owner

- `draper/panels.js`: one line appended (`import toile …; EXTRA.push(toile);`). Fold it into the list if preferred.
- `draper/page-fit.js`: export `places`, `groups`, `correctionOf` and `apply` (or move them to one module) so the toile tab stops carrying a copy.
- `draper/project.js`: add `toile` use of `choices` to the comment on what a project keeps (`fitting-method`).
- `tools/draper/MEGA-PLAN.md`: M11 status, decisions and the gate counts.
- Nothing was needed in `draper.js`, `steps.js`, `print.js`, `nest.js`, `rules.js` or `fit.js`. No new step: a toile is a derived copy, so `docs/draper-ops.md` is unchanged.
