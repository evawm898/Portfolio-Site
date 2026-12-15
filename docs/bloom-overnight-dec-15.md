# Bloom overnight run — Dec 14–15 (live ledger, becomes the morning report)

**Resume instruction for a cold session:** fetch origin, read THIS file on `claude/overnight-ledger-dec-15`,
continue from the first item whose status isn't MERGED or PARKED, following its NEXT ACTION. Trust the remote over
this file where they disagree.

- Run started 2026-12-14 23:52 UTC. First base: `d2038e3` (contains `90e03a8`, #621).
- Resume wake-up: scheduled (one pending, trigger `trig_016tMwyD1S48UV8wjg2dA8pT`, fires 05:08 UTC).
- Usage-limit hits / resumes so far: 0.
- site-mobile on main since `90e03a8`: the run ON `90e03a8` was CANCELLED (superseded by the push of `d2038e3`,
  #629); the run on `d2038e3` was in progress at 23:52. To re-read.

## Queue

| # | item | status | branch | PR | last head | NEXT ACTION |
|---|------|--------|--------|----|-----------|-------------|
| 1 | Layer ring (floor, push, LF35 mutant) | IN PROGRESS | claude/layer-ring-floor-push | – | WIP pushed | see item 1 notes below |
| 2 | Tool hygiene (flushAndExit) | IN PROGRESS (delegated, local worktree; nothing pushed yet) | claude/tool-hygiene-flush | – | – | review the agent's commit, run `node tools/verify-bloom-exit.mjs --tools`, push, open PR |
| 3 | Written-figure audit | IN PROGRESS (delegated, local worktree; nothing pushed yet) | claude/written-figure-audit | – | – | review commits, push, open PR after item 1/2 merge (CLAUDE.md overlaps) |
| 4 | Page health audit | NOT STARTED | – | – | – | – |
| 5 | Coupon v2 | NOT STARTED | – | – | – | – |
| 6 | Branching hydrangea discovery | NOT STARTED | – | – | – | – |
| 7 | Leaf shape discovery | NOT STARTED | – | – | – | – |
| 8 | Photo-to-bloom runbook | PR OPEN (draft, docs only) | claude/photo-runbook | #632 | 7d0d5ff | read its checks; when green, rebase if main moved CLAUDE.md, mark ready, squash-merge (docs-only standing exception) |

## Item 1 notes (live)

- DONE and committed on the branch: geometry (floor `LAYER_RING_FLOOR_MM` 1.60 mm, push `f + (g-1)` for layers owning
  no ring, owned-ring layers HELD), harness (`layerRingPlanRestated`, LR0-LR4 inside Z3, J2), page read-outs,
  registry text, `tools/verify-bloom-layer-ring.mjs` (13 states, 7 mutants, all behave), spawned from the defaults bar,
  validator V9 + fixture RING_FLOORED, smoke row, `FROZEN_BYTE_MOVERS.phase96` entry `ring-floor-push`, built sheet
  `docs/img/layer-ring-extremes-built.png`, outcome doc draft, apex mutant
  `the-walk-skips-a-deeper-notch-and-does-not-record-it`.
- MEASURED: floor 0.181 on the default bloom (R0 8.84), 0.099 on lotus v12 (R0 16.12). 14 phase96 rows name layerRing;
  6 move (1655, 1656, 1657, 1658, 1660, 1662), 8 hold; triangle counts unchanged.
- Local gates: layer-ring gate PASS with --control; scopes gate PASS; smoke --check OK.
- ALSO PASS locally: photo-subset --self, export gate on the 14 `^LAYER RING` rows (14/14), frozen byte gate subset (6 moved, all declared).
- ALSO PASS: connectedness on the 14 ring rows, edge profile on them, the LF35 skip mutant fires LF35 (no geometry check needed).
- TO DO BEFORE PR: in bloom.js make the picked slider show the ASKED value for a FLOORED ring (line `if (r) eff.layerRing = r.ownRing ? r.ownRing.built : r.derivedRingFactor;`, and re-anchor the panel mutant 'a pick shows the whole-bloom value' in tools/verify-bloom-panel.mjs); run panel gate + design-file gate; `--anchors` of the apex table.
- LEFT: panel gate, design-file gate, apex mutant run for the LF35
  mutant (`--only=<id> --rows='LOBED'`), frozen byte gate on rows 1654-1684 against a worktree of 0458880,
  CLAUDE.md entry, fill §6/§7 of docs/bloom-layer-ring-outcome.md, open PR.
- Local browser runs need `CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium` and `npm i --no-save three@0.161.0 playwright-core@1.62.1`.
- NEXT ACTION: run the LEFT list in order, then open the PR (first of two pushes).

## Byte moves

(none yet)

## Morning questions

(none yet)

## Surprises

(none yet)

## Log

- 23:52 run started; ledger branch created.
- 01:30 item 1 implemented and gated in Node; browser gates running.

- 00:35 items 2, 3, 8 delegated to local worktrees (if a resume finds no branch on the remote for them, restart the item from its queue brief).
- 00:55 item 8 PR #632 opened. Item 8's agent found 7 doc/code disagreements (listed in the runbook's last section) — morning list.
