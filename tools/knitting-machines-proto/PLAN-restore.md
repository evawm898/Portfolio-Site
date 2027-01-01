# /knitting-machines: the original 3D animations restored, then the page cut down (Eva, Dec 31)

Checkpoint file. A session that picks this up reads this first, then `git log origin/main -5 -- 'knitting-machines*'` and the open
PR on `claude/sharp-curie-7swj4r`.

**The hard rule: the 3D engine (`knitting-machines-3d.js`: needle, latch, held loops, knock-over, transfer spread, `relaxYarns`,
`knitRow`, `transferRig`, the carrier) is not rewritten, replaced or simplified. Fix paths, timing and clearances inside it.** If a
fix needs more than a local change: stop, WAITING ON EVA, with before/after frames.

## Status

| Item | State | Merge |
|---|---|---|
| 1a engine, figures and their code back to `a628aef` | done on the branch | PR 1 |
| 1b cast-on, bind-off, plating, intarsia on the restored engine; clip player, solver and packed clips removed | done on the branch | PR 1 |
| 1c front-bed corrections F1 to F14 as geometry fixes | done on the branch, F2 left (see below) | PR 1 |
| 1d comparison page on the deploy preview (never merged) | done (built, looked at, taken off the branch before the merge; see the pull request for its address) | PR 1 |
| 2 clipping and bunching to zero inside the restored engine | last full sweep running | PR 1 |
| 3 less text: 7,000 visible words or fewer without Notes, Sources, Glossary | drafted, not in the repository yet | PR 2 |

Phases 1 and 2 go in as one pull request: every pull request has to pass the geometry check, and the restored engine only passes it
once phase 2 is done.

## What was restored from where

- `e77f886` (#680) draws exactly what `a628aef` drew; it only added names on the parts and the `PROBE.view` hook for the checks. The
  engine, `knitting-machines-sweater.js` and both checks come from there.
- The prose and the still diagrams (beds in section, yarn paths, notation, sections 12 and 13's stills) stay as the audit
  corrected them. The nine animation figures are the old ones, put back in their places.
- `knitting-machines-animations.js` holds the figures' players and captions, taken from the old `knitting-machines.js`,
  `-families.js` and `-howto.js` with the hand-drawn 2D fallbacks left out: without WebGL `knitting-machines-soft.js` paints the
  same 3D scenes.
- Animations at `a628aef`: 1 the knit cycle, C latch beside compound needle, 2 four actions, 3 hold and transfer, 4 the carrier
  (stripes, intarsia, plating), 5 circular, 6 transfer and rack and the fashioned edge, 7 the sweater on four or two beds,
  8 weft beside warp, the cast-on, the bind-off.

## Phase 2: what was changed inside the engine

Everything is a path, a timing or a clearance in the restored code; no function was replaced.

- **Bed (F1, F3 to F9).** The gap between the beds is one needle pitch wide; the eyelet hangs over its middle; the yarn is taken on
  the way down; opposite needles pass a quarter pitch beside each other; the transfer spring is on one side; the needle reaches
  deeper for a transfer; the needles of a row rise one after another.
- **F2 is not applied** (at rest the hooks stand a little above the bed's edge, as Eva tuned them). A trial with them level with the
  edge put the held loops into the steel: 89 violations in Animation 1 alone.
- **F9**, the depth of the knock-over, is shown at full depth in Animation 1.
- **Yarn keeps its length.** A loop that is stretched (over the transfer spring, across the gap, over a hook) draws its fabric up
  instead of growing (`w.give`, `GIVE_W`; in `transferRig` `g0`).
- **Take-down.** In a row knitted one needle after another the fabric is pulled down mostly once the last needles have cast off.
- **Animation 4.** An intarsia block's yarn turns up at the block's own edge and waits on its own carrier; the lowest course drawn
  fades out instead of ending in the air.
- **Animation 5.** The feeder arms stand clear of the yarn. The zones shorten the stitches; no needle goes missing.
- **Animation 6.** 28 s instead of 22: the decreases are slower. At the edge the fabric hangs a little lower before the move, which
  is the yarn the move takes up.
- **Every transfer** (Animations 2, 3, 6, the bind-off): the back needles stand a quarter pitch to the side, not half.
- **Cameras.** Animations 1, 2, 6 and the bind-off stand a little further back or higher, so that a raised hook never leaves the
  top of the picture. Words that ran past a panel's edge are kept inside it.
- **Stripes.** A carrier that is not in use waits where its own last pass left it.
- **Kept as Eva tuned it, though a machine does it in two steps:** in Animation 2 the transfer needle stands raised while the yarn
  goes by over its stem. On a machine the transfer has its own cam system, after the yarn has gone by. The page says so.
- **Animation 7.** The program follows the machine's rules (`check-logic.mjs`): 40 needles, every other one empty on two beds, so that
  each loop has a needle to go to.

## How to pick this up

`node tools/knitting-machines-proto/check-geometry.mjs --3d` takes three to four hours of CPU for everything. On a fixed copy of the
tree, one process per animation, four at a time, it is done in about an hour. While working, use `--only` and `--window`.
