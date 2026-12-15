# Bloom: tool hygiene, exits that keep their output (Dec 15)

No geometry moved. `bloom-geometry.js`, `bloom-registry.js`, `bloom.js`, `bloom-file.js` and
`tools/bloom-harness.mjs` are untouched. No workflow file was edited. No assertion, clause,
threshold or matrix row changed.

## The problem

When a tool's output goes to a pipe, Node writes it asynchronously. `process.exit()` does not wait.
A CI log is a pipe. So a tool that prints a long report and then exits can lose the end of the
report, and the end is where the verdict is. It happened on #220 and on #620.
`docs/bloom-small-fix-bundle-outcome.md` §1 fixed one tool and listed the rest. This is the rest.

## What changed

- **One helper: `tools/bloom-exit.mjs`.** `flushAndExit(code)` waits until stdout and stderr have
  handed over everything they hold, then exits. Its header says what it does not cover (a crash, a
  kill, a reader that stops reading, a child's output, the order of stdout against stderr).
- **37 tools import it** (36, plus `verify-bloom-layer-ring` from #633). `bloom-self-intersection.mjs` was converted and then
  taken back out: any PR that changes it runs the census gate's CA5 scope check (`bloom-export-watertight.yml`), which fails
  when the PR changes anything outside the census allowlist. It still has 4 bare exits; convert it in a PR of its own. Every `process.exit(` in them became `await flushAndExit(`. None was left
  bare. The four tools that had a copy of the helper now import the shared one.
  `verify-bloom-frozen-bytes.mjs` still re-exports it.
- **Verdict last.** Where a FAIL verdict was followed by a list of findings, the verdict is now
  repeated as the last line: `verify-bloom-panel`, `verify-bloom-edge-profile`, `diff-bloom-bytes`
  (five places), `verify-bloom-grid` (two). `bloom-wall-thickness` had no verdict line on stdout
  when it failed; it now ends with `wall thickness: PASS` or `wall thickness: FAIL — n finding(s)`.
- **Verdict first: not moved anywhere.** These tools print each row as they measure it, so the
  verdict is not known until the rows are out. The one tool with a table printed after the verdict
  was known is the frozen byte gate, fixed in the bundle.
- **A check: `node tools/verify-bloom-exit.mjs`** (`--tools` adds real tools). Not in CI.

## One restructure to review

`verify-bloom-stem-nodes.mjs`: the refusal for the radius plant's named ring sat in a synchronous
arrow function (`namedRadiusRing`) that a plant calls. It is now decided once at top level, on the
record the plant clones (`on`), before the plants are built. `namedRadiusRing` only returns the
ring. Same message, same exit code 2. The plant clones `on`, so the ring it reads is the ring the
check read.

`verify-bloom-defaults-bar.mjs`: `main().catch(...)` took an `async` handler so it can await the
helper. Nothing else needed a signature change. No exported function changed from sync to async.

## What the old list got wrong

Measured on `main` before this change:

- `bloom-connectedness-shards` and `bloom-export-shards` already drained. Their one
  `process.exit` was inside a local `flush` helper.
- `verify-bloom-export` and `verify-bloom-connectedness` had no bare exit left. Their two
  `process.exit` were the helper's own line and a comment.
- `bloom-combination-gate` had none either. `verify-bloom-frozen-bytes` had four (argument and
  setup errors).

## Proof

`node tools/verify-bloom-exit.mjs`, this box, Node 22:

| Check | Result |
|---|---|
| E1 static, 37 tools | 161 calls of `flushAndExit`, 0 bare exits, 0 findings. The check's own four fixtures behave. |
| E2 helper, 200,001 lines + verdict through `\| (sleep 2; cat)` | 200,002 of 200,002 lines, 12,488,972 bytes, exit code kept, verdict printed |
| E3 must-fail, same fixture with a bare `process.exit()` | 1,087 of 200,002 lines, 65,200 bytes, verdict lost |

A real tool, before and after: `node tools/bloom-smoke.mjs --list` prints 130,108 bytes in 1,157
lines. Through the slow pipe, `main`'s tool delivered 62,563 bytes in 473 lines. This tree's
delivers all 130,108.

`--tools` runs each tool below once to a file and once through the slow pipe. Byte counts, line
counts, exit codes and the last line were equal on all ten.

| Tool | Bytes | Lines |
|---|---|---|
| `bloom-smoke --list` | 130,108 | 1,157 |
| `bloom-smoke --check` | 1,280 | 2 |
| `bloom-wall-thickness` | 9,580 | 50 |
| `verify-bloom-census-adjacency` | 847 | 12 |
| `verify-bloom-rim-owner` | 450 | 2 |
| `verify-bloom-arc-stability` | 4,361 | 54 |
| `verify-bloom-stem-nodes` | 9,738 | 70 |
| `verify-bloom-stem-cut` | 6,014 | 57 |
| `bloom-export-shards --negative-control` | 1,177 | 15 |
| `bloom-connectedness-shards --negative-control` | 2,431 | 25 |

Only the first is over 64 KiB, the size a pipe holds. Under that size a bare exit loses nothing
either, so the other nine show that the tools still run and still end on their verdict. They do
not show the drain. E2 and E3 show the drain.

## Every tool in scope

"Exits" is the number of `process.exit(` moved to the helper. No tool keeps a bare exit.
"Over 64 KiB" says whether its output can pass a pipe's buffer: *measured* where it was run here,
*reasoned* from what it prints otherwise.

| Tool | Exits | Over 64 KiB? | How proved |
|---|---|---|---|
| `verify-bloom-apex-mutants` | 17 | yes, reasoned (a line per mutant per row) | static + helper proof; not run: browser, hours |
| `verify-bloom-panel` | 4 | yes, reasoned (37 routes) | static + helper proof; not run: browser |
| `bloom-smoke` | 5 | yes, measured (`--list` 130,108 B) | slow pipe, `--list` and `--check`; `--check --negative-control` run |
| `verify-bloom-edge-profile` | 8 | possible on a failing sweep, reasoned | static + helper proof; not run: needs Chromium |
| `verify-bloom-census-adjacency` | 9 | no, measured (847 B; control 639 B) | slow pipe; `--negative-control` run |
| `diff-bloom-bytes` | 31 | yes, reasoned (a line per row, 1,708 rows) | static + helper proof; not run: browser, hours |
| `verify-bloom-design-file` | 5 | possible, reasoned (spawned gates write to the same pipe) | static + helper proof; not run: browser |
| `bloom-wall-thickness` | 5 | no, measured (9,580 B) | slow pipe; `--controls` run |
| `bloom-connectedness-shards` | 0 (4 calls already drained) | yes on a merge, reasoned (per-row timing table) | slow pipe, `--negative-control` |
| `bloom-export-shards` | 0 (4 calls already drained) | yes on a merge, reasoned | slow pipe, `--negative-control` |
| `bloom-crowding` | 1 | no, reasoned (CLI prints a few rows) | static + helper proof; not run: browser |
| `bloom-photo-census` | 2 | no, measured | run to a file |
| `bloom-plan-coverage` | 1 | no, reasoned | static + helper proof; not run: browser |
| `bloom-sagitta` | 1 | no, reasoned | static + helper proof; not run: browser |
| `bloom-self-intersection` | 4 | no, measured | NOT converted (CA5 scope; see above) |
| `bloom-solid-angle-coverage` | 3 | no, reasoned | static + helper proof; not run: browser |
| `verify-bloom-arc-stability` | 4 | no, measured (4,361 B) | slow pipe |
| `verify-bloom-defaults-bar` | 1 | not measured | started only: still running, exit code not seen, when stopped at 400 s (it spawns other gates); `node --check` |
| `verify-bloom-drag-preview` | 1 | no, reasoned | static + helper proof; not run: browser |
| `verify-bloom-grid` | 2 | possible on a failure, reasoned | static + helper proof; not run here |
| `verify-bloom-hole-rim` | 2 | no, measured (`--quick`) | run to a file, `--quick` |
| `verify-bloom-infill-budget` | 4 | no, measured (5,329 B) | run to a file |
| `verify-bloom-infill-margin` | 3 | no, measured (`--quick`) | run to a file, `--quick` |
| `verify-bloom-leaf-decoupled` | 5 | no, measured (339 B) | run to a file |
| `verify-bloom-photo-subset` | 2 | no, reasoned | static + helper proof; not run: browser |
| `verify-bloom-rim-arc` | 3 | possible, reasoned (a row per state and mode) | static + helper proof; not run here |
| `verify-bloom-rim-owner` | 3 | no, measured (450 B) | slow pipe; `--negative-control` run |
| `verify-bloom-sepal-decoupled` | 4 | no, measured (503 B) | run to a file |
| `verify-bloom-stem-channel` | 4 | no, measured | run to a file |
| `verify-bloom-stem-cut` | 2 | no, measured (6,014 B) | slow pipe |
| `verify-bloom-stem-nodes` | 5 | no, measured (9,738 B) | slow pipe |
| `verify-bloom-surface-offstation` | 1 | no, reasoned | static + helper proof; not run here |
| `verify-bloom-tube` | 3 | no, measured (`--quick`) | run to a file, `--quick` |
| `verify-bloom-export` | 0 (already drained) | yes, known (#220) | static; local helper replaced by the shared one |
| `verify-bloom-connectedness` | 0 (already drained) | yes, known (#220) | static; local helper replaced by the shared one |
| `verify-bloom-frozen-bytes` | 4 | yes, known (#620) | static; its own control leg L7 is the pipe proof (not re-run: needs a base worktree) |
| `bloom-combination-gate` | 0 (already drained) | possible on a failure | started only: no output yet when stopped at 400 s; `node --check` |

## Not affected

- Tools that end without calling `process.exit` (they set `process.exitCode` or just finish). Node
  drains by itself then. A PASS run of `verify-bloom-panel`, `-edge-profile`, `-grid`, `-rim-arc`
  and others ends this way.
- Bloom tools outside the bundle's list (the `shot-bloom-*` sheet tools, the byte tools, the newer
  gates such as `verify-bloom-bone` and `verify-bloom-ribs-shipped`). They were not in scope and
  still call `process.exit`. The helper is there for them. The static check covers only its own
  list.
- The flower, frame, plot and other pages' tools.

## Not done

- No browser gate was run. Their change is the same mechanical one, checked by `node --check` and
  the static clause.
- The static clause reads text. It cannot tell that a caller awaits an async function that exits.
  Each converted exit was read: all sit at module top level, in a main block, or in an async
  function whose call is awaited.
