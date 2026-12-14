# The frozen byte gate (#523) and the three unexplained moves — outcome

**Dec 14, on `main` at `7fc4797`.** The last bloom code commit is `26ea97e` (#547, Nov 10), and nothing
bloom has merged since: `git log 26ea97e..origin/main` over `bloom*`, `tools/*bloom*` and
`.github/workflows/bloom*` is empty. This session is instrument and docs only. It changed **no geometry, no
registry and no default**. `bloom-geometry.js`, `bloom-registry.js`, `bloom.js`, `bloom.html` and
`bloom-curve.js` are byte-identical to `main`.

The Dec 13 state of play (`docs/bloom-state-of-play-dec-2026.md` §2c, §3c, §6) found three figures that
had moved with no gate failing. Part 1 attributes them. Part 2 builds the gate whose absence let them
move unseen.

**Verdict words used below:**
- **STALE RECORD**: the PR that moved the figure declared the move (a byte partition, an outcome doc), and
  only the written figure was left behind.
- **SILENT MOVE**: nothing declared it.

---

## 1. Attribution

All three are **STALE RECORDS**. Every move sits inside the moving PR's own predeclared byte partition.
What was missing in each case was the WRITTEN figure, which no clause reads.

Method: first-parent bloom merges in the window, a worktree of each probe commit, `node_modules` linked in.
Probes are run in parallel, and the moving merge is named by the pair (parent reads old, merge reads new).

### 1a. `ALL MAX` self-intersection, 77,896 → 77,816 pairs — **#472 (`a77b362`), STALE RECORD**

**The probe:** `node tools/bloom-xfail-magnitudes.mjs --include-refused --only '^ALL MAX$' --root <worktree>`.
- It runs this tree's list and clause on the root's geometry. ALL MAX's set is this tree's.
- Node 22.23.5, about 270 s a probe.

| commit | PR | pairs · worst span |
|---|---|---|
| `d60e734` | #446 | 77,896 · 34.0787 |
| `56f91f4` | #447 foot clearance | 77,896 · 34.0787 |
| `8e00721` | #478 P1b | **77,896** · 34.0787 |
| `a77b362` | **#472 umbel hubs** | **77,816** · 34.0787 |
| `07c2997` | #483 BONE v2 | 77,816 · 34.0787 |
| `26ea97e` | #547 (today) | 77,816 · 34.0787 |

**Declared:** `docs/bloom-umbel-hubs-outcome.md` §2 lists `ALL MAX` ("a 120 mm stem on a domed head") among
the stem-top byte movers. §7's defaults partition names it too ("394 of 394 predeclared movers moved
(`ALL MAX` among them …)").

**Why the figure stayed behind:**
- The same doc's census paragraph ran `bloom-xfail-magnitudes.mjs` WITHOUT `--include-refused`. That
  invocation skips export-refused rows.
- So it reported "every other entry reproduces exactly" over a set that did not contain ALL MAX.
- X1 never reads an export-refused row in CI.

**Corrected:** the entry is re-recorded at 77,816 / 34.0787 (commit `7ccca76`), and the before figure and the
bisection are in its note. Re-measured on this tree: `ok 77816 pairs · 34.0787 mm, declared 77816 · 34.0787`.

### 1b. `INFILL: x 40 petals x 3 whorls`, 1,126,592 → 1,035,632 export triangles — **two moves, both STALE RECORDS**

**The probe:** an EXPORT build of the row on each commit's geometry.
- The row is taken from that commit's own `buildMatrix()` AND from today's. The two definitions agree at
  every probe: `petalInfill VORONOI, petalCount 40, layerCount 3`.
- About 15 s a build.

| commit | PR | export triangles |
|---|---|---|
| `c170500` | #300 roundness control (CLAUDE.md's figure) | **1,126,592** — true at its own row definition |
| `169fd5b` | #421 | 1,126,592 |
| `971155c` | **#422 infill seam** | **1,121,152** (−5,440) |
| `3dc8ee1` → `8403b47` | #423 … | 1,121,152 |
| `905c196` | **#435 root support** | **1,035,632** (−85,520) |
| `56f91f4` → `26ea97e` | #447 … #547 | 1,035,632 |

- **#422 declared it in words:** `docs/bloom-infill-whorls-outcome.md` §Triangles: "`INFILL: x 40 petals x 3
  whorls` **1,126,592 → 1,121,152 (74.7% of budget)**". CLAUDE.md's roundness block was not updated.
- **#435 declared it by partition, not by number:**
  - #435's partition was `verify-bloom-surface-bytes --movers-predicate root-support`, against `8403b47`.
    It read PASS, "0 floats moved on any holder", with 413 movers.
  - This row's triangle count moved by 85,520, so it could not have been a holder. It was therefore one of
    the 413 predeclared movers.
  - The mechanism is the foot cap: from ten petals up on the shipping width, the cap binds. That narrows
    every foot, and the infill is planned against the outline the feet set.
  - No doc names the new count.

**Corrected:** CLAUDE.md's roundness line is annotated in place (commit `6725702`).

### 1c. `UMBEL: SIZE CORNER`, "1,381,266" → 496,474 — **never true of the row; three declared moves after**

**The probe:** as 1b, about 7 s a build.

| commit | PR | export triangles |
|---|---|---|
| `1931ba4` | **#453 umbel ships** | **495,322** (own row definition, and today's: identical) |
| `b3163de` | #457 | 495,322 |
| `2621100` | **#455 the boss** | 493,402 (−1,920) |
| `f74ab35` | **#461 flat boss** | 493,306 (−96) |
| `c9bba47` → `8e00721` | … | 493,306 |
| `a77b362` | **#472 umbel hubs** | **496,474** (+3,168) |
| `07c2997` → `26ea97e` | … | 496,474 |

- **"1,381,266 (92.1 %)" was a pre-build costing.** `docs/bloom-umbel-outcome.md` §4 says "costed before
  the builder existed". The row it names never measured it: it read 495,322 at its own merge.
- **The three later moves are each inside a declared partition:**
  - #455 and #461: `--movers-predicate umbel-boss`, "a row moves iff the base tree's own record builds an
    umbel". PASS, 25 of 25 movers.
  - #472: "every `UMBEL:` / `MOPHEAD:` row that builds a flare".

**Corrected:** CLAUDE.md's umbel line is annotated in place (commit `2f29479`). The open question the
mismatch hid, the umbel's real budget corner, is §4's.

### 1d. What the three have in common

- **Each moving PR ran a byte partition, and each partition was right.** The rows moved where predicted and
  nowhere else.
- **What went stale was a number written outside the partition:** an xfail entry no CI clause reads, and two
  CLAUDE.md figures no clause reads at all.
- **So #523 as filed is narrower than these three.** A byte gate would not have caught any of them, because
  all three were declared moves. What a byte gate catches is an UNDECLARED move: a PR that runs no
  partition, or one whose predicate is wrong. That is still the failure #523 is about, and §2 closes it.
- **The written-number class is recorded, not closed.** §4 says what would close it.

---

## 2. The gate — `tools/verify-bloom-frozen-bytes.mjs`, `.github/workflows/bloom-frozen-bytes.yml`

### 2a. Design, and the choices against the alternatives

**What it compares:**
- Every row of the NEWEST registered frozen matrix: the highest phase in `FROZEN_BASE_COMMITS`, today
  **phase96**, 1,685 rows at `0458880`.
- Each row is built in **EXPORT** mode on two trees in **one Node process**: a `git worktree` of the phase's
  base commit, and this tree.
- Each tree uses its own registry `DEFAULTS`, its own control kinds and its own `rowScopesForBuild`. Both go
  through `buildBloomInto` with the gates' options.
- **The digest:** sha256 over the builder's `positions` as IEEE doubles, prefixed by their count. One ULP,
  or a `-0` that became `+0`, differs.
- The STL file is those doubles rounded to float32, so any change to the file is a change here.

**Why both trees are built, and no digest stored:**
- A stored per-row digest would halve the cost. But it would compare a measurement taken under one Node on
  one machine against another.
  - CI is Node 20; sessions are Node 22.
  - This project has measured two V8s disagreeing in the last bit (session 38 §B10.7).
- Side by side in one process, a difference can only be the trees'.
- And nothing has to be regenerated when a declared change moves bytes. #523 named that regeneration as the
  cost to weigh.

**Export-refused rows are built without the cap, by construction:**
- The refusal is the PAGE's: `bloom.js` checks `acc.triangleCount` against the cap after building.
  `buildBloomInto` in Node has no such check.
- So `ALL MAX` (3,334,106 triangles) and the texture-cap refusal (2,224,952) are built whole on both trees
  and compared like any other row.
- The census marks them `refused`, and the merge names them.
- The alternative, hashing the page's pre-refusal buffer, would need a browser and the page's build. That
  is the same doubles at ten times the cost.

**Declarations — the existing convention, not a new one:**
- `FROZEN_BYTE_MOVERS` is keyed by phase. Each entry is the shape `PREDICATE_MOVERS` has had since #299: a
  change's name, its reason, and a predicate on the row's state.
  - The predicate may also read the BASE tree's own builder record, so the prediction's owner is never the
    quantity under test.
- **Held exactly, both directions, over the union of the phase's entries:**
  - A row that moved with no entry predicting it is an **UNDECLARED MOVE**.
  - A predicted row that held is a **DECLARED MOVER THAT HELD**.
  - An entry under any other phase is **STALE**. A new phase is a new baseline, and its old declarations come
    out in the commit that registers it.
  - An entry that predicts no row is **VACUOUS**.
- **phase96's list is empty:**
  - RIBS's own partition (`--movers-predicate ribs`, `0458880` → `26ea97e`) moved only block 87's 20 rows,
    which were appended after the freeze.
  - §2c measures it: every one of the 1,685 rows holds.

**What it does not cover** (also in the tool's header):
- Live mode.
- The captured grid.
- The page's own STL writer.
- Rows added since the phase.
- A second move of a row an entry already declares: it is not seen until the next phase.

### 2b. CI structure and time budget

**Jobs:**
- **`shard`** ×8: `fail-fast: false`, timeout 60, `fetch-depth: 0` for the worktree. The base sha is read
  from the harness, never restated.
- **`control`**: `--control`, no worktree.
- **`verdict`**: needs `shard`, `if: always()`.

**Membership:** `shardOf(index, 8)`, imported from `bloom-export-shards.mjs`, the one owner.

**The verdict reuses, unchanged:**
- `reconcile`: every row by exactly one shard, against the verdict's own matrix.
- `jobClauses`: the run's own job list; a cancelled shard is not a green one.
- `headroomClauses`, `timingReport` and `readCensusDir` from the connectedness gate.

**A new workflow file, not a job in `bloom-export-watertight.yml`:**
- Adding a workflow costs no frozen tag. Editing an existing one does (CLAUDE.md, "when a frozen tag
  publishes").
- It runs beside the 3-hour gates, so it adds no wall-clock.

**Path filter:** the geometry's module graph (`bloom-geometry.js`, `bloom-registry.js`, `bloom-curve.js`,
`bloom-file.js`), the harness, the gate and its two shard modules, and the workflow itself.

**Timings:** §2c (local) and §2d (CI).

### 2c. The local run, phase96 against this tree

**Run:** `node tools/verify-bloom-frozen-bytes.mjs --base <worktree of 0458880> --shard k/8 --census …` for k = 0..7, then
`--merge <dir> --shards 8`.
- Node 22.23.5 on this container: 4 cores, 3 shards at a time.
- Head modules digest `3677b556d19e`. The run's head is this branch; no module file differs from `main`.

**Result: PASS.**
- **1,685 of 1,685 rows bit-identical**, both trees, EXPORT.
- 339,364,884 triangles built (base + head).
- Both export-refused rows held: `ALL MAX` (3,334,106 triangles, 78 s a row on one tree pair) and the texture-cap refusal.
- 0 moved, 0 declared.

| shard | rows | head triangles | wall-clock | peak RSS |
|---|---|---|---|---|
| 0 | 211 | 25,817,264 | 13.3 min | 4,604 MB |
| 1 | 211 | 24,282,444 | 16.4 min | 5,114 MB |
| 2 | 211 | 21,819,874 | 10.6 min | 4,137 MB |
| 3 | 211 | 19,027,336 | 9.2 min | 4,555 MB |
| 4 | 211 | 20,862,820 | 13.5 min | 4,833 MB |
| 5 | 210 | 17,975,564 | 11.0 min | 4,280 MB |
| 6 | 210 | 21,819,594 | 9.5 min | 4,120 MB |
| 7 | 210 | 18,077,546 | 12.3 min | 4,737 MB |

**Totals:**
- **95.7 min of Node** over both trees. The verdict's projection from the rows' own ms gives the worst shard as 19.4 / 16.4 / 13.4 min at 6 / 8 / 10 shards.
- The heaviest rows are BONE (full detail): up to 207 s for the pair.
- **Peak RSS 5.1 GB** fits a 16 GB `ubuntu-latest` runner with room.
- The first attempt at this run had a shard **OOM-killed (exit 137)**. That was because I ran the gate's mutants (two `ALL MAX` builds) beside three shards on a 15 GB box, not the gate's own footprint. CI runs one shard per runner.

**The merge's own failure paths,** each run on a copy of these eight censuses with one thing planted:
- One census deleted: `SHARD COVERAGE … NO CENSUS`, and 211 rows owed by no shard.
- One census's head digest changed: `HEAD: … 2 different head(s)`.
- One row's digest changed: `UNDECLARED MOVE: row 86 "sheetThickness max (2.4)"`.

### 2d. CI

The PR's own `bloom-frozen-bytes` run is the CI measurement. Its per-shard wall-clock is read off the run after it completes (the merge prints each shard's minutes and its share of the 60-minute timeout), and is in the PR conversation and the merge commit, not here: this doc was committed before that run existed.

### 2e. Negative controls

**`--control` runs on every CI invocation.** Every leg drives the shipped `compareRow` / `classify` /
`digestOf`. Measured, Node 22, 75 s:

| leg | what is planted | must | read |
|---|---|---|---|
| L1a | the same tree twice, `DEFAULT` | hold | held (24,688 tris) |
| L1b | **one ULP on one coordinate** of `DEFAULT` | UNDECLARED MOVE | 1 finding |
| L2 | a geometry edit: every stigma lobe 2⁻²⁰ wider (a copy of `bloom-geometry.js`), over 6 rows | caught on exactly the rows that build a style | 3 findings = the 3 styled rows |
| L3a | the same edit, **declared** by a predicate on the base record (`built.styles`) | pass | 0 findings |
| L3b | the same edit, declared one row too wide | DECLARED MOVER HELD | 1 finding |
| L4 | **`ALL MAX`, export-refused**, one ULP on its last coordinate (built whole in Node, 71 s) | caught and named refused | 1 finding, `[EXPORT-REFUSED]` |
| L5 | an entry under an older phase | STALE | 1 finding |
| L6a/b/c | synthetic censuses: complete / one row missing / one shard missing | reconcile clean / fail / fail | as required |

**The control is itself mutation-tested.** Five broken copies of the gate are each run through `--control`,
and each must fail a leg:

| mutant of the gate | legs it fails |
|---|---|
| the digest hashes float32, not doubles | L1b, L4 (a one-ULP double move survives float32 rounding unseen) |
| the DECLARED-MOVER-HELD direction dropped | L3b |
| stale declarations never reported | L5 |
| "moved" decided by the triangle count alone | L1b, L2, L3a, L3b, L4 |
| declarations ignored | L3a, L3b |

---

## 3. Item 7 — the photo census

- `tools/bloom-photo-census.mjs` and `tools/verify-bloom-photo-subset.mjs` join both of `bloom-panel.yml`'s
  path lists.
- **The census runs as a step in 0.09 s**, so the step was added.
- **It was red on `main` and nobody knew.**
  - RIBS (#547) added `ribLaw`, `ribSpacing` and `ribHeight` without classifying them.
  - `node tools/bloom-photo-census.mjs` on `26ea97e` reads `CENSUS INVALID: unclassified controls: ribLaw,
    ribSpacing, ribHeight` and exits 2.
- **The fix:** they take class **d, 'texture'**, the class every other texture control has (`petalTexture`,
  `textureHeight`, `textureSize`, the five `bone*`). After: exit 0, 206 controls.
- This is a census record, not a registry change. **It is Eva's to overrule** if RIBS's controls should ever
  be photo-settable.

---

## 4. Left open, and Eva's

- **The written-number class (§1d).**
  - Three figures went stale, and none was caught by any byte gate, because all three moves were declared.
  - What would catch them is a clause that READS each written figure. Two candidates:
    - `ALL MAX`'s census entry: a CI step running `bloom-xfail-magnitudes --include-refused --only '^ALL
      MAX$'`, about 5 min.
    - The budget figures quoted in CLAUDE.md: CLAUDE.md is prose; no clause reads it.
  - Neither was built. The first is cheap; **whether to add it is Eva's.**
- **The umbel's real budget corner.** `UMBEL: SIZE CORNER` reads 24.8 % of the cap. The worst corner the
  umbel controls reach has not been costed since the builder existed.
- **Live mode is not byte-gated.** Adding it doubles the gate's cost.
- **phase96 stays the baseline until the next phase is registered.** Any PR that moves bytes now owes an
  entry under `phase96`. A PR that registers phase97 deletes every `phase96` entry in the same commit, and
  the gate fails STALE until it does.
