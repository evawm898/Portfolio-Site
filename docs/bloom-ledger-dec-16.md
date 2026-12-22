# Bloom run — Dec 16 (morning report)

**Both items are merged.** Item 1, the layer-ring follow-up, is #640 (`8f5e0a9`). Item 2, the page health audit, is #644 (`f3e7b4c`).
Byte moves: #640 moves 4 rows against main, all declared, with the byte gate reading PASS. #644 moves none: its byte-gate
partition is main's to the row. Eight questions for Eva are below. Nothing was parked, and no branch was deleted.

**Resume instruction for a cold session:** fetch origin, read THIS file on `claude/ledger-dec-16`, continue from
the first item whose status isn't MERGED or PARKED, following its NEXT ACTION. Trust the remote over this file
where they disagree; never repeat a push or merge without checking the remote first.

- Run started 2026-12-16 11:10 UTC. Base: `67ad481` (contains `67ad481` and `6318bcb` #633).
- Resume wake-ups: `trig_01K8ctpb3VnQqGfYoiDPMeSB` was deleted before it fired. `trig_01P7GH8qMKKE5he5xTWsxUjU` was deleted at the end of the run. None is pending.
- No sub-agents, no parallel worktrees (Eva's rule for this run).

## Queue

| # | item | status | branch | PR | last head | NEXT ACTION |
|---|------|--------|--------|----|-----------|-------------|
| 1 | Layer ring follow-up (owned rings pushed, gap, #106/#108 closed) | MERGED 8f5e0a9 | claude/layer-ring-follow-up | #640 | 7ad4559 | none (branch safe to delete) |
| 2 | Page health audit (tool, two read-out defects fixed, proposals) | MERGED f3e7b4c | claude/page-health-audit | #644 | 75f8a95 | none (branch safe to delete) |

## Byte moves

| PR | what moves | declaration |
|----|-----------|-------------|
| #640 (item 1) | Against main: 4 rows, both modes (`the range's maximum`, `hub growth 1.30`, `hub growth on a dome`, `asked PAST the range`) — the grower moves out 1.60 mm by the gap. Against the phase96 base: the same 6 rows as #633. Triangle counts unchanged. | `FROZEN_BYTE_MOVERS.phase96` new entry `ring-push-owned-gap` (predicts 1656 1657 1658 1662 from the base tree's records). CI on 7ad4559: "PASS — every one of the 1685 rows of phase96 built bit-identical to its base, or moved as declared." |
| #644 (item 2) | Nothing. The fixes are read-out text only (bloom-registry.js `fmt`, bloom.js's SHARED NODE line). | None needed. CI on 75f8a95 printed "partition: 51 moved (51 declared), 1634 held", the same line as main's own run on 8f5e0a9, then "PASS — every one of the 1685 rows of phase96 built bit-identical to its base, or moved as declared." |

## Morning questions

From item 1 (doc `docs/bloom-layer-ring-outcome.md` §9–§13; sheet `docs/img/layer-ring-extremes-built.png`, bottom row = lotus v12):

1. **The gap's size.** Built: one ring floor, 1.60 mm on a printable sheet. It is derived from the smallest footprint a foot has, the same length that bounds an owned ring from the axis. Alternative: the layers' own spacing, which is 5.5 mm on the lotus at 1.50 and moves the hub much further. Look at the lotus 1.50 and 2.00 cells (label `GAP L2-L1 1.60 MM = 1 RING FLOOR`). Options: (a) keep one ring floor; (b) the layers' own spacing.
2. **A grower past 2.00.** An asked 2.00 builds 2.12 on three default layers and 2.10 on the lotus once the gap is added. It is told on both read-outs. Look at the lotus 2.00 cell (`BUILT 2.099`). Options: (a) accept; (b) hold the grower at 2.00 and stop the pushed layers short by the gap. Option (b) breaks "every layer moves by the growth". **[Dec 17: RULED (a), accept past 2.00, told. Since #646 an asked 2.00 builds 2.48 on three default layers and 2.34 on the lotus. `docs/bloom-layer-ring-outcome.md` §15.]**

From item 2 (doc `docs/bloom-page-health-audit.md`):

3. **Wire the no-sweep audit into `bloom-panel.yml`?** It takes about 6 minutes, and its checks are ones the panel gate does not make: NaN / Infinity in visible text, the round trips, the console. It needs a workflow edit. Options: (a) yes; (b) keep it by hand. [Dec 17: RULED (a), wired in; the audit was red on main (a stale ring check) and is fixed in the same PR. `docs/bloom-page-health-audit.md` §5.]
4. **The 31 over-long read-outs** (§4 P1, each with a draft trim). Options: (a) a session applying the trims you mark; (b) leave. [Dec 18: RULED (a), applied as drafted, with the numbers a draft dropped kept. `docs/bloom-page-health-audit.md` §4 P1.]
5. **Out-of-range typed values clamp silently** (§4 P2). Options: (a) flash "clamped to N"; (b) leave.
6. **The umbel's Florets read-out still describes the retired knot** (§4 P3). Options: (a) rewrite from the swelling's record; (b) leave. [Dec 18: RULED (a), done: every read-out says "swelling", and "boss" is retired too. `docs/bloom-page-health-audit.md` §4 P3.]
7. **Two read-outs that look inconsistent** (§4 P4): `stamenCoilTurns` ("3.95 laid … 5.93 built"), and `lobedToothCount` (7 numbers for 13 lobes). Options: (a) a session checks each against its law; (b) leave.
8. **Phone layout** (§4 P5): 18 px sliders, 13 px tap-to-type read-outs, 9–9.5 px nested summaries. Options: (a) a mobile-layout session; (b) leave.

## Branches safe to delete (nothing deleted)

- `claude/layer-ring-follow-up` (merged as 8f5e0a9).
- `claude/page-health-audit` (merged as f3e7b4c).
- `claude/ledger-dec-16` (once this ledger PR merges).
- From Dec 15, still listed there: `claude/photo-runbook`, `claude/layer-ring-floor-push`, `claude/tool-hygiene-flush`, `claude/written-figure-audit`, `claude/overnight-ledger-dec-15`.
- NOT safe: `claude/print-coupon-v2`, `claude/hydrangea-branching-discovery` (Dec 15's parked, unreviewed work).

## Log

(Log times from 12:25 to 15:55 below were written from an estimate and run up to about 1 h 20 min fast; from 14:55 on they are read off the clock.)


- 11:10 run started; ledger branch created; wake-up armed (16:26 UTC).
- 11:25 #106 and #108 closed as won't-fix (not_planned), each with a one-line comment.
- 11:20–11:55 item 1 implemented: owned rings pushed (`ownRing.pushed`), grower gap = one ring floor (`ownRing.gapped`, `hub.growth.gapped`), `pushHeld` retired; harness LR6 + LR0/LR2 updates, J2; layer-ring must-fail 10/10 mutants PASS; scopes PASS; smoke --check OK (LR6 claimed); sheet re-rendered.
- 11:50 byte gate locally on `^LAYER (RING|PETALS)` against a worktree of 0458880: PASS, 6 moved (1655 1656 1657 1658 1660 1662), all declared; new entry `ring-push-owned-gap` predicts 1656 1657 1658 1662 (each moved).
- 12:25 local checks on c0acea4: export 14/14, connectedness 14/14, photo-subset --self PASS; main-vs-branch build compare over 84 scoped rows: exactly 1656 1657 1658 1662 move (both modes).
- 12:30 PR #640 opened (draft) at c0acea4 — push 1. Auto-subscription removed. Local panel gate --negative-control running as early warning.
- 13:05 #640 CI on c0acea4: bloom-panel `verify` failed in route (as): a file's 2.60 now builds 2.12 (clamped to 2.00, then the gap) and my check still wanted 2.00. Also the read-out repeated asked/built twice. Fixed locally: one asked-vs-built read-out with every reason; the check expects the gap. Local panel gate --negative-control re-running on the fixed tree.
- 13:05 item 2 (local prep in a separate worktree, health-local): WIP tool runs; no-sweep desktop pass PASS (first build 785 ms; default and lotus v12 round trips byte-identical); added a layer-ring read-out phase (PASS) and 5 negative-control FIX rows for the umbel knot NaN read-outs.
- 13:55 local panel gate --negative-control on the fixed tree (7ad4559): PASS, every route (as) mutant caught (9). Apex table anchors 275/275. Scopes --negative-control running (22 mutants). CI on c0acea4: 21 green, 1 red (the known route (as) check), export/connectedness shards still running.
- 13:55 item 2 local: the full desktop sweep (156 sliders min/max + typed in-range/out-of-range/garbage) found one plain defect — a raceme with pedicels at 90 deg printed `Infinity` in the SHARED NODE read-out. Fixed in health-local (4945026) with a negative-control row. Typed values: 156/156 set, 156/156 garbage ignored, 156/156 out-of-range clamped silently.
- 14:35 scopes --negative-control on the fixed tree: every mutant behaves (incl. the hub-growth ones). Pushed 7ad4559 (push 2 of 2). main is now 518ce54 (#639, /hand only — no bloom file).
- 15:55 item 2 local: phone pass clean (0 errors, round trips byte-identical, no overflow; small tap targets reported). First phone run lost Chromium mid-run; tool now relaunches. Audit doc drafted with 31 over-long read-outs and draft trims. Negative control (6 fixes) re-running. #640 CI on 7ad4559: 20 green, 17 running, 0 red.
- 14:55 (clock) item 2: negative control PASS 5 of 5. The WIP's ray-tip change was NOT a defect (the clause reads the built knot, which has `radiusMm`) — reverted to main's text. #640 CI on 7ad4559: 29 green, 8 running (export/connectedness shards, one verify), 0 red.
- 15:52 #640 CI on 7ad4559: all 9 workflows green (38 checks + 3 neutral Netlify). Byte gate PASS read. main had moved to 9764db0 (#641, #642, /hand only): only CLAUDE.md shared; three-way merge clean; files differing from the tested merge ref are exactly #641/#642's. 
- 15:56 **item 1 MERGED as 8f5e0a9** (#640). Merged tree = my local merge of 7ad4559 into 9764db0 (same tree hash).
- 16:10 item 2: reviewed WIP kept the umbel-knot NaN fix; the ray-tip change reverted (not a defect). Brought the branch forward WITHOUT a force-push: merged main into 730f929, then the reviewed tree on top (tree identical to a rebase). Audit no-sweep pass PASS and --negative-control 5/5 on the final tree. Pushed 75f8a95 (fast-forward), PR #644 opened (draft), auto-subscription removed.
- 18:07 #644 CI on 75f8a95: 25 green, 12 running, 0 red (runners were shared with main's post-merge runs for #640 from 16:10 to about 16:45).
- 19:25 #644 CI on 75f8a95: all green (39 checks + 3 neutral Netlify). Byte gate partition identical to main's (51/51 declared, 1634 held), PASS read. main had moved to bee304e (#643, /hand only): no file shared with #644.
- 19:30 **item 2 MERGED as f3e7b4c** (#644). Checked file by file: f3e7b4c differs from bee304e in exactly #644's five files, each identical to the branch head.
- 19:35 morning report: this ledger opened as a docs-only PR; wake-up deleted.
