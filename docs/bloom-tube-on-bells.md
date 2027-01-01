# The tube on bells

Eva's ruling, Jan 1: the tube (petals fused into one ring) works on a raceme, an umbel and a mophead. It replaces "a
floret does not inherit the tube". Pictures, before and after: `docs/img/bloom-tube-on-bells.png`
(`node tools/shot-bloom-tube-on-bells.mjs <png>`).

## What changed

- **The Tube controls show on an inflorescence**, and the head flower and every floret each draw their own ring. Nothing
  in the ring's construction moved; the rule that pinned every floret FREE is gone (`floretState`, `subUmbelState`), and
  so is the inflorescence term in both statements of `tubeEligible`. Every other refusal still holds, on the florets too.
- **Each flower snaps the slider to its own petal count.** Asked 3, an 8-petal head builds 2 panels and a 6-petal floret
  3. The read-out says the two apart when they differ, and Fusion height shows when either is fused.
- **A headless umbel has no flower of its own to fuse**, so it draws no ring of its own (`plan.headless`).
- **The builder's two reading passes skip the florets.** A tube is built in three passes, and each was building every
  floret again. A fused raceme takes half the time it did, and no coordinate moved (six builds compared).

## Lily of the valley

The starter design now has Tube at one closed ring, Fusion height 0.55, Spread 1.00 and Head rise 0.60.

| | before | now |
|---|---|---|
| bells | 5 | 7 |
| triangles, live = export | 126,878 | 179,466 |
| STL | 6.1 MB | 8.6 MB |
| open edges / self-crossings / pieces | 0 / 0 / 1 | 0 / 0 / 1 |

At the old Spread of 2.00 a fused bell is wider and one fewer fits. The smaller hub is what makes room. The bells still
asked for are 8; the stem holds 6 and the tip's own.

## What to know

- **A hairline shows round each bell at the fusion height**, where the free lobes leave the ring. It is the tube's own, as
  on any fused flower: two surfaces meeting, not a gap.
- **A saved design with Tube set and an inflorescence** opened with separate petals before, and opens fused now. None of
  the starter designs was one.
- **The rim turns a little sharply where a cupped lobe leaves its ring**: 0.4 to 1.9 degrees over the 45 the edge check
  allows, on five of the twelve rows (cup 0.5), against none on the same plants with separate petals. It is a bend in the
  rim, not a fold. The row the check reads in CI is declared with its number; the lily is inside the allowance.
- **On a mophead the fused florets are mostly blend.** The blend between ring and petal is 8 mm long and the florets there
  are about 13 mm.

## Checks

- `node tools/verify-bloom-tube.mjs`: TU7 is new (every floret's ring against the controls), the florets run through TU1
  to TU6 as flowers of their own, and two planted faults join the must-fails (`--control`, `--only=<id>`).
- Matrix block 89, 12 rows named `BELLS:`; the row `TUBE: GATED — an inflorescence` builds a ring now and is renamed.
  Its bytes move in every frozen phase that holds it (from phase50 on); that is the one frozen row that moves.
- Two checks learned something the new rows showed: ID9 had no case for an umbel that is arched with its head on
  (a gap left by the nodding stem), and UM6 counted a mophead petal's columns in a flat plane, which a fused petal's rows
  do not lie in.
