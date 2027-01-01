# /knitting-machines: the original 3D animations restored, then the page cut down (Eva, Dec 31)

Checkpoint file. A session that picks this up reads this first, then `git log origin/main -5 -- 'knitting-machines*'` and the open
PR on `claude/sharp-curie-7swj4r`.

**The hard rule: the 3D engine (`knitting-machines-3d.js`: needle, latch, held loops, knock-over, transfer spread, `relaxYarns`,
`knitRow`, `transferRig`, the carrier) is not rewritten, replaced or simplified. Fix paths, timing and clearances inside it.** If a
fix needs more than a local change: stop, WAITING ON EVA, with before/after frames.

## Status

| Item | State | Merge |
|---|---|---|
| 1a engine, figures and their code back to `a628aef` | done | #731, `1f26a81` |
| 1b cast-on, bind-off, plating, intarsia on the restored engine; clip player, solver and packed clips removed | done | #731, `1f26a81` |
| 1c front-bed corrections F1 to F14 as geometry fixes | done, F2 left (see below) | #731, `1f26a81` |
| 1d comparison page on the deploy preview (never merged) | done; the preview of `f876949` still has it | #731 |
| 2 clipping and bunching to zero inside the restored engine | done: zero, everything measured again at the end | #731, `1f26a81` |
| 3 less text: 7,000 visible words or fewer without Notes, Sources, Glossary | claimed: this pull request | PR 2 |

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
- **The bind-off's fabric view.** The chain is one yarn from its first loop to its last (`row.chain`); each bound-off loop lies along
  the edge instead of a row too low; the lower side of the loop that moved over hangs under the stitch knitted through it (`p.hang`);
  the yarn to the carrier grows out of the last loop and goes back into the next one (`row.lead`).
- **Cameras.** Animations 1, 2, 6 and the bind-off stand a little further back or higher, so that a raised hook never leaves the
  top of the picture. Words that ran past a panel's edge are kept inside it.
- **Stripes.** A carrier that is not in use waits where its own last pass left it.
- **Kept as Eva tuned it, though a machine does it in two steps:** in Animation 2 the transfer needle stands raised while the yarn
  goes by over its stem. On a machine the transfer has its own cam system, after the yarn has gone by. The page says so.
- **Animation 7.** The program follows the machine's rules (`check-logic.mjs`): 40 needles, every other one empty on two beds, so that
  each loop has a needle to go to.

## Results

- **3D clipping:** every animation reads 0. The last full sweep ran on the tree of phase 3, whose engine is the same; Animation 7 was
  measured again after its close-up moved.
- **Words in the 3D views:** 0. 619 labels lie over some part of a drawing at some moment; that is told, not counted (`--strict`).
- **Flat drawings:** 0. The page's own floating bar and "back to top" button are hidden while they are measured.
- **Logic:** 0 in 14 animations and 73 notation panels. **Planted faults:** 24 of 24 found in the geometry, 22 of 22 in the logic.
- **Fresh-eyes test.** Four rounds, each with an AI agent given only key frames, captions hidden; no person has done it. Round 1: could
  often not say why. Round 2: bed, moment and reason for every transfer except Animation 7. Round 3, Animation 7 alone with more
  frames: the moment yes, the bed and the reason partly. Cause: the close-up was centred on the middle of the carriage, and the part
  that transfers runs four needles ahead of it, so the loop that moved was at the picture's edge or outside it. The close-up now
  follows the needle that transfers, and the label on the carriage names the two beds and the reason. Round 4, Animation 7 again:
  the bed and the reason for every transfer shown, and "none" where nothing moves. It still found racking hard to see in stills.

## Phase 3: the text

Nineteen sections became fourteen: bed order went into notation, the yarn path into the carrier, shaping and floats into start and
finish, the examples and the spec reader into the comparison. Each section opens with its drawing; prose under a drawing is at most
about 80 words; the rest is one closed "More detail" block a section or a note. Words, tags stripped, drawing labels not counted:

| Section | Before | After, seen | After, folded |
|---|---|---|---|
| Opening | 364 | 216 | 0 |
| Vocabulary | 167 | 107 | 20 |
| The needle | 592 | 331 | 116 |
| Knit, tuck, miss, transfer | 853 | 245 | 165 |
| Notation (with bed order) | 959 | 495 | 48 |
| Yarn to the hook (with the yarn path) | 513 | 147 | 51 |
| Circular | 605 | 145 | 115 |
| Two beds | 673 | 178 | 112 |
| Four beds | 1,904 | 241 | 365 |
| Which machine for what (with examples, spec) | 643 | 390 | 192 |
| Start, widen, finish (with shaping, floats) | 1,295 | 453 | 121 |
| Colour | 817 | 221 | 34 |
| What goes wrong | 547 | 280 | 31 |
| Warp knitting | 1,241 | 364 | 343 |
| **All** | **11,173** | **3,813** | **1,713** |

With the labels in the drawings a reader meets about 5,500 words. `verify-page.mjs` (`reading`) holds all of this.

## How to pick this up

`node tools/knitting-machines-proto/check-geometry.mjs --3d` takes three to four hours of CPU for everything. On a fixed copy of the
tree, one process per animation, four at a time, it is done in about an hour. While working, use `--only` and `--window`.
