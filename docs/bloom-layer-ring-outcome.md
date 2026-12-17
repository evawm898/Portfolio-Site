# Bloom: the layer ring's derived floor and the push with the rim (Dec 14–15)

Eva's rulings of Dec 14, from `docs/img/layer-ring-extremes.png`. Base: `d2038e3`.
**Dec 16: §9–§13 below supersede the hold of owned rings (§1 row c, §3 "Not pushed") and the two-whorls-on-one-ring
consequence (§3); the sheet now shows the Dec 16 build.** **Dec 16, second round: §14 supersedes §10's gap of one ring
floor — the grower keeps the layers' own spacing (Eva's ruling on question 5).**
The as-built sheet is `docs/img/layer-ring-extremes-built.png`
(`node tools/shot-bloom-layer-ring-extremes.mjs <png>`), laid out as the Dec 14 sheet.

## 1. What was ruled, and what is built

| Ruling | Built |
|---|---|
| a. The minimum is derived, not typed | Yes: `LAYER_RING_FLOOR_MM`, §2 |
| b. The maximum stays 2.00 | Yes, unchanged |
| c. An owned ring that grows the hub pushes the other layers out with the rim | Yes for layers that own no ring; a layer that owns its ring is NOT moved (question 1) |
| d. Remove the PROPOSED marker | Yes, in the geometry, the registry and the harness |

## 2. The floor

**The law.** A ring a layer OWNS may not be smaller than the smallest ring on which that layer's
feet do not cross the axis and the ring is not narrower than a foot. Those are the two conditions
`footRing()` has reported since Sep 3:

- `underFootFloor`: the ring's radius is under `FOOT_MIN_WIDTH_MM` (1.6 mm);
- `crossesAxis`: the ring is inside its own inward overhang, whose floor is 1.5 mm (now named
  `FOOT_OVERHANG_MIN_MM`).

So the floor is `max(1.6, 1.5)` = **1.60 mm**, a length. On a dome the foot's inward run is
measured along the arc, which is never shorter than the plan radius, so the same floor holds.

**As a fraction** it depends on the bloom, because the slider is a fraction of the hub ring R0:

| Bloom | Hub ring R0 | Floor |
|---|---|---|
| The default bloom | 8.84 mm | **0.181** |
| Lotus v12 | 16.12 mm | **0.099** |
| Three default layers (block 85's rows) | 13.23 mm | 0.121 |

That matches the Dec 14 sheet: 0.10 on the default bloom crosses, 0.25 does not, and 0.10 on the
lotus (1.61 mm) carries no flag.

**Asking under it** builds at the floor and says so: the record keeps `asked` beside `built`
with `floored: true`, the control's read-out and the `LAYER RINGS` line print both, and the
slider keeps the asked value. The file keeps what was asked.

**One fraction in both modes.** R0 goes as the square root of the sheet, and the export floors a
thin sheet up to 1.0 mm, so the live R0 is the smaller. The floor fraction is taken on the live
sheet's R0 in both modes, so neither mode builds a ring under the floor and both floor the same
rings. On a printable sheet the two are one double.

**Not floored:** a DERIVED ring (the Shrink ramp's, or an owned width's). The Sep 3 depth ruling
stands: those are reported (`RINGS NARROWER THAN A FOOT`), never clamped.

**The slider's 0.10 minimum is kept** (question 2).

## 3. The push

Where an owned RING grows the hub (a ring past 1), every other layer that owns no ring of its own
moves out by the growth, keeping its own spacing from the rim. In factors of R0: `f + (g − 1)`.
A layer that stood on the old rim stands on the new one; a deeper layer stays the same distance
inside.

| State | Before (mm) | Built (mm) |
|---|---|---|
| 3 default layers, layer 3 owns 1.30 | 13.23 / 9.53 / **17.20**, hub 17.20 | **17.20** / **13.50** / 17.20 |
| 3 default layers, layer 2 owns 2.00 | 13.23 / **26.47** / 6.86, hub 26.47 | **26.47** / 26.47 / **20.09** |
| 3 default layers, layer 1 owns 1.25 | **16.54** / 9.53 / 6.86 | 16.54 / **12.84** / **10.17** |
| Lotus v12, layer 2 asks 1.50 | 16.12 / **24.17** / 10.64 / 8.86 | **24.17** / 24.17 / 10.64 (held) / 8.86 (held) |

**How the ruling was read.** "That layer moves out to the new rim, keeping its own spacing from
the rim" is applied to every other layer, not only the one that stood on the old rim. So a
deeper layer also moves out by the growth. This is the reading that the Nov 5 brief's "(other
layers shift outward)" asked for. Question 3 shows it for confirmation.

