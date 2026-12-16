# Bloom overnight run — Dec 14–15 (live ledger, becomes the morning report)

**Resume instruction for a cold session:** fetch origin, read THIS file on `claude/overnight-ledger-dec-15`,
continue from the first item whose status isn't MERGED or PARKED, following its NEXT ACTION. Trust the remote over
this file where they disagree.

- Run started 2026-12-14 23:52 UTC. First base: `d2038e3` (contains `90e03a8`, #621).
- Resume wake-up: one pending, trigger `trig_013Aqn1QaSzJe7Q9TVw7HU1a`, fires 07:43 UTC Dec 16 (later ones are in the log).
- Usage-limit hits / resumes: three hits, three resumes (plus two worker restarts, which lost nothing).
- site-mobile on main since `90e03a8`: the run ON `90e03a8` was CANCELLED (superseded by the push of `d2038e3`,
  #629); the run on `d2038e3` was in progress at 23:52. To re-read.

## Queue

| # | item | status | branch | PR | last head | NEXT ACTION |
|---|------|--------|--------|----|-----------|-------------|
| 1 | Layer ring (floor, push) | MERGED 6318bcb | claude/layer-ring-floor-push | #633 | 730d0a4 | none (branch safe to delete) |
| 2 | Tool hygiene (flushAndExit) | MERGED d6b1b9f | claude/tool-hygiene-flush | #635 | 57e0dc0 | none (branch safe to delete). `bloom-self-intersection.mjs` left out (CA5); see question 10. |
| 3 | Written-figure audit | MERGED de8da66 | claude/written-figure-audit | #636 | 27519f5 | none (branch safe to delete) |
| 4 | Page health audit | PARKED (usage limits: three hits; WIP pushed, unreviewed, ungated, no PR) | claude/page-health-audit | – | 730f929 | none this run. WIP = tools/bloom-page-health.mjs (the audit tool) + one registry wording fix + a panel-gate anchor. Morning question: restart as its own session? |
| 5 | Coupon v2 | PARKED (usage limits; WIP pushed, unreviewed, no PR) | claude/print-coupon-v2 | – | f125f92 | none this run. WIP = tools/bloom-print-coupon-v2.mjs only (no doc, no results template). |
| 6 | Branching hydrangea discovery | PARKED (usage limits; WIP pushed, unreviewed, no PR) | claude/hydrangea-branching-discovery | – | 8afe5f1 | none this run. WIP = tools/bloom-hydrangea-branching-lib.mjs only (no doc, no sheet). |
| 7 | Leaf shape discovery | PARKED (usage limits; nothing written to disk) | claude/leaf-shape-discovery | – | – | none this run. |
| 8 | Photo-to-bloom runbook | MERGED a8fdb8a | claude/photo-runbook | #632 | 7d0d5ff | none (branch safe to delete) |

## Item 1 notes (historical — item 1 is merged)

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

| PR | what moves | declaration |
|----|-----------|-------------|
| #633 (item 1, layer ring) | 6 of the 14 phase96 rows that name `layerRing`: a ring asked under the derived floor builds at the floor; where an owned ring grows the hub, the layers owning no ring move out with it. No other row moves; the ruled defaults hold. | `FROZEN_BYTE_MOVERS.phase96`, entry `ring-floor-push`, a predicate on the base tree's records. CI on ad15515: "PASS — every one of the 1685 rows of phase96 built bit-identical to its base, or moved as declared." |
| #632 (item 8) | none (docs) | – |
| #635 (item 2, tool hygiene) | none. CI on 57e0dc0: "PASS — every one of the 1685 rows of phase96 built bit-identical to its base, or moved as declared." | – (nothing to declare) |
| #636 (item 3, written-figure audit) | none. CI on 27519f5: "PASS — every one of the 1685 rows of phase96 built bit-identical to its base, or moved as declared." | – (nothing to declare) |

## Morning questions

From item 1 (sheet: `docs/img/layer-ring-extremes-built.png`; doc: `docs/bloom-layer-ring-outcome.md` §8):

1. **A layer that owns its own ring, when another layer's ring grows the hub.** Built: it stays where it was asked, inside the grown hub (lotus cells 1.50 and 2.00: layers 3 and 4). Options: (a) leave it; (b) move it out by the growth like the others; (c) move it only if it would stand inside the old rim's place.
2. **The ring slider's minimum.** Kept at 0.10 (the derived floor is what binds; 0.099 on the lotus). Options: (a) keep 0.10; (b) another typed minimum.
3. **"Keeping its own spacing from the rim."** Built: every layer owning no ring moves out by the growth, deeper ones included. Option (b): move only a layer that stood on the old rim.
4. **Two whorls on one ring.** A pushed outer layer can land on the grower's ring (lotus 1.50). Options: (a) accept; (b) keep the grower a set distance outside.

From item 8 (the runbook's last section lists each with file and line):

5. Seven places where the photo-to-bloom docs and the code disagree (which checks run in CI, fixture and mutant counts, the daisy's count, #499's status, layer numbering, and that `bloom-photo-s2.mjs` cannot render a new flower as shipped). Options: (a) a small records PR correcting them; (b) leave.

From item 3 (doc: `docs/bloom-written-figure-audit.md`):

6. **The infill's hole-width estimator against I1.** They agree on flat plans; on curved plans they differ, and the tightest kept hole is 1.5012 mm against the 1.50 bar. Options: (a) leave and keep the record; (b) a generator session making the builder decide with I1's measure (moves bytes on curved infilled rows).
7. **Wire `tools/bloom-written-figures.mjs` into CI?** It exits 1 on a stale written figure. It needs a workflow edit. Options: (a) yes, in the preflight; (b) run by hand.
8. **Issues #106 and #108** (flower: spine-law gate rows, the centre's accidental shoulder) are both still live. Options: (a) schedule; (b) close as won't-fix.

10. **`tools/bloom-self-intersection.mjs` still has 4 bare exits.** Item 2 converted it and then took it back out: any PR that touches that file runs the census gate's CA5 scope check, which fails if the PR changes anything outside the census allowlist. Options: (a) a one-file PR converting it alone; (b) leave it.

From the parked items:

9. **Items 4–7 did not get done** (page health audit, coupon v2, branching hydrangea discovery, leaf shape discovery). Three usage-limit hits stopped them. Options: (a) one session each, in the order you choose; (b) drop any.

Still open from the state of play §4b (numbers are that list's):

- §4b-1 (layer ring range) is **answered** by #633, apart from questions 1–4 above.
- §4b-4 (three print floors) and the export cap's final value wait on the coupon print; coupon v2 (item 5) was not built, so they are **not yet answerable**.
- §4b-2, 3, 5–16 are unchanged and not answerable from this run.
- The three "PROPOSED" comments that CLAUDE.md records as ruled (layer petal count range, lobed-leaf defaults, compound defaults) are wording drift, not fixed in this run.

## Surprises

1. **Usage limits were hit three times.** Running five delegated items at once used a whole 5-hour window in about 15 minutes, twice. Items 4–7 are parked because of it.
2. **#633's first CI run was red on one job, and it was my bookkeeping**: the new validator fixture `RING_FLOORED` was not named in five mutants' claim lists. Geometry, byte gate, export, connectedness and the apex sweep were green on that head.
3. **29 of 108 written figures were stale**, most of them percentages of the old 1,500,000 export budget (it has been 2,000,000 since #483). No CI-held number was wrong.
4. **The LF35 walk-skip mutant** asked for in the brief needed no geometry change: both walk mutants fire LF31 and LF35 (item 1 doc §6).
7. **A hosted runner was lost** on one connectedness shard of #636 ("lost communication with the server"); one re-run of the failed jobs went green, 1706 of 1706 rows one piece.
6. **#635's first CI run failed on CA5**, the census gate's scope check: touching `tools/bloom-self-intersection.mjs` makes it require a census-only PR. The second push left that file out.
5. Item 2's agent could not run two long gates to completion locally (defaults bar, combination gate); CI on its PR is the check.

## Branches safe to delete (nothing deleted)

- `claude/photo-runbook` (merged as a8fdb8a).
- `claude/layer-ring-floor-push` (merged as 6318bcb).
- `claude/tool-hygiene-flush` (merged as d6b1b9f).
- `claude/written-figure-audit` (merged as de8da66).
- `claude/overnight-ledger-dec-15` (once this ledger PR merges).
- NOT safe: `claude/page-health-audit`, `claude/print-coupon-v2`, `claude/hydrangea-branching-discovery` hold the parked items' unreviewed work.

## Usage limits

Three usage-limit hits, three resumes. Two worker-process restarts as well (no work lost; the ledger and the remote were current both times).

## Log

- 23:52 run started; ledger branch created.
- 01:30 item 1 implemented and gated in Node; browser gates running.

- 00:35 items 2, 3, 8 delegated to local worktrees (if a resume finds no branch on the remote for them, restart the item from its queue brief).
- 00:55 item 8 PR #632 opened. Item 8's agent found 7 doc/code disagreements (listed in the runbook's last section) — morning list.
- 01:05–05:08 **USAGE LIMIT HIT (1)**: the 5-hour limit stopped the session and both sub-tasks (items 2, 3) mid-flight. Nothing lost: work was on disk in the worktrees.
- 05:10 RESUME 1. Old wake-up fired; new one `trig_017U9exue6wXL4ZTkHfbfkNM` at 10:26 UTC. Auto-subscription to #632 removed.
- 05:10 site-mobile on main: **green on bec1e5f** (the first completed run since 90e03a8; the runs on 90e03a8 and d2038e3 were cancelled by newer pushes).
- 05:12 #632 (item 8) green (mobile, palette), base = main head, squash-merged as a8fdb8a; merged tree identical to the tested head (empty diff).
- 05:15 item 1: local gates all PASS (panel, design-file 21 clauses, connectedness, edge, byte subset, LF35 mutant). Slider now shows the asked value on a floored ring; panel route (as) extended (+2 mutants). main merged into the branch (CLAUDE.md). Panel gate re-running; then PR.
- 05:15 items 2 and 3 resumed in their worktrees.
- 05:40 item 1 PR #633 opened at ad15515 (auto-subscription removed). Item 2 finished locally (41 files, proof tool PASS), held behind #633.
- 05:42 items 4, 5, 6 started in local worktrees.
- 05:58 item 7 started. #633 CI running on ad15515, no failure at 05:55.
- ~06:00–10:00 **USAGE LIMIT HIT (2)**: stopped the session and the agents for items 3–7 mid-flight; work on disk.
- 10:28 RESUME 2. New wake-up `trig_018GXFc8eJs24Y9mUtHpmp3E` at 15:44 UTC. Auto-subscription to #633 removed again. Agents for items 3–7 resumed.
- 10:30 #633 CI on ad15515: everything green (byte gate, export shards, connectedness, apex sweep, mobile, palette) except bloom-panel `verify`: my new fixture RING_FLOORED was missing from five mutants' claim lists in the photo-subset validator (a gate bookkeeping miss, not geometry). Fix in hand; one push left.
- ~10:45–15:20 **USAGE LIMIT HIT (3)**: five resumed agents used the whole window in about 15 minutes. Only item 3 finished.
- 15:45 RESUME 3. New wake-up `trig_015ynyr77iRC7nm11hVtzwYq` at 02:24 UTC (Dec 16). **Decision: items 4–7 PARKED** — three limit hits, and the brief prefers a finished subset. Their WIP is pushed to their branches (no PRs). The rest of the run is items 1, 2, 3 and the morning report, with no parallel agents.
- 15:45 item 1: byte-gate verdict on ad15515 read: "PASS — every one of the 1685 rows of phase96 built bit-identical to its base, or moved as declared." The fix for the one red job is being re-verified locally (`verify-bloom-photo-subset --negative-control`, full run).
- 15:45 item 3 finished locally: 108 written figures checked, 79 still true, 29 stale (27 corrected one commit each, 2 already noted Dec 14), 4 classes not measurable in Node. Most stale figures are percentages of the old 1,500,000 budget. No CI-held magnitude was wrong. #106 and #108 are both still live. Infill estimator vs I1 described in docs/bloom-written-figure-audit.md (flat plans agree to 0.04 mm; curved plans differ −4.87..+0.38 mm; tightest kept hole 1.5012 mm).
- 16:37 item 1: fix verified locally (`verify-bloom-photo-subset --negative-control`: all five previously failing mutants ok), origin/main merged in (clean), pushed as 730d0a4 — the second and last push for #633.
- 17:00 items 2 and 3 staged locally on top of #633 (clean merges, their own checks pass). #633 CI on 730d0a4 running, no failure so far.
- 20:05 **item 1 MERGED as 6318bcb** (#633). CI on 730d0a4 all green (53 success, 3 neutral Netlify); byte-gate verdict read on that head: "PASS — every one of the 1685 rows of phase96 built bit-identical to its base, or moved as declared."; main (50bc4df) was already merged into the head, so the merged tree is identical to the tested head (same tree hash af37502).
- 20:10 item 2: merged main in (one add/add conflict on tools/verify-bloom-layer-ring.mjs: took main's file and re-applied the one-line conversion), `verify-bloom-exit` PASS (38 tools), PR #635 opened at 04673a5, auto-subscription removed. Note: a chained command pushed the branch once at 5b16c5a before the PR existed (no PR, no CI ran on it); the push that opened the PR is counted as push 1.


- 21:30 UTC — item 2 (#635): first CI run failed `preflight-node` on CA5 (census scope check, runs because the PR touched `tools/bloom-self-intersection.mjs`; fails on any non-census file). Fix push 57e0dc0 (the second and last push): that file reverted to main and left out (37 tools / 161 calls). Polling.

- 01:45 UTC — item 2 MERGED as **d6b1b9f** (#635; all 52 green on 57e0dc0, byte gate PASS read, merged tree = tested head's tree). Item 3 PR **#636** open (draft) at 27519f5 (main merged in, written-figures tool exit 0: 80 true / 26 noted / 0 stale). No byte move predicted (text only). NEXT ACTION: poll #636; green + byte-gate PASS + main unmoved -> merge; red: one fix push, else PARK.
- 03:27 UTC — #636: connectedness shard (4) failed: "The hosted runner lost communication with the server" (no log, job annotation only). Not the diff (text only). One re-run of the failed job when its workflow run completes.
- 04:48 UTC — #636: the connectedness verdict failed only on shard 4's missing census (1493 of 1493 rows that reached it are one piece). Re-ran the failed jobs once (run 49695314305).
- 05:47 UTC — **item 3 MERGED as de8da66** (#636). All green after the one re-run; byte gate PASS read on 27519f5. Main had moved to 492fd2d (#637, /hand only): checked file by file — every #636 file identical on main to the tested head except CLAUDE.md, whose three-way merge is clean (#637's 16 lines, /hand section). The run is done: items 1, 2, 3, 8 merged; 4–7 parked. Opening this ledger as the morning-report PR.
