# Bloom: written figures no CI clause reads (audit, Dec 15)

Measured on `bec1e5f`, Node 22, EXPORT mode. No geometry file, registry, gate assertion, CI-held
magnitude or workflow was changed: only notes, comments and two new tools.

## 1. What was included

A figure is in the audit when all of these hold:

- it is a number in `CLAUDE.md`'s bloom sections, or in the wording of a note or comment beside a
  declared list in `tools/` (never the list's gated magnitude itself);
- it is the latest present-tense statement of that quantity, with no dated correction after it;
- a later session would plan against it (a triangle count, a share of the export budget, a list's
  size, a control's range, a count of things that fit);
- no CI clause reads the written text.

Left out: figures a session records about its own tree with a commit named ("measured on `<sha>`"),
byte-partition counts, runner timings, and pixel figures.

## 2. The table

Run `node tools/bloom-written-figures.mjs --md` to reproduce it (about 4 minutes; `--quick` skips the
heavy builds; `--only <regex>` picks figures). Verdicts:

- STILL TRUE: the written value is what the tree measures.
- NOTED: the written value is stale and a dated note after it carries the measured value. Every
  NOTED row but two was STALE before this audit; the two (`INFILL x 40 x 3`, `UMBEL: SIZE CORNER`)
  were noted on Dec 14.

| figure | where | written | measured | verdict | measured by |
|---|---|---|---|---|---|
| default bloom | `CLAUDE.md:5448` | 24,688 | 24,688 | STILL TRUE | DEFAULTS |
| infilled default bloom | `CLAUDE.md:6983` | 118,480 | 108,928 | NOTED | row INFILL: the ruled defaults |
| INFILL x 40 x 3 | `CLAUDE.md:7011` | 1,126,592 | 1,035,632 | NOTED | row INFILL: x 40 petals x 3 whorls |
| PEBBLE default bloom | `CLAUDE.md:1632` | 158,912 | 158,912 | STILL TRUE | row TEXTURE: PEBBLE at the shipped height |
| PEBBLE 40 x 3 at the edge in force | `CLAUDE.md:1584` | 1,478,672 | 1,614,436 | NOTED | state PEBBLE x 40 petals x 3 whorls |
| UMBEL: SIZE CORNER | `CLAUDE.md:7283` | 1,381,266 | 496,474 | NOTED | row UMBEL: SIZE CORNER |
| mophead clamp corner, built | `CLAUDE.md:7326` | 1,297,914 | 1,837,914 | NOTED | row MOPHEAD: THE CLAMP CORNER |
| mophead clamp corner, asked | `CLAUDE.md:7325` | 3,105,930 | 3,129,354 | NOTED | that row's budgetClamp.askedTotal |
| mophead clamp corner, florets a ray | `CLAUDE.md:7326` | 5 | 7 | NOTED | that row's budgetClamp.floretsPerRay |
| mophead floret on a pedicel | `CLAUDE.md:7324` | 8580 | 8580 | STILL TRUE | row MOPHEAD: THE MOPHEAD, budgetClamp.floretTris |
| coil cost corner | `CLAUDE.md:2165` | 552,688 | 552,688 | STILL TRUE | row STAMENS: 120 DISC x COILED … the cost corner |
| coil cost corner, share of the cap | `CLAUDE.md:2165` | 36.8 | 27.6 | NOTED | that count / EXPORT_TRI_CAP |
| braid cost corner | `CLAUDE.md:2209` | 552,688 | 552,688 | STILL TRUE | row BRAID: 120 DISC … the cost corner |
| braid cost corner, share of the cap | `CLAUDE.md:2210` | 36.8 | 27.6 | NOTED | that count / EXPORT_TRI_CAP |
| sepal tiers budget corner, share of the cap | `CLAUDE.md:4761` | 72 | 54 | NOTED | the WING row at sepalTipShape 3.00, / EXPORT_TRI_CAP |
| sepal tiers, triangles a tier | `CLAUDE.md:4761` | 238,960 | 238,960 | STILL TRUE | that state at 4 tiers minus 3 tiers |
| simple leaf corner | `CLAUDE.md:5051` | 99,946 | 99,946 | STILL TRUE | row LEAVES: whorled x 8 nodes |
| simple leaf corner, share of the cap | `CLAUDE.md:5051` | 6.66 | 5 | NOTED | that count / EXPORT_TRI_CAP |
| compound leaf corner | `CLAUDE.md:5093` | 721,114 | 721,114 | STILL TRUE | row COMPOUND: whorled x 8 … the cost corner |
| compound leaf corner, share of the cap | `CLAUDE.md:5093` | 48.1 | 36.1 | NOTED | that count / EXPORT_TRI_CAP |
| lobed leaf corner | `CLAUDE.md:5234` | 192,874 | 192,874 | STILL TRUE | row LOBED: whorled x 8 … the cost corner |
| lobed leaf corner, share of the cap | `CLAUDE.md:5234` | 12.9 | 9.6 | NOTED | that count / EXPORT_TRI_CAP |
| triangles a simple leaf | `CLAUDE.md:5050` | 3044 | 3044 | STILL TRUE | one leaf on a 70 mm stem minus the stem alone |
| triangles a compound leaf | `CLAUDE.md:5154` | 15,366 | 15,366 | STILL TRUE | one compound leaf minus the stem alone |
| triangles a lobed leaf | `CLAUDE.md:5234` | 6916 | 6916 | STILL TRUE | one lobed leaf minus the stem alone |
| domed hub | `CLAUDE.md:1959` | 3456 | 3456 | STILL TRUE | headRise 0.5 minus the default, plus the flat hub's 192 |
| sphere hub | `CLAUDE.md:2036` | 6720 | 6720 | STILL TRUE | CONTINUOUS x SPHERE minus CONTINUOUS, plus 192 |
| triangles a stamen | `CLAUDE.md:2407` | 560 | 560 | STILL TRUE | 2 stamens minus 1 |
| triangles a six-lobed stamen | `CLAUDE.md:2407` | 3240 | 3240 | STILL TRUE | 2 minus 1 at 6 lumps x 12 points x roundedness 0 |
| default raceme | `CLAUDE.md:5565` | 96,562 | 96,562 | STILL TRUE | row INFLO: the raceme |
| INFLO: ALL MAX | `CLAUDE.md:5484` | 143,352 | 143,446 | NOTED | row INFLO: ALL MAX |
| raceme budget corner, share of the cap | `CLAUDE.md:5485` | 17.3 | 13 | NOTED | row REACH INSET: THE BUDGET CORNER / EXPORT_TRI_CAP |
| NODE LAWS corner, share of the cap | `CLAUDE.md:5486` | 10.1 | 7.6 | NOTED | row NODE LAWS: ALL MAX at 35 deg / EXPORT_TRI_CAP |
| four-petal full-lattice floret | `CLAUDE.md:7294` | 12,440 | 12,440 | STILL TRUE | DEFAULTS at 4 petals |
| full-lattice florets that fit the cap | `CLAUDE.md:7294` | 120 | 160 | NOTED | floor(EXPORT_TRI_CAP / 12,440) |
| texture cap row, 50 mm petal | `docs/bloom-state-of-play-dec-2026.md:481` | 1,970,596 | 1,970,596 | STILL TRUE | that row |
| texture cap row, the whole bloom | `docs/bloom-state-of-play-dec-2026.md:482` | 1,899,024 | 1,899,024 | STILL TRUE | that row |
| ALL MAX export refusal | `CLAUDE.md:1401` | 3,334,106 | 3,334,106 | STILL TRUE | EXPORT_REFUSED_XFAIL (XR1 holds it in CI; not built here) |
| texture-cap export refusal | `CLAUDE.md:7439` | 1,873,538 | 2,224,952 | NOTED | EXPORT_REFUSED_XFAIL (XR1 holds it in CI; not built here) |
| ALL MAX census pairs | `CLAUDE.md:1402` | 78,222 | 77,816 | NOTED | SELF_INTERSECTION_XFAIL (bloom-allmax-census.yml holds it in CI; not censused here) |
| live matrix rows | `CLAUDE.md:1891` | 1708 | 1708 | STILL TRUE | buildMatrix().length |
| newest frozen phase | `CLAUDE.md:1892` | 96 | 96 | STILL TRUE | FROZEN_BASE_COMMITS |
| rows in the newest frozen phase | `CLAUDE.md:1892` | 1685 | 1685 | STILL TRUE | FROZEN_MATRICES.phase96() |
| frozen baselines the tag script pins | `CLAUDE.md:589` | 16 | 95 | NOTED | FROZEN_BASE_COMMITS (the script reads it) |
| SELF_INTERSECTION_XFAIL entries | `CLAUDE.md:7031` | 214 | 210 | NOTED | the exported map |
| EXPORT_REFUSED_XFAIL entries | `CLAUDE.md:6070` | 1 | 2 | NOTED | the exported map |
| INFLO_OVERTOP_XFAIL entries | `CLAUDE.md:5548` | 0 | 0 | STILL TRUE | the exported map |
| I1_XFAIL entries | `CLAUDE.md:6916` | 1 | 0 | NOTED | keys counted in tools/verify-bloom-infill.mjs |
| wall instrument SELF_XFAIL entries | `CLAUDE.md:2504` | 3 | 6 | NOTED | keys counted in tools/bloom-wall-thickness.mjs |
| TAG_PUSH_XFAIL entries | `CLAUDE.md:3295` | 8 | 10 | NOTED | [phaseN]= lines in tools/publish-frozen-tags.sh |
| panel gate routes | `CLAUDE.md:844` | THIRTY-SEVEN | THIRTY-SEVEN | STILL TRUE | the negative control's banner in tools/verify-bloom-panel.mjs |
| export gate shards | `CLAUDE.md:7587` | 8 | 8 | STILL TRUE | SHARDS in bloom-export-watertight.yml |
| connectedness gate shards | `CLAUDE.md:7626` | 8 | 8 | STILL TRUE | the shard list in bloom-connectedness.yml |
| scopeable petal ids | `CLAUDE.md:924` | 33 | 33 | STILL TRUE | bloom-file.js SCOPEABLE_IDS |
| EXPORT_TRI_CAP | `CLAUDE.md:1781` | 2,000,000 | 2,000,000 | STILL TRUE | bloom-geometry.js |
| EXPORT_TRI_BUDGET is the same number | `CLAUDE.md:1782` | 2,000,000 | 2,000,000 | STILL TRUE | bloom-geometry.js |
| MIN_FEATURE_MM | `CLAUDE.md:4087` | 1 | 1 | STILL TRUE | bloom-geometry.js |
| STEM_MIN_WALL_MM | `CLAUDE.md:4088` | 1.5 | 1.5 | STILL TRUE | bloom-geometry.js |
| MAX_LAYERS | `CLAUDE.md:1935` | 6 | 6 | STILL TRUE | bloom-geometry.js |
| BLADE_ROWS | `CLAUDE.md:2493` | 56 | 56 | STILL TRUE | bloom-geometry.js |
| APEX_NU_ABOVE | `CLAUDE.md:2885` | 112 | 112 | STILL TRUE | bloom-geometry.js |
| LOBED_BLADE_ROWS | `CLAUDE.md:5233` | 130 | 130 | STILL TRUE | bloom-geometry.js |
| LEAF_ARC_ROWS | `CLAUDE.md:5278` | 3 | 3 | STILL TRUE | bloom-geometry.js |
| RIM_BEAD_SEGMENTS | `CLAUDE.md:409` | 4 | 4 | STILL TRUE | bloom-geometry.js |
| apex face width | `CLAUDE.md:2866` | 0.4 | 0.4 | STILL TRUE | 2 x APEX_HALF_MM |
| APEX_ARC_ROWS | `CLAUDE.md:2924` | 6 | 6 | STILL TRUE | bloom-geometry.js |
| FOLD_CLAMP_MARGIN | `CLAUDE.md:3058` | 1.25 | 1.25 | STILL TRUE | bloom-geometry.js |
| LADDER_MAX_GAP_FACTOR | `CLAUDE.md:3543` | 1.4 | 1.4 | STILL TRUE | bloom-geometry.js |
| LADDER_ARC_SHARE | `CLAUDE.md:2808` | 0.7 | 0.7 | STILL TRUE | bloom-geometry.js |
| TEXTURE_EDGE_CAP_MM | `CLAUDE.md:1582` | 0.5 | 0.5 | STILL TRUE | bloom-geometry.js |
| STEM_NODE_JOINT_DIAMETERS | `CLAUDE.md:5360` | 1.25 | 1.25 | STILL TRUE | bloom-geometry.js |
| INFILL_DROP_PASSES | `CLAUDE.md:6732` | 2 | 2 | STILL TRUE | bloom-geometry.js |
| infill hole bar | `CLAUDE.md:6906` | 1.5 | 1.5 | STILL TRUE | INFILL_HOLE_MM |
| NOZZLE_MM | `CLAUDE.md:5409` | 0.8 | 0.8 | STILL TRUE | 2 x NOZZLE_MM |
| BONE2_HY_SNAP_MM | `CLAUDE.md:1797` | 0.003 | 0.003 | STILL TRUE | bloom-geometry.js |
| petalLength range | `CLAUDE.md:1369` | 20..100 / 35 | 20..100 / 35 | STILL TRUE | registry |
| petalWidth range | `CLAUDE.md:1398` | 8..46 / 16 | 8..46 / 16 | STILL TRUE | registry |
| petalTilt range | `CLAUDE.md:6111` | 0..120 / 25 | 0..120 / 25 | STILL TRUE | registry |
| petalTipShape range and default | `CLAUDE.md:2749` | 0.6..3 / 1.7 | 0.6..3 / 1.7 | STILL TRUE | registry |
| infill ruled defaults | `CLAUDE.md:6904` | 20 / 5 / 0.3 / 1.65 | 20 / 5 / 0.3 / 1.65 | STILL TRUE | registry |
| infillRound default | `CLAUDE.md:6993` | 0.6 | 0.6 | STILL TRUE | registry |
| textureHeight range | `CLAUDE.md:1545` | 0.4..1.5 | 0.4..2.5 | NOTED | registry |
| textureSize range | `CLAUDE.md:1546` | 1.6..12 | 1.6..12 | STILL TRUE | registry |
| ribSpacing range and default | `CLAUDE.md:1874` | 1.6..8 / 2 | 1.6..8 / 2 | STILL TRUE | registry |
| ribHeight range and default | `CLAUDE.md:1875` | 0.3..2.5 / 0.3 | 0.3..2.5 / 0.3 | STILL TRUE | registry |
| leafAngle default | `CLAUDE.md:4780` | 35 | 35 | STILL TRUE | registry |
| leafArch range | `CLAUDE.md:5052` | -90..180 / 0 | -90..180 / 0 | STILL TRUE | registry |
| leafCup range and default | `CLAUDE.md:5054` | -0.8..1.2 / 0.35 | -0.8..1.2 / 0.35 | STILL TRUE | registry |
| leafTipShape default | `CLAUDE.md:4958` | 0.6..3 / 1.3 | 0.6..3 / 1.3 | STILL TRUE | registry |
| leafDivergence range | `CLAUDE.md:5029` | 90..180 / 180 | 90..180 / 180 | STILL TRUE | registry |
| lobed mum defaults | `CLAUDE.md:5205` | 0.22 | 0.22 | STILL TRUE | registry lobedToothDepth |
| lobedRound default | `CLAUDE.md:5206` | 0..0.5 / 0.12 | 0..0.5 / 0.12 | STILL TRUE | registry |
| lobedToothCount default | `CLAUDE.md:5233` | 4 | 4 | STILL TRUE | registry |
| stemCut default | `CLAUDE.md:5405` | FLORIST | FLORIST | STILL TRUE | registry |
| hub join default | `CLAUDE.md:7378` | CURVED / 0.5 | CURVED / 0.5 | STILL TRUE | HUB_STYLE_DEFAULT / HUB_SHAPE_AMOUNT_DEFAULT |
| sepalHeight default | `CLAUDE.md:4628` | 0.75 | 0.75 | STILL TRUE | registry |
| sepalTiers range | `CLAUDE.md:4750` | 1..4 / 1 | 1..4 / 1 | STILL TRUE | registry |
| stamenSpread range | `CLAUDE.md:2117` | 0.6..6 | 0.6..6 | STILL TRUE | registry |
| umbel defaults | `CLAUDE.md:7252` | 2..12 / 6 / OFF | 2..12 / 6 / OFF | STILL TRUE | registry |
| pedicel length ceiling | `CLAUDE.md:5451` | 250 | 250 | STILL TRUE | PEDICEL_LENGTH_RANGE |
| varianceSpacing ceiling | `CLAUDE.md:7566` | 0.9 | 0.9 | STILL TRUE | VARIANCE_SPACING_RANGE |
| layer petal count range | `CLAUDE.md:838` | 3..40 | 3..40 | STILL TRUE | LAYER_PETAL_COUNT_RANGE |
| layer ring range | `CLAUDE.md:814` | 0.1..2 | 0.1..2 | STILL TRUE | LAYER_RING_RANGE |
| note: ALL MAX refusal, share of the cap | `tools/bloom-harness.mjs:17183` | 166.7 | 166.7 | STILL TRUE | the entry's own tris / EXPORT_TRI_CAP |
| comment: the export budget above EXPORT_REFUSED_XFAIL | `tools/bloom-harness.mjs:17090` | 2,000,000 | 2,000,000 | STILL TRUE | bloom-geometry.js |
| header: the export budget in the infill budget gate | `tools/verify-bloom-infill-budget.mjs:11` | 2,000,000 | 2,000,000 | STILL TRUE | bloom-geometry.js |

STILL TRUE 80 · NOTED 26 · STALE 0 · NOT FOUND 0 · ERROR 0

Two more stale figures were checked by other tools and are not in that table:

| figure | where | written | measured | verdict | measured by |
|---|---|---|---|---|---|
| combination gate totals | `CLAUDE.md` (the gate-hygiene note) | 513 cells, 179 declared | 856 cells, 55 pairs + 5 triples, 302 under the bar, all declared | STALE, noted | `node tools/bloom-combination-gate.mjs` (15 min, exit 0) |
| floor florets that fit the budget | `CLAUDE.md` (the mophead block) | 225 | 300 | STALE, noted | the tool's floret build against `EXPORT_TRI_CAP` |

Read from a CI-held list, not built here (each is over the per-command time limit): the `ALL MAX`
refusal count (3,334,106, still true by the list), the texture-cap refusal (2,224,952) and the
`ALL MAX` census (77,816 pairs / 34.0787 mm).

### Can't measure with a Node tool

| figure | why |
|---|---|
| page timings (held-slider step, page profile, BONE full build in Chromium) | browser and machine dependent |
| CI wait durations | runner dependent; `CLAUDE.md` already says to read `actions_list` |
| the live row label "2,036,036 tris at 0.40 mm" on the texture-cap row | needs a pinned-edge build of a row past the time limit; the built row reads 1,970,596 coarsened |
| pair counts quoted as history inside xfail notes | they describe older trees |

### Reported, not changed

- Three live matrix row labels carry stale budget text ("10.1% of budget", "17.3% of budget",
  "2,036,036 tris at 0.40 mm"). A label is row data and frozen matrices pin it, so it stays; the
  measured shares are 7.6% and 13.0%.
- `tools/bloom-harness.mjs` still says "36.8% of the budget" in one comment near the coil rows
  (27.6% of the cap now). Not edited.
- No CI-held magnitude was found wrong.

## 3. Corrections made

One commit per correction. In `CLAUDE.md` each is a dated note appended after the figure; the
original text stays. In `tools/` only wording changed.

- `9511ced` Written-figure tool: NOTED is read from the file (a dated note carrying the measured value); quotes re-pointed after the corrections
- `b3686db` Written-figure audit: infill budget gate header: export budget 1,500,000 -> 2,000,000
- `3fd3462` Written-figure audit: harness comment: export budget 1,500,000 -> 2,000,000
- `615416a` Written-figure audit: ALL MAX refusal note: 222.3% of 1,500,000 -> 166.7% of the 2,000,000 cap (wording only; tris 3334106 untouched)
- `9e32754` Written-figure audit: floor florets that fit 225 -> 300
- `b425c6f` Written-figure audit: combination gate declared cells 179 -> 302 (856 cells, 55 pairs + 5 triples)
- `b05822b` Written-figure audit: I1_XFAIL entries 1 -> 0
- `d9afc69` Written-figure audit: EXPORT_REFUSED_XFAIL entries 1 -> 2
- `e3a6a2b` Written-figure audit: wall instrument SELF_XFAIL entries 3 -> 6
- `072286d` Written-figure audit: frozen baselines pinned 16 -> 95
- `20e3271` Written-figure audit: TAG_PUSH_XFAIL entries 8 -> 10
- `e3cef2a` Written-figure audit: SELF_INTERSECTION_XFAIL entries 214 -> 210
- `d513dfd` Written-figure audit: textureHeight range 0.4-1.5 -> 0.4-2.5
- `da8f3da` Written-figure audit: full-lattice florets that fit 120 -> 160
- `dcde23c` Written-figure audit: NODE LAWS corner share 10.1% -> 7.6%
- `f725e26` Written-figure audit: raceme budget corner share 17.3% -> 13.0%
- `0d49e72` Written-figure audit: INFLO: ALL MAX 143,352 -> 143,446
- `b8c4c13` Written-figure audit: lobed leaf corner share 12.9% -> 9.6%
- `36a772d` Written-figure audit: compound leaf corner share 48.1% -> 36.1%
- `85fef38` Written-figure audit: simple leaf corner share 6.66% -> 5.0%
- `e744e7f` Written-figure audit: sepal tiers budget corner share 72.0% -> 54.0%
- `e7e1902` Written-figure audit: braid cost corner share 36.8% -> 27.6%
- `20eaec8` Written-figure audit: coil cost corner share 36.8% -> 27.6%
- `15eb43e` Written-figure audit: mophead clamp corner asks 3,105,930 / builds 1,297,914 / 5 a ray -> 3,129,354 / 1,837,914 / 7
- `3ca5947` Written-figure audit: ALL MAX census 78,222 -> 77,816 pairs
- `61e0a6b` Written-figure audit: texture-cap refusal 1,873,538 -> 2,224,952
- `47b1475` Written-figure audit: PEBBLE 40 x 3 corner 1,478,672 at 0.41 mm -> 1,614,436 at 0.40 mm
- `8a0bb0d` Written-figure audit: infilled default bloom 118,480 -> 108,928
- `864d545` Add bloom-written-figures and bloom-infill-width-compare (Node, not in CI)

Most of the stale shares have one cause: the export budget went from 1,500,000 to 2,000,000 in #483
(`07c2997`) and the percentages written against the old budget were not revisited. Counts moved by
#300 / #422 (infill), #435 and #472 (census, umbel), #472 and #483 (mophead clamp). Where a mover
was not cheap to find the note says "not attributed".

## 4. The infill width estimator against I1

Measured only; nothing in the generator changed. `node tools/bloom-infill-width-compare.mjs`
(17 s) prints, per hole, the builder's width (`infillWidthMm`) less I1's on-object width. The bar is
1.50 mm.

| state | min | median | max |
|---|---|---|---|
| ruled defaults | −0.039 | −0.002 | +0.001 |
| density 40 | −0.012 | −0.002 | +0.001 |
| petalWidth 8 | −0.021 | 0.000 | 0.000 |
| roll 330 | −0.130 | −0.007 | +0.022 |
| cup 1.2 × curl 180 | −0.597 | −0.098 | +0.137 |
| cup 1.2 × curl 360 | −0.434 | −0.008 | +0.045 |
| ALL FORM MAX | −4.869 | −0.049 | +0.380 |
| ALL FORM MAX × density 40 | −3.546 | −0.280 | +0.242 |

- On a flat plan the two agree to a few hundredths of a millimetre.
- On a curved plan they disagree in both directions. Mostly the builder reads narrower, which only
  costs holes: on ALL FORM MAX × density 40 it drops two holes I1 reads at 1.61 and 1.69 mm.
- The builder can also read wider, by up to 0.38 mm. That is the unsafe direction. No kept hole is
  under the bar by I1 on any of the eight states today; the tightest is ALL FORM MAX at 1.5012 mm,
  1.2 µm over.
- They are different quantities. The builder takes the largest non-empty inset of the plan polygon,
  with per-edge surface offsets from the metric field. I1 takes twice the shortest in-sheet path
  from the hole's centre to its rim.
- `I1_XFAIL` is empty since #424 (`31b89e7`); the row it declared reads 1.5012 mm now.

To close it, the builder would decide with I1's in-sheet measure. That is a generator change and
moves bytes on curved infilled rows. Giving I1 the builder's estimator instead would stop the gate
measuring the object.

## 5. Issues #106 and #108 (flower)

Both are still live. Neither issue was commented on or closed.

- **#106 (the spine law is missing).** `tools/verify-junction-continuity.mjs` still sets
  `XFAIL_LAW_MISSING_ISSUE = 106`; five `SPINE LAW` rows in `tools/verify-connectedness.mjs` carry
  `xfail: 106`; `flower-sdf.js` and `flower.js` still say 'current' is the only law.
- **#108 (the centre attaches by accident).** The shoulder `yTop = yArrival + gH * vspan * 0.30` is
  still in `flower-sdf.js`; the comment in `tools/verify-connectedness.mjs` still says the centre
  attaches only through the lathe's top shoulder; no row tests the centre's attachment under the
  current law.

## 6. What would keep these from going stale

- Run `node tools/bloom-written-figures.mjs --quick` before merging a bloom PR, and the full run when
  a constant such as `EXPORT_TRI_CAP` moves. It exits 1 on a stale figure. It is not in CI; adding it
  to the export preflight is a workflow edit and Eva's call.
- When a figure is written into `CLAUDE.md`, add a row for it to the tool's `FIGURES` list in the
  same commit.
- Write a share of the budget with its count beside it ("1,080,714 tris, 54.0% of the 2.0 M cap"), so
  a change of budget shows as a mismatch.
- Do not put a measured share in a row label; a label cannot be corrected later.
- Sizes of declared lists are better not written at all: the list is the record.