**Not pushed:**
- A layer that owns its own ring (`pushHeld`, told on the `HUB GROWN` line). On the lotus, layers
  3 and 4 own rings 0.66 / 0.55 and stay at 10.64 / 8.86 mm inside a 24–32 mm hub. Question 1.
- Anything, when the hub grew for an owned WIDTH (the Oct 16 ruling, unchanged).

**A consequence worth seeing on the sheet:** a pushed layer 1 lands on the same ring as the layer
that grew the hub (lotus: both at 24.17 mm). Two whorls share one ring.

## 4. Byte moves

Declared in `FROZEN_BYTE_MOVERS.phase96` as `ring-floor-push`, predicted from the BASE tree's own
`footRing()` record (an owned ring whose built fraction × the live R0 is under 1.6 mm, or a hub
grown by a ring with another layer that owns none).

Only 14 phase96 rows name `layerRing` at all. Built on both trees, 6 move and 8 hold:

| Row | Why |
|---|---|
| `LAYER RING: the range's minimum — layer 3 owns 0.10` | floored: 1.32 → 1.60 mm |
| `… the range's maximum — layer 2 owns 2.00 …` | layers 1 and 3 pushed |
| `… hub growth — layer 3 owns 1.30 …` | layers 1 and 2 pushed |
| `… hub growth on a dome — rise 0.25 x layer 3 owns 1.30 …` | layers 1 and 2 pushed |
| `… layer 1 owns 1.25 …` | layers 2 and 3 pushed |
| `… asked PAST the range — layer 3 asks 2.60 …` | layers 1 and 2 pushed |

Triangle counts are unchanged on all six. The shipping default and every design with no owned
ring are identical by branch.

**A stale label, kept on purpose.** The live row `LAYER RING: hub growth — layer 3 owns 1.30 (the
HUB GROWS to it; layers 1 and 2 keep their places, told)` now describes the superseded ruling.
No matrix row was added or renamed in this PR, so no frozen phase is owed. The smoke subset's
path for that row says so. Rename it when the next phase is registered.

## 5. Gates

- **LR0–LR4** (`layerRingClauses` in the harness) ride in both STL gates through Z3. They restate
  the whole ring plan from the controls, the row's `@scopes` and the area rule's radius: the
  record, the floor, the push both ways, every ring's radius and the hub's growth. J2 learned
  that a pushed layer 1 rides the rim.
- **`tools/verify-bloom-layer-ring.mjs`** (Node, both modes, spawned by the defaults bar so it is
  in CI with no workflow edit): 13 states clean, and with `--control` 7 mutants, each witnessed
  on its mutated module and firing exactly the clauses it names:

  | Mutant | Fires |
  |---|---|
  | `the-floor-is-removed` | LR1 |
  | `the-floor-is-never-told` | LR1 |
  | `the-floor-reads-the-modes-own-ring` | LR1, LR5 |
  | `the-push-is-skipped` (lotus 1.50, outer layer inside the hub) | LR2, LR3 |
  | `a-layer-that-owns-its-ring-is-pushed` | LR2, LR3 |
  | `a-width-grown-hub-pushes` | LR2, LR3 |
  | `the-pushed-layer-lands-on-the-rim` | LR3 |

