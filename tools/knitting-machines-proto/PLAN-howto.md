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
| A | One stitch, three ways to write it (+ interactive 8×6 chart) | done | #607 | 0acc1a5 |
| B | Which bed, in what order | done | #608 | d44ea7b |
| C | Starting and finishing (cast-on / bind-off in 3D) | done | #610 | 79aea56 |
| D | Increases and floats, shown | done | #611 | d6ba7a2 |
| E | Colour on a flat machine | done | #612 | 0a7ed5c |
| F | What goes wrong | done | #613 | abbc19a |
| G | Final pass (fresh eyes, sticky index, glossary, sources, report) | claimed | claude/knitting-howto-G-final | |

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

## Research (in `research/`, one file per item group; every claim has a source, a URL, a short quote and a status)

- `AB-notation-structures.md`: chart reading, needle notation, move = transfer/rack/transfer, purl, jersey, rib, tube,
  links-links, interlock. Nearly all CONFIRMED. "The moved stitch leans" is UNSUPPORTED, so don't write it.
- `C-start-finish.md`: holding hook / gripper and cutter, alternate-needle tuck cast-on, zigzag then tube, comb
  and presser, bind-off chain, waste yarn and draw thread.
  - CUT (UNSUPPORTED): knitting the last loop several times as a "tag" before dropping it; waste rows unravelled
    after linking.
  - SINGLE (say "one maker"): exact counts (1 zigzag + 2 tubular, Kniterate; 1 net row + 1 tubular, Stoll); kickback hem.
  - Stoll's "cast-off" means pressing off, not binding off.
- `DEF-incr-colour-faults.md`:
  - D: tuck increase hole and split no-hole are CONFIRMED. Kickback as a carrier reversal is CONFIRMED; "knits the new
    needle in the opposite direction" is SINGLE (MIT). Which side the float lies on for a front vs back miss is
    SINGLE: MIT says the codes move the stitches to the opposite bed first, choosing the float's side (found by the
    D citation check; the research file had missed it). Shown, attributed to MIT.
  - E: stripes, intarsia, jacquard backs and plating are CONFIRMED. "Carriers never cross" is only implied. "Floats up the
    edge" has no source; use edge loops instead (SINGLE).
  - F: all six CONFIRMED. Stacked-loop limits differ (MIT 2/3/>3; Spencer up to 4 successive tucks): show both.
    The F citation check cut three phrasings: "with no take-down no new stitch forms" (now Spencer's riding-up on the
    latches); "a knot detector before the carrier" (now: the knot sensor is at the top yarn control / top tension);
    "the software refuses two carriers on one rail" (now: it warns and can relocate a carrier).
- Caveats: support.kniterate.com refuses automated fetches, so check its "(snippet)" quotes in a browser first or
  avoid them. Cite Spencer by book and page only.

## Sources in hand
- MIT CBA, "Introduction to Machine Knitting" (akaspar.pages.cba.mit.edu/machine-knitting/), plus casting / jacquard
  / patterning pages (page source; notes n-1, n-2 …).
- Narayanan et al., AutoKnit, SIGGRAPH 2018, supplementary glossary (definitions only, figures not used).
- Research notes (session scratch, summarised here as each item lands).
