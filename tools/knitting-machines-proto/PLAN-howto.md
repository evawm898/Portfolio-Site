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

## G: final pass (Dec 13)

- Fresh-eyes test: a no-context reviewer described 29 screenshots of A–E with all prose hidden. Mismatches it found
  and how each was settled:
  - §13: the animated view showed needle 5 still holding its loop after the rack had emptied it, and the split never
    landed on needle 6. Fixed: each needle shows its before state until the yarn or loop reaches it.
  - §13: the kickback notation was "a tangle". Redrawn in three lanes that never cross.
  - §13: the split column's fabric sat higher than the others. Fixed: the columns share rows (subgrid).
  - §04 and §12: a racked back bed clipped the box edge or crowded the B label. Fixed: wider margins.
  - §04: the ring sat on the unused back needle too. Fixed: only the bed the needle works on.
  - §12 cast-on: the finished course looked like eight separate rings. The connecting yarn was hidden under the
    edge; the camera now looks over it.
  - §12 bind-off: chain loops hung from emptied needles in the face-on fabric. Fixed in liveFabric (a landed loop
    takes the depth of the receiving needle's own loop); the other face-on fabrics are unchanged (pixel diff).
  - §12: a stray dot under the fabric captions. Removed.
  - §14: the intarsia runs touched, reading as one yarn changing colour. Gap added.
  - Not changed (by design, said in the prose, or caused by the hidden prose): the generic chart symbols differ
    from hand-knitting charts (the page has a legend); dashed = behind (the jacquard face shows the floats dashed);
    the tube's join at the edges (said in the text); the blank areas (hidden prose).
- Second fresh-eyes pass (a new reviewer, the fixed frames of §04, §12, §13 and §14). Settled:
  - §12 cast-on: the zigzag between raised hooks touched the empty needles' hooks. Now it passes them as a float
    does, on the gap side, clear of the hook.
  - §12 cast-on: the yarn end stopped short of the gripper's jaws. It now starts between them.
  - §12 cast-on, pass 3: the held course started as a free end and the new yarn ran to the gripper. The held course's
    end now runs back to the gripper.
  - §12 bind-off: the label said "moves onto needle 5" while the loop was still on needle 4. Now "loop 4: to the
    back bed, then onto needle 5".
  - §12 bind-off fabric: a cut yarn end stuck out beside the newest loop. The yarn now runs on, up to the carrier.
  - §12 bind-off: the "back bed" label sat on a hook. Moved.
  - §13 kickback: the lane over the needle read as a knot. Redrawn below the needle line: past the needle, back,
    knit, down, past it again (one crossing, as the yarn really makes), with an arrow.
  - §14 intarsia: the course yarn changed colour mid-strand at the boundary. Each yarn now turns up to the next
    course on its own side (Spencer p. 103); the join is not drawn, as the carrier plan's caption says.
  - Not changed: the static bind-off notation panels (the page says "One stitch of the chain, in the notation");
    the split pass drawing B5 already holding (a knit pass shows the state after it, the page's convention); the
    §04 move left/right fabric keeping five loops (the prose says decrease plus eyelet); the transfer rig's loop
    legs going down the gap behind the front plate (that is where the fabric hangs); the ∩ on an empty needle (a
    knit on an empty needle catches the yarn as a tuck does, said in §12); a small tube seam where the lit loop
    meets the dark yarn.
- Sticky section index and a full hero list; verify-page checks both.
- Glossary: one "increase" (was two); stitch chart, purl, rib, links-links, tubular knitting added; knot catcher made
  consistent with §15. Sources: every reference cited in notes n-89 to n-128 is in the list.