- The photo validator's V9 accepts a floored ring where the record says so, and pins the told
  line with a new fixture, `RING_FLOORED`.
- The smoke subset gains the range's-minimum row (the floor binds on it).

## 6. LF35 and a walk that skips a notch without recording it (from #621)

Since #621, LF35 trusts the record's list of tested notches below the tip-most one. The defect that
could hide there is a walk that stops testing after its first give-up and records nothing.

New apex mutant `the-walk-skips-a-deeper-notch-and-does-not-record-it`: after the first give-up the
walk neither tests nor records the pairs below. On the mum the mutant gives 1 pair up over 1 tested
pair (clean: 2 over 8), and the 0.702 notch is kept.

**LF35 fires on it** (run over the 8 LOBED rows, beside `the-walk-stops-at-the-shallower-notch`; both
fire LF35 and the LF31 pin, the clean tree is silent). The clause that sees it is "every cut period
past the widest point must be one the walk tested", which reads the cut periods off the drawn rows.
So no geometry-side check was restored. 0 byte movers.

## 7. Checks run locally (final tree)

| Check | Result |
|---|---|
| `node tools/verify-bloom-layer-ring.mjs --control` | PASS, 13 states in both modes, 7 of 7 mutants |
| `node tools/bloom-smoke.mjs --check` | coverage OK; 266 families both ways |
| `node tools/verify-bloom-scopes.mjs` | PASS, 13 clauses |
| `node tools/verify-bloom-photo-subset.mjs --self` | PASS (new fixture `RING_FLOORED`) |
| `node tools/verify-bloom-export.mjs --only '^LAYER RING'` | PASS, 14 of 14 watertight, Z3 / LR / J2 silent, no fold |
| `node tools/verify-bloom-connectedness.mjs --only '^LAYER RING'` | PASS, 14 of 14 one piece |
| `node tools/verify-bloom-edge-profile.mjs --only '^LAYER RING'` | PASS, E0–E7 |
| `node tools/verify-bloom-frozen-bytes.mjs --base <0458880> --only '^LAYER (RING\|PETALS)'` | 32 rows: 6 moved, all declared; PASS |
| apex mutants, the two walk mutants over the LOBED rows | both fire LF35 |
| `node tools/verify-bloom-panel.mjs`, `node tools/verify-bloom-design-file.mjs` | see the PR |

Not run locally: the full matrix on either STL gate, the full apex sweep, the full byte gate (CI).

## 8. Questions for Eva

1. **A pushed layer that owns its own ring.** Today it stays where it was asked, inside the
   grown hub (lotus cells 1.50 and 2.00 on the built sheet: layers 3 and 4). Options: (a) leave
   it, as built; (b) move it out by the growth like the others; (c) move it only if it would
   otherwise stand inside the old rim's place.
2. **The slider's minimum.** Kept at 0.10. Saved designs and six stored rows name values down to
   0.10, and the floor is under 0.10 on a large hub (0.099 on the lotus). A lower typed minimum
   buys nothing; a higher one would hide reachable rings on large hubs. Proposal: keep 0.10.
3. **The reading of "keeping its own spacing from the rim"**: every other layer moves out by the
   growth, deeper ones included. The alternative moves only a layer that stood on the old rim.
4. **Two whorls on one ring.** A pushed outer layer lands on the grower's ring (lotus 1.50).
   Accept, or keep the grower a set distance outside?

---

# Follow-up (Dec 16): owned rings pushed, the grower's gap

Eva's rulings of Dec 16, from `docs/img/layer-ring-extremes-built.png` (questions 1–4 above). Base: `67ad481`.
The sheet is re-rendered in the same layout (`node tools/shot-bloom-layer-ring-extremes.mjs <png>`); each cell now
labels the pushed layers (owned and not) and the gap.

