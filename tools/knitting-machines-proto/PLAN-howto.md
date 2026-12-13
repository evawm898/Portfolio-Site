# /knitting-machines how-to layer — backlog checkpoint

Eva's backlog of Dec 12 (items A–G). Each item gets one PR. An item is done when it is green on the palette gate, the
Netlify deploy preview and an extended `verify-page.mjs`, and has been squash-merged by Claude. A run that stops resumes
here: take the first item that is not `done`, read its notes, and check out its branch if one is listed.

Rules from Eva:
- Redraw everything as original SVG/3D using the page's own needle and fabric components. Copy no MIT drawings or photos.
- Use generic notation on the page. Shima/Stoll code numbers (1/2/11/12/116, R9, L13 …) go only in Notes.
- C: verify every mechanism against two sources, or cut it.
- End each report with one ball-holder line. End the whole backlog with DONE and the list of merge shas.

## Status

| item | what | status | branch / PR | merge sha |
|---|---|---|---|---|
| — | Animation 2 fix (#605) | done | — | 159d35b |
| A | One stitch, three ways to write it (+ interactive 8×6 chart) | claimed | claude/knitting-howto-A-notation | |
| B | Which bed, in what order | todo | | |
| C | Starting and finishing (cast-on / bind-off in 3D) | todo | | |
| D | Increases and floats, shown | todo | | |
| E | Colour on a flat machine | todo | | |
| F | What goes wrong | todo | | |
| G | Final pass (fresh eyes, sticky index, glossary, sources, report) | todo | | |

## Placement

New numbered sections, renumbering the rest. Section ids stay as they are, so the links still work.
- A is §04, `#notation`, right after §03 (actions).
- B is §05, `#bed-order`, right after A. It links forward to the tube in §two-bed and the layers in §four-bed.
- C–F form a "making things" run after `#side-by-side`: `#start-finish`, `#shaping-floats`, `#colour`, `#faults`.
- D replaces the widening bullet in §two-bed ("Shaping on two beds") with a link.

## Model used by A (and reused by B, D, E)

`knitting-machines-howto.js` does three things:
- a chart → needle-state simulator;
- a pass-notation drawer in the §07 `unlockSvg` style: back needles in the top row, front needles in the bottom row,
  knit is the same "u" bump, tuck is a V, miss is a straight yarn between the beds, transfer and move are arrows;
- a 2D loop-structure swatch: per-loop pieces, over/under from the jersey z-rule, flipped for back-bed loops.

Chart cell semantics follow the MIT guide's note that transfer and move instructions knit once and then transfer:
- K front knit, P back knit, T tuck, M miss;
- X knit, then transfer to the other bed;
- ← / → knit, then move one needle (transfer across, rack, transfer back).

A knit on a needle whose loop sits on the other bed first gets an automatic transfer, shown as its own pass. This is
the default "link process" behaviour of codes 1/2.

## Sources in hand
- MIT CBA, "Introduction to Machine Knitting" (akaspar.pages.cba.mit.edu/machine-knitting/), plus casting / jacquard
  / patterning pages. Already page source n-?.
- Narayanan et al., AutoKnit, SIGGRAPH 2018, supplementary glossary (definitions only, figures not used).
- Research notes (session scratch, summarised here as each item lands).
