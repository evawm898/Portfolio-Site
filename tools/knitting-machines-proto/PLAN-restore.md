# /knitting-machines: the original 3D animations restored, then the page cut down (Eva, Dec 31)

Checkpoint file. A session that picks this up reads this first, then `git log origin/main -5 -- 'knitting-machines*'` and the open
PR on `claude/sharp-curie-7swj4r`.

**The hard rule: the 3D engine (`knitting-machines-3d.js`: needle, latch, held loops, knock-over, transfer spread, `relaxYarns`,
`knitRow`, `transferRig`, the carrier) is not rewritten, replaced or simplified. Fix paths, timing and clearances inside it.** If a
fix needs more than a local change: stop, WAITING ON EVA, with before/after frames.

## Status

| Item | State | Merge |
|---|---|---|
| 1a engine, figures and their code back to `a628aef` | done on the branch | |
| 1b cast-on, bind-off, plating, intarsia on the restored engine; clip player, solver and packed clips removed | done on the branch | |
| 1c front-bed corrections F1 to F14 as geometry fixes | open | |
| 1d comparison page on the deploy preview (never merged) | open | |
| 2 clipping and bunching to zero inside the restored engine | open | |
| 3 less text: 7,000 visible words or fewer without Notes, Sources, Glossary | open | |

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