## 9. What was ruled, and what is built

| Ruling | Built |
|---|---|
| a. A layer that OWNS its ring is pushed by the growth too, told asked vs built, the slider keeping the asked value | Yes: `f + (g − 1)` on its owned value; `ownRing.pushed { from, to }`; `ownRing.built` is the pushed value; the slider shows `asked` |
| b. Every pushed layer moves by the growth, deeper ones included | Unchanged (it was already built this way) |
| c. A pushed layer never lands on the grower's ring; the grower keeps a gap outside the nearest pushed layer, derived | Yes: one ring floor (§10); `ownRing.gapped`, `hub.growth.gapped` |
| d. The slider minimum stays 0.10 | Unchanged |

`pushHeld` is gone from the record, the read-outs and the tools.

## 10. The gap (superseded by §14: the gap is the layers' own spacing now)

**Derived from:** `LAYER_RING_FLOOR_MM` (1.60 mm), taken as the floor's own fraction of the live sheet's R0
(`ringFloorFactor`, the same number the ring floor uses).

**Why that length:** it is the smallest footprint a foot has along the radius. A foot is at least
`FOOT_MIN_WIDTH_MM` (1.6 mm) across and runs inward at least `FOOT_OVERHANG_MIN_MM` (1.5 mm). The same length
already bounds an owned ring from the axis. Two rings closer than one smallest foot cannot be read as two whorls.
It is the smallest gap the existing geometry names, so it moves the grower as little as the ruling allows.
Taking it as a fraction of the live R0 makes it one number in both modes, like the floor.

**The alternative it was weighed against:** the layers' own spacing (the grower one more whorl-step outside the
outermost pushed layer). On the lotus at 1.50 that is 0.34 of R0 (5.5 mm), against the floor's 0.099 (1.6 mm).
It moves the hub much further, which is a look decision, so it was not taken (question 5).

**How it is placed:** after the push, if the grower stands less than one floor outside the outermost pushed
layer, the grower moves out to exactly that, and the hub with it. Otherwise nothing moves, by branch.
A layer that stood on the old rim always lands on the asked grower ring (`1 + (g − 1) = g`), so the gap binds
whenever an owned ring grows the hub and layer 1 is not the grower.

| State | Dec 15 (mm) | Built (mm) |
|---|---|---|
| 3 default layers, layer 3 owns 1.30 | 17.20 / 13.50 / **17.20** | 17.20 / 13.50 / **18.80**, hub 18.80 |
| 3 default layers, layer 2 owns 2.00 | 26.47 / **26.47** / 20.09 | 26.47 / **28.07** / 20.09, hub 28.07 |
| 3 default layers, layer 1 owns 1.25 | 16.54 / 12.84 / 10.17 | unchanged (layer 2 is 3.7 mm inside, more than one floor) |
| Lotus v12, layer 2 asks 1.50 | 24.17 / **24.17** / 10.64 (held) / 8.86 (held) | 24.17 / **25.77** / **18.70** / **16.92** (pushed), hub 25.77 |
| Lotus v12, layer 2 asks 2.00 | 32.23 / 32.23 / 10.64 / 8.86 | 32.23 / **33.83** / **26.75** / **24.98** |

**A consequence, flagged:** the grower can be built past the slider's 2.00 maximum (2.12 on three default
layers, 2.10 on the lotus) because the gap is added to an asked 2.00. The read-out says asked vs built.
Question 6.

## 11. Byte moves

Measured before the change on `main` (`67ad481`), over every phase96 row that names `layerRing`: five rows have a
ring-grown hub, and in all five the other layers own no ring. So ruling (a) moves no phase96 row. Ruling (c)
moves four of them (layer 1 lands on the grower in each); `layer 1 owns 1.25` holds.

