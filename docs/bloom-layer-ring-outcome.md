# Bloom: the layer ring's derived floor and the push with the rim (Dec 14–15)

Eva's rulings of Dec 14, from `docs/img/layer-ring-extremes.png`. Base: `d2038e3`.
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
| `node tools/bloom-smoke.mjs --check` | coverage OK, 384 smoke rows; 271 families both ways |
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
