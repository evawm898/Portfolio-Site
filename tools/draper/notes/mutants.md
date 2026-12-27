# The negative control for the Node checks (tools/draper/verify-mega.mjs)

Written Dec 26. Every number here is from a run on that day.

## What there is

- `node tools/draper/verify-mega.mjs` runs every check file in `tools/draper/checks/`. 644 passed, 0 failed.
- `node tools/draper/verify-mega.mjs --negative-control` runs every mutant in `tools/draper/mutants/`. 566 of 566 caught, about 3 minutes.
- `--only=<name,name>` keeps to those check files. `--mutant=<id,id>` runs only those mutants; the run then says it is a subset.

A mutant is one edit of one file: `{ id, file, from, to, breaks, mayAlso, why }`. For each mutant the harness copies `draper/` to
a new temporary folder (with `draper.js`, `draper.css` and `draper.html` beside it), makes the edit there, and runs the check file
against the copy in a child process. A mutant is caught when the edit applied, every check in `breaks` went red, and nothing went
red outside `breaks` and `mayAlso`. A check file that throws counts only as "<file> ran to its end" going red, so a mutant that
only makes the file throw is not caught.

Before any mutant runs, the harness refuses the whole run if an anchor (`from`) does not occur exactly once in its file, if a name
in `breaks` or `mayAlso` matches no check of the unmutated run, if an id is used twice, or if `--mutant` names an id that is not
there. A check file with no mutant file is listed as "no mutants yet".

A mutant may name `file: '../draper.css'` (or `../draper.js`, `../draper.html`). A check that reads source reads it from `SRC`
(the copy), not from the repository, so that a mutant of that source reaches it.

## Mutants per check file

| check file | checks | mutants | files mutated |
|---|---|---|---|
| blocks | 93 | 46 | blocks.js |
| body | 31 | 35 | body.js, styleline.js |
| capture | 28 | 39 | capture.js, page-capture.js |
| claude | 16 | 18 | claude.js, steps.js |
| drape | 40 | 7 | drape.js |
| fit | 40 | 36 | fit.js, project.js |
| instruct | 46 | 60 | instruct.js, derive.js, print-text.js |
| labels | 7 | 11 | rules.js, page-review.js, ../draper.css |
| make | 31 | 33 | make.js, steps.js, print.js |
| nest | 30 | 29 | nest.js |
| note | 13 | 15 | make.js, project.js, reference.js |
| reference | 43 | 43 | reference.js |
| rules | 68 | 67 | rules.js |
| storage | 22 | 23 | guard.js |
| toile | 48 | 52 | toile.js |
| trace | 42 | 42 | trace.js |
| polish | 46 | 10 | ops.js, make.js, print.js (written by another session) |

drape takes about a minute a run, so it has seven mutants: the arm not cleared, the shallower depth, the back given the front
depth, a scan's depths ignored, the armless sleeve not said, and two for the scale and the live/still limit.

## Checks that were blind, and what was done

Each of these let a mutant through. The check was strengthened with a value worked out in the check file; none was loosened.

- claude Q5: did not look at references with pictures. It now adds two (one with text, one picture only) and asserts the two lines
  and that no image data is in the text.
- claude Q6: the reference names were the same as piece names, so a dropped reference list passed. It now requires each
  reference's own line.
- storage S4: a floor in place of a rounding passed. Added 3 days 13 hours, which is "3 days ago".
- make A11: the places of the match points were not checked. Now: the middle one at the armhole's length, and each place on the
  cap in the cap/armhole proportion.
- make A15: the refusal's text was not checked. Now the cap height is in it.
- make A35: match-point ids were checked only on a pattern with none before. Added a run with one already there.
- nest L3: the gap could be removed. Added a 2 cm gap case with the length it gives.
- nest L27: two clauses added (a cloth too narrow offers no seam fix; the order of the fixes on the 90 × 80 cloth).
- nest L11: threw when the count of backs was wrong. It now goes red.
- trace R16: a tap off the grid by 5 mm was not tried. Added.
- trace R22: the arc's end tangents were not checked. Added: square to the diameter.
- fit Y33: did not require the step that moves the back neck point. Added.
- instruct I22: every rejection passed for one shared reason. Each case now has its own cause and its own text.
- instruct I41: "cut 2 as a mirrored pair" for the back was not checked. Added.
- toile W34: the fold edge and an edge that is already wider were not tried. Added both.
- toile W43: the third option of the choice was not checked. Added.
- note NT9: threw when the draft's notes were ignored. It now goes red.
- rules U7: threw when the error had no steps or the seam no notches. It now goes red.
- drape P3: nothing held `marks.dims` to the deeper of front and back. Added: 88 × 0.27 × 0.58 cm at the bust.
- body BD1: nothing held that the PLACEHOLDER body's own values are listed as placeholder. Added, for the bust.
- drape P8: no scale value on a round number was tried. Added `scaleTop(10) === 10`.

## Claims that were wrong, and were corrected

Where a mutant made other checks red too, and the red was a true consequence, the check was added to `breaks` or `mayAlso`
(for example a rule threshold that also changes Demo A's list of warnings, U3). Mutants that only made a check file throw were
replaced.

## Not covered

Checks that no mutant names in `breaks` (they may still go red beside others):

- blocks: K1, K30, K40, K41 (knit), K42 (knit), K47. The order of pieces in a set changes nothing a check reads.
- body: BD16, BD18, BD20, BD23, BD24, BD25, BD27, BD29, BD30, BD31. Also: "the mesh is closed" in BD9, and `hit` taking the
  nearest crossing, have no mutant.
- capture: Q30, Q34.
- drape: 34 of its 40 checks. It has seven mutants because a run takes about a minute.
- fit: Y10, Y26, Y29, Y34, Y36. The clause in project.js that finds a new break on rebase is not claimed (lostSeams covers the
  cases tried).
- instruct: I17, I19, I20, I31.
- labels: L3.
- make: A25, A30 to A34.
- nest: L22, L24, L31. For L31 two guards say the same thing, so removing either changes nothing.
- note: NT3, NT12.
- reference: W1, W3, W4, W5, W8, W20, W50, W61. For W8 the review's own fix puts a missing match point back on a gathered seam,
  so a draft that adds only one still ends with two. "An overlay asks how it is built" (in W34) and "a knit has no cap-ease
  call" (in W54) have no mutant of their own: the edits tried made the check file throw.
- rules: U6, U13, U45, U66, U68. `stiff_drape` and `stiff_bend` are not told apart (the stiff card passes both); the mutant makes
  no cloth stiff. `bias_stretch` and `recovery` have no mutant. Block A has no hip measurement, so "the waist is held against the
  bust when there is a neck" cannot be told from "against the hip".
- storage: S7, S19.
- toile: W1, W23, W29, W31, W33, W36, W38. `decide` has no check with irreplaceable cloth and exactly one risk. `choose` with an
  unknown method: rules.js `answer` refuses it first, so the guard in toile.js cannot be told apart.
- trace: R7 to R10, R12, R24, R38, R41.
- claude: leaving the project notes out of the text has no mutant. The word the check looks for is also in the pattern's notes.
- polish: its mutants were written by another session; 26 of its checks are named by none of them.

Other limits:

- labels L6 and L7 read page-review.js and draper.css; both have mutants (through `SRC`). draper.js and draper.html are copied
  but have no mutant.
- The browser checks (verify-draper.mjs, verify-sim-page.mjs) are not part of this control.
- With `--only`, the anchors and names of the other check files' mutants are not verified.
- The mutant files were generated from short scripts that were not kept; edit the `.mjs` files directly.

No mutant showed a bug in a module.
