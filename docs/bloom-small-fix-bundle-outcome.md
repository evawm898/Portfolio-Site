# Bloom: the small-fix bundle (Dec 14)

Seven items, one commit each, in the order the brief set: the two gate items first, because the later
items are judged by those gates. Base: `ab657c3` (#620, the frozen byte gate). Every byte move in
this PR is declared in `FROZEN_BYTE_MOVERS`, keyed by phase and held exactly in both directions.
Only item 6 moves bytes.

| # | Item | Commit | Byte movers (phase96) |
|---|---|---|---|
| 1 | Byte-gate report truncation | `5838321` | 0 (tool only) |
| 2 | `ALL MAX` census in CI | `ad8286e` | 0 (tool + a new workflow) |
| 3 | #499, a loaded width is built | `cdad6ed` | 0 (`bloom.js` only) |
| 4 | #231, refuse before the export build | `b33992a` | 0 (`bloom.js` only) |
| 5 | Comment drift | `6c5a12a` | 0 (comments) |
| 6 | The lobed second neck + S5c cleanups | `207cc55` | **45, declared (`second-neck`)** |
| 7 | Layer ring extremes sheet | `51b279a` | 0 (render only) |

## 1. Byte-gate report truncation

**Cause.** `tools/verify-bloom-frozen-bytes.mjs --merge` ended with a bare `process.exit()`. Node
does not drain a piped stdout before exiting, so the CI log (a pipe) lost its tail. On #620's
verdict job the log stopped mid-line at row 772 of 1,685. That run lost the summary and the PASS
line; a FAIL run would have lost its findings the same way.

**Fix.**
- `flushAndExit(code)` (the #220 pattern) waits for a zero-length write on both streams to finish,
  then exits. Every exit in the tool goes through it: merge, shard and control.
- The merge now prints the summary, the verdict and up to 60 findings BEFORE the per-row timing
  table, and repeats the verdict as its last line.

**Must-fail on a real pipe.** Control leg L7 builds eight synthetic complete shard censuses. It
merges them through `node … --merge | (sleep 2; cat)`, a pipe and not a TTY, once with a row moved
(FAIL) and once clean (PASS). It requires the exit code, the finding and the last-line verdict.

| Tree | Lines through the slow pipe | Verdict printed? |
|---|---|---|
| Old tool, PASS and FAIL alike | 731 | no |
| New tool, PASS | 1,710 | yes, twice |
| New tool, FAIL | 1,711 | yes, twice, with the finding |

A mutant of the new tool with a bare exit in the merge fails L7 (735 lines).

**Other bloom tools that still exit bare after a large output** (listed, not fixed, as the brief
asked). These are the CI tools that call `process.exit()` with no drain:

- **Large outputs, worth fixing next:** `verify-bloom-apex-mutants`, `verify-bloom-panel`,
  `bloom-smoke`, `verify-bloom-edge-profile`, `verify-bloom-census-adjacency`, `diff-bloom-bytes`,
  `verify-bloom-design-file`, `bloom-wall-thickness`.
- **The rest:**
  - the shard tools: `bloom-connectedness-shards`, `bloom-export-shards`;
  - the instruments: `bloom-crowding`, `bloom-photo-census`, `bloom-plan-coverage`,
    `bloom-sagitta`, `bloom-self-intersection`, `bloom-solid-angle-coverage`;
  - the `verify-bloom-*` gates: `arc-stability`, `defaults-bar`, `drag-preview`, `grid`,
    `hole-rim`, `infill-budget`, `infill-margin`, `leaf-decoupled`, `photo-subset`, `rim-arc`,
    `rim-owner`, `sepal-decoupled`, `stem-channel`, `stem-cut`, `stem-nodes`,
    `surface-offstation`, `tube`.
- **Partly fixed already:** `verify-bloom-export` and `verify-bloom-connectedness` have
  `flushAndExit` but keep two bare exits each.

## 2. `ALL MAX`'s census in CI

**What was missing.** `ALL MAX` is export-refused, so no STL exists for X1 to read, and no CI clause
read its census. #472 let its declared figure go stale for exactly that reason.

**What runs now.** A new workflow, **`bloom-allmax-census.yml`**, runs:

```
node tools/bloom-xfail-magnitudes.mjs --include-refused --only '^ALL MAX$' --plant
```

- It runs on Node 20 and holds the census against its declared entry, **77,816 · 34.0787**, through
  the harness's own X1 clause: pairs exact, span within ±5e-5 mm, both directions.
- `--plant` hands the clause two records, one pair either side of the READING, and each must fire.
  So a clause that has stopped being able to fail is itself a finding.
- It is a new file, so no existing workflow was edited and no frozen tag is put at risk.
- It runs on PRs touching the geometry, registry, curve or file modules, the harness, the census or
  this tool, and on every push to `main`.

**Timing (local, Node 22).** The row takes 190 s and the whole step 3 min 11 s. Read the CI figure
off the PR's own run.

**Must-fail.** With the declared figure changed to 77,817 in a scratch copy, the step prints
`X1: declared at 77817 … reads 77816 (-1)` and exits 1.

## 3. #499: a loaded width is built

**Fix.** `onWidthEdit` refused any width change that would put a scaled curve point under the floor.
It had no `e.isTrusted` gate, so a load-as-new onto a narrow outline curve kept the page's old width
and printed no note. It now answers only a hand edit, as the cup and seed handlers do.

**Proof.**
- `verify-bloom-photo-subset`'s `WIDTH_REFUSED_ON_LOAD` fixture now fires no clause (it fired V2
  before).
- New page mutant `the-width-refusal-answers-a-load` puts the old line back and moves exactly
  `WIDTH_REFUSED_ON_LOAD:V2`.
- Two older mutants also move `WIDTH_REFUSED_ON_LOAD:V2` now, because the fixture no longer fires on
  the clean tree: `the-new-design-keeps-the-page-value` and `the-subset-is-composed-over-the-page`.
  Their lists were widened; no clause was loosened.
- `--self` passes. The negative control passes 12 of 12 (9 page mutants, 3 validator mutants). It
  was run in chunks of one to three mutants, on a base saved from the final tree.
- `verify-bloom-outline-width` gains WD3: a LOAD of 10 over a curve builds 10, scale 0.625, with no
  status. The hand-edit clauses now step with the real keyboard. Its negative control catches all
  3 mutants.

0 byte movers. Closes #499.

## 4. #231: refuse before the export build

**Finding: an exact count needs no bound.** With print preview on, which is how the page ships, the
build on screen IS an export-mode build of the same inputs. Its triangle count is the handler's
count, exactly. Neither the handler nor the shown build reads `record` or `captureNormals` into the
count.

**Fix.**
- `regenerate()` records the count with its inputs: the controls, the scopes and the capability
  hook (`exportKey`).
- The handler refuses from that record when the inputs still match and the count is over
  `EXPORT_TRI_BUDGET`.
- Every other case builds exactly as before: preview off, a drag-light build (it drops the infill),
  a control changed since the build, a count under the cap. So no design that would fit is ever
  refused.
- Under BONE the shown build is COARSE and the export FULL. The full build only adds detail, so the
  coarse count is a lower bound: over the cap still means over the cap, and the read-out says it was
  the coarse count.

**Gate: `tools/verify-bloom-export-refusal.mjs`** (Chromium, page as shipped, not in CI):

| Clause | Row | Result |
|---|---|---|
| R1 | `TEXTURE CAP: past 0.50 mm …` | refused in about **1 ms** where the old path took **7.7 s**. Quotes 2,224,952 tris, the row's `EXPORT_REFUSED_XFAIL` figure (a different owner from the page). No download. |
| R2 | `TEXTURE CAP: PEBBLE x 40 petals x 3 whorls on a 50 mm petal` | 1,970,596 of 2,000,000: **still exports**, early counter unmoved |
| R3 | a control changed in the same task as the click | not answered from the stale record; the handler builds and refuses from its own count |

`--negative-control`: three mutants (the early path removed, the input check dropped, the cap test
replaced by `> 0`), each reddening exactly its clause. The refusal line's text is character for
character the old one; XR1 reads it.

0 byte movers. Closes #231.

## 5. Comment drift (no code)

- `LAYER_PETAL_COUNT_RANGE` (geometry and registry): 3–40 is RULED (Nov 8).
- The lobed mum defaults (geometry and registry): S4b's four (Oct 9) and S4c's roundness and teeth
  (Oct 10) are RULED.
- The compound rose defaults, the petiole and the rachis taper (registry): RULED (Oct 8, Oct 7,
  S3c).

The layer ring's PROPOSED marker is untouched (item 7).

## 6. The lobed second neck, and S5c's cleanups

### The second neck (Eva's ruling of Oct 12)

**APPROVED AS BUILT (Eva, Dec 14).**

The tip-neck walk (LF35) stopped at the first pair under its bar. On the mum the shallower 0.779
notch (43.3 %) therefore shielded the deeper 0.702 notch below it (67.1 %), and the terminal head
still sat on a waist. The walk now continues: every pair past the widest point that cuts past the
bar is given up, told on the teeth line (asked vs drawn), and the slider keeps its value.

A pair given up between two kept teeth JOINS them into one tooth on each margin (`joins`,
`joinedCrestU`). The drawn count and the teeth-per-lobe split read the joins.

**The mum (and the shipped lobed defaults):**

| | Teeth drawn | Pairs given | Joins | Split | Tris a leaf |
|---|---|---|---|---|---|
| Before | 26 | 1 | 0 | 3/4/4/4 | 6,916 |
| After | **24** | 2 | 2 | **3/4/4/2** | 6,916 |

The tested pairs read (* = given): 0.902 80.9 % *, 0.779 43.3 %, 0.702 67.1 % *, 0.618 41.3 %,
0.541 26.1 %, 0.485 36.8 %, 0.412 46.0 %, 0.359 26.1 %. LF31 is re-pinned to 24 and 3/4/4/2.

**A notch's fraction is now the law's refined maximum**: a golden-section search around the
512-sample peak, so it only ever rises. `lobedAngle` 0 gives up four pairs and draws 22. Its kept
0.822 notch reads **49.98 %** against the 50 % bar: a knife edge, recorded, not tuned.

**LF35** now holds the given set to equal EXACTLY the tested pairs past the bar, with the drawn count
restated including the joins, and LF35(a) checks every cut period past the widest point. New apex
mutant: `the-walk-stops-at-the-shallower-notch`.

**Byte partition.** `FROZEN_BYTE_MOVERS.phase96` declares `second-neck`:
- The predicate fires where the BASE walk stopped and some untested pair below the stop, past the
  widest point, cuts past the bar.
- Those pairs' fractions are restated from the base record: the period's relief times the law's cut
  profile over the drawn tooth base, phase linear in planform arc length (a chevron row is tilted).
- Measured against a real comparison of all **251 phase96 rows that build a leaf**: exactly the
  **45 movers**, none held. The frozen gate over those rows reads 45 moved, all declared, PASS.
  CI's byte gate runs every row.

### S5c cleanups (still live, folded in)

**The broad fillet may not close a drawn opening under 1 mm.**
- `filletAt` refuses a radius whose drawn opening would fall under `MIN_FEATURE_MM`. The radius
  gives (`filletOpeningLimited`), told on the roundness read-out.
- On the 500-leaf sampler at roundness 0.12, the base had 10 states under 1 mm, 3 of them untold
  (k304 0.981, k378 0.955, k379 0.975 mm). This tree has 7, all told.
- LF25(c) now holds a fillet's drawn opening at or over 1 mm. **Gap:** that half has no committed
  apex mutant; its must-fail is `tools/verify-bloom-lobed-fillet.mjs` leg B.

**Sub-print-visible travel is dead travel.**
- A fillet that would move the leaf by no more than `MIN_FEATURE_MM / 100`
  (`LOBED_FILLET_VISIBLE_MM`, LF36's own measure) is sub-visible: no fillet is built, the travel is
  hatched and told.
- LF36 now holds the converse too: a sinus told LIVE enters by more than that, unless it has no
  room.
- On the sampler, ENTIRELY DEAD goes 109 → 113 and fillets built go 220 → 216.
- **Knife edge:** k113 enters 9.79e-3 mm against the 0.01 bar.

**The `lobedAngle`-min knife edge**: made robust by the refined fraction (above).

**`tools/verify-bloom-lobed-fillet.mjs`** (Node, not in CI) is the must-fail for both rules:
- Leg A: 14 sub-visible sinuses; LF36 fires 13 times on the mutant.
- Leg B: 3 untold sub-1 mm openings on the mutant, worst 0.955 mm.

**The S5c changes move 0 of the 251 phase96 leaf rows.**

### Checks run on item 6

- Apex mutants on the 8 LOBED leaf rows: the clean tree is silent. All eight mutants naming
  LF25 / LF30 / LF35 / LF36 fire their family, including `a-v-is-told-already-round`, re-anchored
  because its line moved. All 274 anchors match exactly once.
- Edge profile on the 67 smoke leaf rows: E0–E7 **PASS**, every declaration held.
  - Over every matrix leaf row (`--only`), this tree and `main` both report the same 40 E2 findings,
    on rows outside the gate's smoke set (pre-existing, not asserted in CI). Two moved, both lower:
    `lobedEase min` 80.21° → 71.75°, `leafletToothDepth max` 69.21° → 68.87°.
- Combination gate, the 10 leaf/lobed pairs: clean. The defaults bar: PASS.
- Census of all **253 live leaf rows** in Node: **no undeclared within-shell fold**. The one
  declared row (`TEXTURE: CELLULAR x a COMPOUND leaf`) reads its record exactly, 43 · 0.2730.

**Sheet:** `docs/img/leaf-second-neck.png` (`node tools/shot-bloom-leaf-second-neck.mjs <png> --base
<worktree of main>`). The mum's terminal lobe flat, before and after, on one camera; a whole leaf;
and the `lobedAngle` 0 row.

## 7. Layer ring extremes sheet (render only, for Eva's ruling)

`docs/img/layer-ring-extremes.png` (`node tools/shot-bloom-layer-ring-extremes.mjs <png>`). One layer
at 0.10, 0.25, its derived ring, 1.50 and 2.00; top and side views; one camera per row. No range was
changed. Every figure below is read off the builder's records.

| Default bloom, layer 1 (hub ring 8.84 mm) | 0.10 | 0.25 | derived 1.000 | 1.50 | 2.00 |
|---|---|---|---|---|---|
| Ring (mm) | 0.88 | 2.21 | 8.84 | 13.27 | 17.69 |
| Hub growth | — | — | — | +4.42 | +8.84 |
| Flags | **feet cross the axis; ring under a foot** | — | — | — | — |

| Lotus v12, layer 2 (hub ring 16.12 mm) | 0.10 | 0.25 | derived 0.929 | 1.50 | 2.00 |
|---|---|---|---|---|---|
| Ring (mm) | 1.61 | 4.03 | 14.97 | 24.17 | 32.23 |
| Hub growth | — | — | — | +8.06 | +16.12 |
| Flags | — | — | — | **layer 1 (outer) left inside the grown hub** | the same |

Two things for the ruling, both visible on the sheet:
- **At 0.10 on the default bloom, the feet cross the axis.** On the lotus, 0.10 builds a 1.61 mm ring
  with no flag.
- **Past 1, the hub grows to the moved ring while the other layers keep their area-rule places.** On
  the lotus, layer 1's 16.12 mm ring then sits inside a 24–32 mm hub, and its petals stand on the
  disc's top. This is the "(other layers shift outward)" divergence §16 flagged, at its extreme.

Triangle counts do not move with the ring (24,688 / 52,246).

## CI and merge

**First push, head `490d53f`, PR #621:**

- **`bloom-allmax-census`: PASS.** The step took 112 s on the runner (the row 110.8 s, the job
  2 min 7 s), reading 77,816 · 34.0787 against the declared 77,816 · 34.0787, with both plants
  firing.
- **`bloom-frozen-bytes` verdict: PASS, and the log is whole.** That is item 1's proof in
  production.
  - The verdict job's log is 2,031 lines long. It prints
    `partition: 45 moved (45 declared), 1640 held` and the PASS line at line 319, before the
    timing table. It repeats the verdict as its last line, at line 2,012.
  - #620's log had stopped mid-line at row 772.
- **`bloom-frozen-bytes` control: FAILED, on item 1's own new leg L7a.**
  - L7's synthetic PASSING merge carried no declared mover. So the `second-neck` entry that item 6
    added under phase96 read as VACUOUS, a finding with nothing to do with the pipe.
  - L7 was written, and passed locally, while phase96 had no entries; a later item in the same
    bundle broke it.
  - Fixed in a follow-up commit: each change declared under the phase now gets one synthetic row
    that moved under its declaration. Local `--control` passes every leg.
- The long gates (export, connectedness, apex mutants, panel) re-run on the fixed head.

**Second push, head `4877165`:**

- **Green:** `bloom-frozen-bytes` (control and verdict: `45 moved (45 declared), 1640 held`, the
  PASS line at log line 282 before the timing table and repeated as the last line), the
  `ALL MAX` census, panel, frozen matrices, grid and site palette.
- **Red, both in item 6's own clauses; the geometry was right:**
  - **Export and connectedness each dropped the same 3 of 1,708 rows on LF35**:
    `LEAVES: serration at MAXIMUM`, `BROAD SINUS: roundness 0.49` and `0.50`. None is a smoke row.
    - The strengthened clause read EVERY cut notch past the widest point on the rows, against the
      body's deepest tooth on the rows, with a 1e-5 slack.
    - The rows sample the cut. A kept notch just past the widest point read 90.4 % against the
      body's 89.1 % (90.0 against 89.5 % on the two BROAD SINUS rows), where the law's own fractions
      keep it, and the record's give-up clause passed on all three.
    - **Fixed:** the TIP-MOST cut period keeps S5b's row clause unchanged. Every cut period past the
      widest point must be one the walk TESTED (the record's sinus, the same double); the give-up
      clause then judges each tested pair against the bar. A walk that stops at the first shallower
      notch never tests the one below it, so `the-walk-stops-at-the-shallower-notch` still fires LF35.
  - **Apex mutants: one of twelve shards crashed and wrote no census** (23 mutants unrun).
    - LF36's LIVE arm guarded on the Node rebuild's fillet radius and printed the PAGE's, which is
      null under a page mutant: a TypeError took the shard down.
    - **Fixed:** both LF36 arms read the Node rebuild's radius.
- **Local checks of the fix:** the export gate over 86 leaf rows (every `LOBED:` row, roundness,
  yield, teeth, `BROAD SINUS`, simple-leaf serration and tip shape, compound retune) PASSes with no
  LF35 line.

