# The rules engine (`draper/rules.js`, the review tab)

`review(pattern, project)` gives `{ errors, warnings, asks, assumptions }`. Errors stop printing (`exportBlock`). Nothing below was
measured: each number is from `docs/draper-conventions.md` ("conventions"), from the review's own list ("review"), or from ordinary
sewing practice ("practice"). All are named in `R` at the top of `rules.js`.

## Hard errors

| Code | Fires when | Number, and where it is from |
|---|---|---|
| `units` | `units` is not `"cm"` | conventions |
| `seam-unstated` | two sides differ by more than 3 mm and the seam states no ease or gather | 3 mm, the format |
| `seam-length` | the lengths differ from the stated ease or gather by more than 3 mm | 3 mm, the format |
| `seam-notch`, `seam-broken` | paired notches more than 3 mm apart; a seam that cannot be walked | the format |
| `corner` | the outline crossing a seam end is more than 25° off 180° | practice; 12 to 25° is a warning |
| `match-missing` | a seam over 15 cm, or with 1 cm of ease or more, has no match point | 15 cm: review. 1 cm: filled in |
| `match-gather` | a gathered seam has fewer than two numbered match points | conventions (start and end) |
| `match-curve` | a sleeve cap, or two curved edges, joined with fewer than two | review |
| `no-allowance` | an edge in a seam or finish has allowance 0, is not on the fold, and its finish does not say raw | conventions; the proposed width is theirs (1 cm curve, 1.5 cm straight, hem 2.5 woven / 2 knit) |
| `no-grain`, `no-name`, `no-cut` | the piece lacks it | conventions |
| `fold-curved`, `fold-sewn` | the fold edge is curved, or is in a seam | review |
| `blank-missing` | a cuff or band by name, or a rectangle sewn on along one long edge with the other long edge free, has no `blank` | review |
| `cap-ease-missing` | a set-in sleeve seam (`…_cap`, or edges `cap_*`) has no `ease` | review |
| `cap-ease` | cap ease outside 0 to 6 cm in a woven | practice |
| `dart-wide` | a dart over 9 cm, or over 25 % of the piece's width along the mouth | practice |
| `dart-legs` | legs more than 3 mm apart | the walk's 3 mm |
| `dart-outside`, `dart-edge` | point outside the piece, or under 1.5 cm from another edge | practice |
| `dart-off`, `dart-aim` | point over 4 cm from `bust_point` / `shoulder_blade`; centre line over 25° away from it | practice |
| `no-opening` | no opening, and the neck (stretched by the card) cannot pass the head, or the smallest of waist, bust and hem cannot pass the bust (a top) or the hip (no neck) | conventions: check against the measurement |
| `stretch-short` | negative ease that needs more stretch than the card has | conventions |

## Warnings

`corner` (12 to 25°, or an inward corner between two unsewn edges, as a boat neck makes at the shoulder) · `match-unnumbered` (named
notches) · `match-number` (one number on two seams) · `match-one-piece` · `loose-edge` · `no-lengthen-line` · `allowance-differs` ·
`cap-ease-knit` (over 1.5 cm in a knit) · `dart-to-point` (under 2 cm from the bust point, woven, bust ease under 10 cm) ·
`closure-in-note` · `closure-zipper` · `no-head` · `ease-for-knit` · `stretch-tight` (under twice the stretch needed: the conventions' 22.2 %
for −10 %) · `too-stiff` (gather ≥ 1.5, a flounce or a bias piece in a card with drape coefficient over 60 % or bending length over
2.5 cm) · `interface` (cuff, band, facing in a card under 45 %) · `bias-unstable` (grain 20 to 70° off; bias stretch over 8 %, recovery
under 85 %, or a knit or chiffon) · `nap` · `machine` (serger, overlocker, coverstitch) · `knit-stitch` · `fray`.

`ease-for-knit`: a card counts as stretch from 10 % across. Target ease = the smaller of −10 % and what half the card's stretch
allows, `1 − 1/(1 + stretch/2)`. Amount = garment − body × (1 − target).

## Corner exceptions

Not checked: a seam to its own mirror; a gathered seam; a facing's seam; an end that meets a fold or a dart; an end where both
outlines run straight on (a slit).

## Questions (never decided here)

`overlay-layers`, `overlay-darts`, `overlay-closure`, `woven-ease`, `neckline-depth`, `shoulder-width`, `cap-symmetry`, `peplum-shape`.
`answer(project, ask, optionId)` returns the new `choices`; an answered question is listed as assumed and can be asked again.

## What the demos give

**Demo A** (its steps, its three cards): 1 error, `match-missing` on the 16 cm peplum side seam (one step puts it right).
Warnings: `match-unnumbered` (side seam, fs1/bs1), `match-one-piece` (sleeve underarm, 42.8 cm), `loose-edge` (cuff, bottom),
`dart-to-point` (front waist dart ends on the bust point), `closure-in-note` (centre back), `interface` (cuff and facings in crepe),
`fray` (crepe), `fray` (chiffon). Seven questions: the three overlay ones, woven ease (6.4 cm at the bust), neckline depth, cap
symmetry, peplum shape.

**Demo B** (its steps, viscose jersey): no error. Warnings: `corner` twice on the shoulder seam (49° inward at the boat neck, 13° at
the shoulder tip), `knit-stitch`. Questions: neckline depth, shoulder width (the seam is 10.6 cm longer than the shoulder).

## Approximate

- Girths come from names: edges `neck*`, `waist*`, `hem*`; bust is each piece's width just under `underarm`. Demo A reads 94.4 cm
  where the block's note says 96 (the shaped centre back is not counted).
- A gathered seam is checked for two match points, not for where they sit.
- A piece's width for a dart is the whole piece along the mouth's direction, not at the dart's level.
- Nap reads the order of the grainline's two points as its direction.
- An answer is kept by its code; it stays when the numbers in the question change.
- A match point cannot be stored on a seam whose two sides are on one piece (notch ids are unique in a piece), so that case is a warning.

## Decisions for Eva

1. Ease under 1 cm needs no match point (the 4 mm at the shoulder).
2. A corner over 25° stops printing, except an inward corner between two unsewn edges (boat neck), which is only said.
3. A seam to its own mirror image needs no match point.
4. A card is a stretch cloth from 10 % across.
5. Stiff and limp thresholds (60 %, 2.5 cm, 45 %) were set against the invented cards.
6. A top's waist is checked against the bust only; a garment with no neck against the hip.
7. Serger wording, zipper and missing lengthen line are warnings, not errors.
8. `closure` on a seam is `hooks | snaps | lacing | zipper | buttons`; buttons with `decorative: true` are not an opening; a note naming hooks, snaps, lacing or a zipper counts, with a warning.
