# /draper — the prep session

The checkpoint for the session of Dec 23, 2026: what has to be in place before the first real design. A fresh session reads
`PLAN.md`, then this from **NEXT**.

**NEXT:** the session is finished. The next one drafts Demo B or Demo A, and starts with the operations it needs (`docs/draper-ops.md`, "still to be made").

| # | Item | Status |
|---|---|---|
| 1 | Conventions, `docs/draper-conventions.md` | done |
| 2 | Privacy for `/draper`: the rule and its check | done |
| 3 | Seamly import against Valentina | done, four faults fixed |
| 4 | Pen: response, triple-tap, press and hold | done in Chromium; needs Eva's Duo |
| 5 | Projects, autosave, export and import | done |
| 6 | Fixtures: two demos, five cards, placeholder measurements | done, `tools/draper/demos/` |
| 7 | Operation vocabulary, `docs/draper-ops.md` | first draft done, and it runs |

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

## 4. The pen

**What was losing strokes**, found by reading the code. Each has a check (H, in `checks-hands.mjs`):

| Fault | Now |
|---|---|
| If the end of one stroke never arrived (the phone turned or folded, another app came up), every later stroke was ignored | A new stroke always starts. A lost one is put back |
| iOS can take a pencil stroke for handwriting. The page stopped that at the start of a touch, not while it moved | Stopped in both places |
| A tap held longer than 0.45 s was dropped | A pencil tap has no time limit |
| A tap that slid 3 px moved the point | Under 0.22 s and 6 px it is a tap |
| Every pen report changed the pattern, walked the seams and redrew, up to 240 times a second | Once per drawn frame, for the newest report. 4 ms with the processor held to a sixth |
| A stroke could start while a number was being typed, with the keyboard open | The field is closed first |

"Rotations take a moment to be recognized" could mean turning a curve handle or turning the phone, so both changed: a handle follows from the first
pixel, and the drawing takes its new size within two frames of a turn.

**New.** Three taps delete what the first landed on: a corner, a dart (from its point or either corner of its mouth), a curve handle or a joint
in a curve. The bar says what happened and what broke, and stays until the next change. Holding a corner for 350 ms closes a ring round it; a drag then pulls
a handle out of the edge nearest to the way the pencil goes. The mouse does what the pencil does.

**The pencil no longer pans.** Panning and zooming are for fingers. Both can tap to select or to answer a form.

**Not tested:** Safari, and a real Pencil. The checks use Chromium's pen and touch events. Predicted and coalesced events do not help here:
a dragged point only needs the newest place.

## 5. Projects

- `draper/project.js` is the format, `draper/steps.js` the steps and their text, `draper/store.js` what the device keeps (IndexedDB, `draper`),
  `draper/page-project.js` the panel.
- **What is stored is the block and the steps, never the finished pattern.** The pattern is worked out each time, so it cannot disagree with its history.
- Every change is a step, the pencil's too, and is written to the device at once. Undo survives a reload.
- "Correct the block" puts the block on the table. Finishing makes it the next version, keeps the old one, and does the steps of **every** design on that
  block again. A step the new block leaves nothing to work on stays in the list, marked, and the rest go on.
- A pasted pattern is a step too (`replace`). Nothing of the block comes through it, and the page says so.
- A picture is kept at 2000 px or less, drawn afresh, so the place and time stored in a photo are left behind.
- Patterns the page kept before are moved into projects on the first visit.
- Gate, J1 to J29: made, edited, reloaded, exported, wiped off the device, read back: identical, and exported again the same file to the byte.

**Limits.** Safari can clear a site that has not been opened for a week; the page says so and says whether the last file is up to date. The same project open in two
tabs: the last one to change wins. The share sheet itself was not tested, only the file it is given.

## 6. Fixtures

`node tools/draper/make-demos.mjs` writes them. Both demos also open from the page, under file. Demo A cannot be drafted yet: it needs a sleeve, a cuff and a peplum,
and there is no operation that makes a new piece.

## 7. Operations

The gate holds `docs/draper-ops.md` to the code, and runs its 35 example steps on Demo B. Made for it: `gather` (a ratio that stays with the seam),
`match-point` (numbered, on both sides, printed with its number), `add-point`.

**What the conventions ask for and the tools cannot do yet:** lengthen/shorten lines, drill holes at dart points on paper, the knit stretch flag inside a pattern (it is on the
fabric card in a project).

## Decisions for Eva

1. **Import: keep the drafted outline where Valentina shortens it?** It is kept now. The alternative is to copy Valentina's clean-up, which would
   lose up to 3 mm at those corners and would remove darts drawn as slits.
2. **The lines marked *(filled in)* in `docs/draper-conventions.md`**: allowances on waist and yoke seams, and when a knit is flagged (22.2 % stretch).
3. **The pencil no longer pans**, so that a missed point does not move the drawing. Fingers do.
4. **A finger can still tap to select or answer a form.** Only moving, pulling and deleting are the pencil's alone.

## Log

- **Dec 23** Items 1 to 3, PR #694. Items 4 to 7, the second PR.
