# /draper — the prep session

The checkpoint for the session of Dec 23, 2026: what has to be in place before the first real design. A fresh session reads
`PLAN.md`, then this from **NEXT**.

**NEXT:** item 4.

| # | Item | Status |
|---|---|---|
| 1 | Conventions, `docs/draper-conventions.md` | done |
| 2 | Privacy for `/draper`: the rule and its check | done |
| 3 | Seamly import against Valentina | done, four faults fixed |
| 4 | Pen: response, triple-tap, press and hold | |
| 5 | Projects, autosave, export and import | |
| 6 | Fixtures: two demos, five cards, placeholder measurements | |
| 7 | Operation vocabulary, `docs/draper-ops.md` | |

## 1. Conventions

Written. The example bodice now has the allowances the page asks for, and its centre back closes with hooks, not a zip.
A few lines were left open by the rules and are marked *(filled in)* there.

## 2. Privacy

`tools/draper/privacy.mjs`, run by the gate as V1 to V9. The page's own policy forbids any connection, so the example bodice is now a module the page
imports instead of a file it fetches.

## 3. Seamly import

Measured with `tools/draper/compare-valentina.mjs`: Valentina 0.7.52 over its own samples, 126 pieces. Two distances per piece: how far
Valentina's corners are from our line, and how far our line is from Valentina's.

| mm | Before | After |
|---|---|---|
| Valentina's corners from ours, median | 0.031 | 0.029 |
| ... worst | 178.0 | 178.0, a Valentina bug sample; next is 1.56 |
| ... pieces over 0.2 | 12 | 3 |
| Our line from Valentina's, median | 0.074 | 0.070 |
| ... pieces over 0.2 | 33 | 20 |
| ... pieces over 1 | 24 | 17 |

The 30 of 126 reported in session 1 are these 33, by a slightly stricter measure.

**Four faults were ours, and are fixed** (gate S16 to S19):

| Fault | Pieces | Off by |
|---|---|---|
| A curve cut at its very end. Valentina keeps the cut 1 mm in | 8, all from one trouser draft or its copy | 0.8 to 1.1 mm |
| Two drafts in one file using the same point names. "Line_A_B" has to mean the line that was drawn | 1 jacket | 222 mm |
| A path of Bezier curves whose handles do not line up at a joint. Valentina straightens them | 1 | 1.8 mm |
| Two lines crossing just before their corner. The tiny loop was left in | 2 | 2.9 mm |

**What is left is not the reader's:**

| Cause | Pieces | Off by |
|---|---|---|
| Valentina drops the tip of a corner where a curve arrives almost level with the next line | 12 | 0.3 to 3.1 mm |
| Valentina cuts away part of a piece whose darts are drawn as slits from the edge, or whose outline crosses itself | 4 | 15 mm to all of it |
| Valentina halves a curve in the wrong place (its own bug samples 626 and 627) | 2 | 129 and 429 mm |
| Valentina keeps a 2.5 mm tail past a corner that is trimmed here | 1 | 1.6 mm |
| Valentina's right-angle tool searches in steps and stops a little off | 1 | 0.3 mm |

## Decisions for Eva

1. **Import: keep the drafted outline where Valentina shortens it?** It is kept now. The alternative is to copy Valentina's clean-up, which would
   lose up to 3 mm at those corners and would remove darts drawn as slits.

## Log

- **Dec 23** Items 1 to 3.