| Row | Dec 15 | Built |
|---|---|---|
| `… the range's maximum — layer 2 owns 2.00 …` | hub 26.47 | hub 28.07 (grower +1.60 mm) |
| `… hub growth — layer 3 owns 1.30 …` | hub 17.20 | hub 18.80 |
| `… hub growth on a dome — rise 0.25 x layer 3 owns 1.30 …` | hub 17.20 | hub 18.80 |
| `… asked PAST the range — layer 3 asks 2.60 …` | hub 26.47 | hub 28.07 |

All four already moved under #633 (`ring-floor-push`), so against the phase96 base (`0458880`) the moved set is
the same six rows as before. The new entry `ring-push-owned-gap` in `FROZEN_BYTE_MOVERS.phase96` names why the
four move again; its predicate reads the BASE tree's records (a ring-grown hub with another owned ring, or a layer
that the push would put within one floor of the grower). Triangle counts are unchanged.

## 12. Gates

- **LR clauses** (harness): the plan pushes every non-grower layer and applies the gap. LR0 checks a pushed or
  gapped owned ring's built value; LR2 checks `ownRing.pushed` both ways; **LR6** (new) reads the ring RADII: under
  a ring-grown hub the grower stands at least one floor outside every other ring, and `ownRing.gapped` is told iff
  the restated plan moved the grower. J2 now wants a pushed layer 1 strictly inside the grown rim.
- **`tools/verify-bloom-layer-ring.mjs --control`**: 13 states clean in both modes; 10 mutants, each witnessed on
  its mutated module and firing exactly the clauses it names. New: `an-owned-layer-is-held-inside-the-hub`
  (LR0, LR2, LR3), `two-whorls-on-one-ring` (LR0, LR3, LR4, LR6), `a-layer-is-pushed-with-no-hub-growth`
  (LR1, LR2, LR3), `the-gap-is-typed` (LR0, LR3, LR4, LR6). Retired: `a-layer-that-owns-its-ring-is-pushed`
  (it is now the law).
- **Panel route (as)**: at 1.30 the hub is R0 × 1.30 + 1.60 mm, told on both read-outs, the slider keeping 1.30;
  an owned 0.60 under it is pushed to 0.90, told, the slider keeping 0.60. Three new mutants (a pushed / gapped
  ring showing its built value, an owned push never told, the gap never told), each with a completeness flag.
  The two Dec 14 floor mutants had no flag; they have one now.

## 13. Questions for Eva

5. **The gap's size.** Built: one ring floor (1.60 mm on a printable sheet). Alternative: the layers' own spacing
   (5.5 mm on the lotus at 1.50). Look at the lotus cells on the sheet.
6. **A grower past 2.00.** An asked 2.00 builds 2.10–2.12 once the gap is added. Options: (a) accept, told;
   (b) hold the grower at 2.00 and stop the pushed layers short by the gap instead (breaks "every layer moves by
   the growth").
   **RULED Dec 17 (Eva): (a), accept past 2.00, told.** See §15.

## 14. The gap is the layers' own spacing (Eva's ruling of Dec 16, second round)

Eva answered question 5 with **"use layer spacing"**. §10's one ring floor is superseded. What was built:

**The law.** After the push, the grower stands outside the outermost pushed layer by the step that layer stands outside
the NEXT pushed layer in: the grower continues the whorls' own ladder by one step. Two cases have no plain step:

- **One other layer only** (a two-layer bloom). There is no next layer, so the step is the spacing the two whorls had by
  the area rule's ramp before either owned a ring: the difference of their derived factors (`derivedRingFactor`). This
  reading was made without a ruling.
- **A step under one ring floor** (tight layers, for example `layerSize` 0.90). The step is raised to one ring floor
  (1.60 mm), because two rings closer than the smallest footprint a foot has cannot be read as two whorls. The record
  says which one bound (`gapped.by`: `spacing` or `floor`).

Every term is a fraction of R0, so the gap is one number in both modes. Where the outermost pushed layer already stands
that far inside, nothing moves, by branch. The record adds `stepFromLayer` (the next layer, or −1) and `stepFactor`
(the step before the floor). `gapMm` is now R0 × the gap fraction rather than a constant.

| State | One ring floor (§10) | Built now |
|---|---|---|
| 3 default layers, layer 3 owns 1.30 | grower 18.80 mm | **20.91 mm** (3.70 mm outside layer 1, the step from layer 2) |
| 3 default layers, layer 2 owns 2.00 | 28.07 mm | **32.84 mm** (built 2.48; 6.37 mm, the step from layer 3) |
| 3 default layers, layer 1 owns 1.25 | unchanged | unchanged (layer 1 is the grower and keeps its own step) |
| Lotus v12, layer 2 asks 1.50 | 25.77 mm | **29.65 mm** (built 1.84; 5.48 mm, the step from layer 3) |
| Lotus v12, layer 2 asks 2.00 | 33.83 mm | **37.71 mm** (built 2.34) |
| 2 default layers, layer 2 owns 1.30 | — | 18.33 mm (the two whorls' derived spacing) |
| 3 layers at `layerSize` 0.90, layer 3 owns 1.30 | — | 20.53 mm (the step is 1.46 mm, so the floor binds) |

**A consequence (question 6, RULED Dec 17: accepted, §15):** the grower now goes further past the slider's 2.00: an asked 2.00 builds
2.48 on three default layers and 2.34 on the lotus. Both read-outs say asked vs built.

**Gates.** LR6 now reads the ladder step off the RING RADII (the two outermost other rings, or the restated derived
spacing with one), raises it to the floor, and checks the grower stands at least that far outside every other ring. It
also checks the record's gap (`by`, `nearestLayer`, the fraction) against the restated plan. The must-fail tool has 15
states (two new fixtures: two layers, and `layerSize` 0.90) and 13 mutants. Three are new: `the-gap-is-one-ring-floor`
(the first Dec 16 build), `the-gap-has-no-floor`, and `the-lone-layer-keeps-no-spacing`. `an-owned-layer-is-held-inside-
the-hub` now also names LR4 and LR6, because held layers set the ladder step. Panel route (as) restates the 1.30 hub from
the page's own derived factor for layer 2 (R0 × (1.30 + 1 − d₂)) and reads "the layers' own spacing … (the step from
layer 2) outside layer 1" on both read-outs.

**Bytes.** Against main the same four rows move as under §11, in both modes: `the range's maximum`, `hub growth`, `hub
growth on a dome`, and `asked PAST the range`. Measured by building every row that names `layerRing` or `scopeLayers`
(84) on both trees. `FROZEN_BYTE_MOVERS.phase96` gains `ring-gap-spacing`, predicted from the base tree's records (the
floor, the push and the gap restated on `ringFactor`, `derivedRingFactor` and `hub.growth`). It predicts those four rows,
which were already movers, so the phase96 moved set is unchanged (six rows). Triangle counts are unchanged.

**Sheet.** `docs/img/layer-ring-extremes-built.png` is re-rendered; each gap is labelled with its step
(`GAP L2-L1 5.48 MM = STEP L1-L3`).

## 15. A grower past the slider's 2.00 is accepted (Eva's ruling of Dec 17)

Question 6, ruled (a): a grower ring may be built past the slider's 2.00 maximum, and that is told, not held.
Nothing in the geometry changed: the tree already built it this way (#646, `507d397`). An asked 2.00 builds 2.48
on three default layers and 2.34 on the lotus. The slider and a saved file keep the asked value; the control and
the `LAYER RINGS` line say asked vs built and why (the layers' own spacing outside the outermost pushed layer).

Option (b), holding the grower at 2.00 and stopping the pushed layers short, is not built. It would break "every
layer moves by the growth".

No code, byte or frozen phase moved for this ruling.
