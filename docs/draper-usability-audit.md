# /draper — usability audit and a redesign proposal

Dec 31, 2026. Written after Eva's phone test (iPhone Duo, Safari, Apple Pencil): the tool works, the drape and the pen gestures are
good, but it is hard to understand. It is not clear what does what, there are too many tabs to click through, and Demo A could not be
found.

This document has three parts: task walkthroughs with tap counts, a score against usability heuristics with findings by severity, and
a redesign proposal that exists as a clickable prototype at **`/draper-next`**. The current tool at `/draper` is unchanged by the
prototype.

**How the numbers were got.** Every walkthrough was done on the real page in Chromium at the Duo's two sizes, 382 × 618 (folded) and
626 × 890 (unfolded), with pen and touch events, by `node tools/draper/audit-walk.mjs`. Each task checks that it really happened (the
demo is open, the seam walks, the file came down). A tap is a tap; a swipe is counted only when the thing to tap is off screen, one for
every 0.8 of the scroller's size. Nothing here was measured in Safari or with a real Pencil, and no person other than the script used
the prototype. The points where a first-time user would not know what to do are my reading of the screens, checked against what Eva
reported; they are marked "stuck".

## 1. Task walkthroughs on the current tool

The page opens on the bodice with the "check" tab showing.

| Task | Folded: taps + swipes | Unfolded: taps + swipes | What happens |
|---|---|---|---|
| Open Demo A | 2 + 1 | 2 + 0 | **Does not open the design.** See below. |
| Open Demo B | 2 + 1 | 2 + 0 | The same: the block only, no flutter sleeve. |
| Find a seam that does not match and fix it | 3 + 1 | 3 + 0 | Works. Crosses two tabs. |
| Transfer a dart | 3 + 0 | 3 + 0 | Works. |
| Add a point and delete it | 5 + 0 | 5 + 0 | Works (two taps, three taps). |
| Run the drape | 2 + 3 | 2 + 1 | Works. "drape" is the last of 18 tabs. |
| Export the project | 2 + 1 | 2 + 0 | Works. |
| Print | 2 + 2 | 2 + 1 | Works. |

The counts are low. That is the first finding: **the tool is not slow to use once you know where things are. The cost is in finding
them**, and a tap count does not show that. Task by task:

**Open Demo A / Demo B.** The path is the "file" tab, then "load demo A". Stuck points:

1. "file" is the sixth of 18 tabs and nothing on the first screen says demos exist.
2. On the folded phone the panel shows 214 px of the file tab's 852. The button is below the fold, under a name field and a paragraph
   about file types.
3. **The button opens only the block: 2 pieces, 0 steps.** Demo A's 12 pieces (sleeves, cuffs, peplum, lace) are made by 34 steps that
   live in a text file in the repository, `tools/draper/demos/demo-a-steps.txt`. To get the design a user has to paste that text under
   "project", "Steps", 2,665 px down a 3,108 px panel. The file is not on the page. So Demo A as a design cannot be opened from the
   phone at all. This is the most likely reason it "could not be found": what opened did not look like Demo A.

**Find a seam that does not match and fix it.** While a corner is dragged the status line says which seam is out and by how much, and
the two edges are dashed in plum. That part is good. After the drag:

1. The status line says "! 1 of 3 seams do not match." It does not say what to do, and the next tap anywhere replaces it.
2. The dashed edges cannot be tapped to fix anything. Tapping one selects the edge and shows its length.
3. The fix is: "check" tab, tap the seam's row to open it, "true it". That button jumps to the "change" tab with a form filled in, and
   "apply" there does it. A first-time user has no reason to guess "true it" lives inside a row that must be opened first.
4. Tapping an edge on the drawing never shows which edge it is sewn to. The partner lights up only when the row is opened in the list.

**Transfer a dart.** "change" tab, tap the drawing where the dart should go, "apply". "Move a dart" happens to be the operation the tab
opens on. Stuck points: the tab is called "change", and the operation is one of 11 in a drop-down; any other operation costs two more
taps and reading the list. Nothing near the dart itself offers to move it.

**Add a point and delete it.** Two taps on an edge, three taps on a corner. **Nothing on screen says either gesture exists.** The only
description is the canvas's label for screen readers. The same is true of press-hold-drag for curve handles, though there the closing
ring shows that something is happening once a hold has started.

**Run the drape.** "drape" is tab 18 of 18. The strip shows 6 tabs folded and 10 unfolded, with no sign that it scrolls except a cut-off
letter at the edge. Three swipes folded.

**Export the project.** "project" tab, "save a project file" (below the fold when folded). Stuck point: the "file" tab has "save a
file", which saves the pattern without the project. Two saves with near-identical names in two tabs.

**Print.** "print" tab, "make the PDF", below the fold. There are two more "make the PDF" buttons, under "sew" (the instructions) and
"toile".

## 2. Heuristics

Scores are 1 (poor) to 5 (good), for the current tool. The right-hand column is what the prototype does about it; those are design
intentions, not test results.

| Heuristic | Score | Evidence in the current tool | In the prototype |
|---|---|---|---|
| Visibility of system status | 3 | Good while dragging (live seam mismatch, plum dashes, the hold ring, the undo bar, "0 errors"). Poor at rest: one status line that the next tap overwrites; no sign of where in the work you are; whether the pattern has been draped, or is ready to print, is found only by opening those tabs. | A status strip that always says the next thing to do, and a rail whose six steps each show "ok", "? n" or "! n". |
| Recognition rather than recall | 2 | 18 tabs with one-word names ("new", "order", "sew", "claude", "check" beside "review"). 164 controls across them. The fix for a seam, the demos and both exports have to be remembered, not seen. Operations are picked from a list by name, not offered on the thing they act on. | Six steps in the order of the work. The panel shows what can be done with whatever is selected. |
| Consistency | 2 | Two saves and three PDF buttons with the same words. "check" and "review" both check. A tab tapped twice closes the panel, with no cue. "true it" changes tab. Some actions are forms with "apply", some are immediate. | One save and one pattern PDF, on the last step. A tap on a step only goes to it. |
| Error prevention | 4 | Strong, and worth keeping: hard errors hold the PDF with reasons, every delete has an undo bar, operations preview before "apply", finger and pencil cannot do each other's work, a resting palm is ignored. The gap: loading a demo gives no warning that it is only the block. | Kept as it is. Demos open as the drafted design. |
| Discoverability of gestures | 1 | Four pencil gestures (drag, hold-drag, double tap, triple tap) and none is written anywhere a sighted user can see. | A hint the first time each gesture matters, "?" labels on the drawing, and a gesture sheet. |

## 3. Findings by severity

Severity: 4 blocks a task, 3 major (a first-time user is likely to give up or need help), 2 moderate, 1 minor.

| # | Sev | Finding | Proposed fix | In the prototype |
|---|---|---|---|---|
| F1 | 4 | A demo opens as its bare block. The drafted design needs a step file that is not on the page. | Demos open as the drafted design. | Yes |
| F2 | 4 | 18 tabs in one scrolling strip (6 visible folded, 10 unfolded), in an order unrelated to the work: fabric is 16th, blocks 9th, drape 18th. | A rail of six steps in working order, all always on screen. | Yes |
| F3 | 3 | Nothing says what to do next. The one status line is overwritten by the next tap. | A persistent status strip in plain words; a tap does the thing. | Yes |
| F4 | 3 | No gesture is discoverable. | First-use hints, "?" labels, a gesture sheet. Each selected thing also says what a double or triple tap does. | Yes |
| F5 | 3 | Fixing a seam crosses two tabs and needs a row opened in a list. The dashed edges on the drawing lead nowhere. | Tap the strip or the edge: both sides light up with lengths, and "true the seam" is the first button. | Yes |
| F6 | 3 | Folded, the panel is 214 px tall. The demo, export and PDF buttons are all below the fold; "blocks" is 13 screens long, "sew" 16, "fabric" 12. | Short panels that follow the selection; steps that are not about the drawing get two thirds of the height. | Partly: Fabric and Block are summaries only |
| F7 | 2 | Operations sit in a drop-down of 11 under "change", away from the thing they act on. | Offer each operation on its target: a dart offers "move this dart", an edge offers "add a corner". | Yes, for 8 operations |
| F8 | 2 | Tapping the open tab again hides the panel. Easy to do by accident, nothing says how to get it back. | A tap on a step only selects it. | Yes |
| F9 | 2 | Two "save" buttons and three "make the PDF" buttons in five tabs. | One project file and one pattern PDF on the Cut step; other PDFs named for what they are. | Yes (toile and instruction PDFs are not in the prototype) |
| F10 | 2 | Tapping an edge on the drawing does not show what it is sewn to. | A sewn edge lights its partner and both carry their lengths. | Yes |
| F11 | 2 | No home: the tool opens on whatever was open last, and other projects are at the bottom of a 3,108 px panel. | A home screen: projects, demos, start from a block. | Yes |
| F12 | 1 | Folded, the title is cut to "Basic b…" by four toolbar buttons. | Fewer buttons in the bar. | Partly: "Demo A: lace…" still cuts |
| F13 | 1 | Tab names are jargon: "new" is new-from-reference, "order" is sewing order. | Step names from the work: Fabric, Block, Design, Check, Drape, Cut. | Yes |
| F14 | 1 | The status line and the undo bar cover the bottom of the drawing. | Keep the undo bar (it is temporary); move standing status off the drawing. | Yes |

What is already good and should not be lost: live feedback while dragging, the undo bar, previews before apply, hard errors holding the
PDF with reasons, the pencil and finger split, and the drape. None of the findings is about those.

## 4. The proposal, as a prototype

**Where:** `/draper-next`. A separate page; `/draper` is untouched. It is `noindex` and not linked from anywhere.

**What it is:** a different shell over the same parts. It uses the real pattern format, operations and steps, the real seam walk and
review rules, the real canvas and gestures, the real drape panel and the real tiled PDF. Only the layout around them is new
(`draper-next.html`, `draper-next.css`, `draper-next.js`).

**What it is not:** it saves nothing. A project of yours is read from this browser's store and opened as a copy; the store is never
written (checked: EX17). Fabric and Block are read-only summaries. Eight operations are wired to the panel (move a corner, pull a
handle, add a corner, delete a corner, straight or curve, move a dart, close a dart, true a seam, and the review's own fixes). It has
not been used on the phone.

### The same eight tasks on the prototype

Each task starts from the home screen; the one tap that opens a project is not counted for tasks 3 to 8, because the current tool
starts with a project already open.

| Task | Current, folded | Prototype, folded | Current, unfolded | Prototype, unfolded |
|---|---|---|---|---|
| Open Demo A | 2 + 1, block only | **1 + 0, the 12-piece design** | 2 + 0, block only | **1 + 0** |
| Open Demo B | 2 + 1, block only | **1 + 0, with the flutter sleeve** | 2 + 0, block only | **1 + 0** |
| Find and fix a seam | 3 + 1 | 2 + 0 | 3 + 0 | 2 + 0 |
| Transfer a dart | 3 + 0 | 4 + 0 | 3 + 0 | 4 + 0 |
| Add and delete a point | 5 + 0 | 5 + 0 | 5 + 0 | 5 + 0 |
| Run the drape | 2 + 3 | 2 + 0 | 2 + 1 | 2 + 0 |
| Export the project | 2 + 1 | 2 + 0 | 2 + 0 | 2 + 0 |
| Print | 2 + 2 | 2 + 0 | 2 + 1 | 2 + 0 |

Two honest notes on this table. Moving a dart costs one more tap in the prototype (tap the dart, "move this dart", tap the place,
"apply"), because it starts from the dart instead of from a tab that happens to open on that operation. And the tap counts were never
the problem: the gain the prototype is after is that each of these paths starts from something visible on the first screen.

**The cost.** The rail and the strip take 94 px. Folded, the drawing is 233 px tall instead of 305; unfolded, 406 instead of 463.

### Screens

Numbers on the pictures are explained under each pair. Folded on the left, unfolded on the right.

**The current tool, for comparison.**

<img src="img/draper-usability/now-folded-first.png" width="270" alt="The current tool, folded"> <img src="img/draper-usability/now-unfolded-first.png" width="440" alt="The current tool, unfolded">

1. The tab strip: 6 of 18 tabs show folded, 10 unfolded. 2. The status line, replaced by the next tap. 3. The error count.

<img src="img/draper-usability/now-folded-file.png" width="270" alt="The file tab, folded"> <img src="img/draper-usability/now-unfolded-file.png" width="440" alt="The file tab, unfolded">

1. The "file" tab. 2. The fold: folded, "load demo A" is below it.

**Home.**

<img src="img/draper-usability/next-folded-home.png" width="270" alt="Prototype home, folded"> <img src="img/draper-usability/next-unfolded-home.png" width="440" alt="Prototype home, unfolded">

1. Your projects, read from this browser (none in the test browser). 2. The demos, each one tap, opening as the drafted design.
3. Start from a block. 4. The note that this is a prototype and saves nothing.

**A project open.**

<img src="img/draper-usability/next-folded-open.png" width="270" alt="Prototype with Demo A open, folded"> <img src="img/draper-usability/next-unfolded-open.png" width="440" alt="Prototype with Demo A open, unfolded">

1. The rail: Fabric, Block, Design, Check, Drape, Cut, with the state of each under its name. 2. The status strip: what to do next;
a tap does it. 3. "? 14" under Check: 14 things worth a look, none that must be fixed. A thing that must be fixed shows as "! n" in a
solid box. The two are told apart by the mark and the box, not by colour alone. 4. A first-use hint; "got it" puts it away for good.
It lies over the bottom of the drawing and the pencil works through it. 5. The context panel. With nothing selected it lists the
pieces. 6. "?" turns labels on.

**Walking a seam that does not match.**

<img src="img/draper-usability/next-folded-walk.png" width="270" alt="Prototype walking a seam, folded"> <img src="img/draper-usability/next-unfolded-walk.png" width="440" alt="Prototype walking a seam, unfolded">

The strip said "1 seam doesn't match: tap to walk it", and it was tapped. 1 and 2. Both sides of the seam are lit, each with its
length written on it; the second also says what it is out by. 3. The panel says the same in a sentence, with "Does not match".
4. The fix is the first button. 5. The hint for seam walking. A tap on any sewn edge does the same for its seam.

**Moving a dart.**

<img src="img/draper-usability/next-folded-dart-place.png" width="270" alt="Prototype moving a dart, folded"> <img src="img/draper-usability/next-unfolded-dart-place.png" width="440" alt="Prototype moving a dart, unfolded">

The dart point was tapped, then "move this dart". 1. A tap on the piece sets the new place; the dashed outline is the piece
afterwards. 2. The panel says where the dart will open and whether every seam still matches. 3. Nothing changes until "apply".

**Check.**

<img src="img/draper-usability/next-folded-check.png" width="270" alt="Prototype Check step, folded"> <img src="img/draper-usability/next-unfolded-check.png" width="440" alt="Prototype Check step, unfolded">

1. Every seam with its state; a tap walks it on the drawing. Below the seams are the review's items in three groups: "Blocks export",
"Check" and "Your call". 2. Check on the rail.

**"?": labels, and the gesture sheet.**

<img src="img/draper-usability/next-folded-labels.png" width="270" alt="Prototype labels, folded"> <img src="img/draper-usability/next-unfolded-labels.png" width="440" alt="Prototype labels, unfolded">

1. "?" is on. Each label names one kind of thing on the drawing; a label that would cover another is left out, so the folded screen
shows fewer. 2. The bar explains the rail, the strip and the panel, and has "gestures" and "show the hints again".

<img src="img/draper-usability/next-folded-gestures.png" width="270" alt="Gesture sheet, folded"> <img src="img/draper-usability/next-unfolded-gestures.png" width="440" alt="Gesture sheet, unfolded">

**Drape.**

<img src="img/draper-usability/next-folded-drape.png" width="270" alt="Prototype Drape step, folded"> <img src="img/draper-usability/next-unfolded-drape.png" width="440" alt="Prototype Drape step, unfolded">

The real drape panel, with two thirds of the height folded. 1. The frame-time readout that is now also on `/draper`: average and
worst frame time, average and lowest frames a second, and the mesh. The numbers in the picture are from the test browser, not the
phone. 2. Drape on the rail.

**Cut.**

<img src="img/draper-usability/next-folded-cut.png" width="270" alt="Prototype Cut step, folded"> <img src="img/draper-usability/next-unfolded-cut.png" width="440" alt="Prototype Cut step, unfolded">

1. The pattern PDF. With a blocking error the button is off and the reasons are listed above it. 2. The project file.

### Where the 18 tabs would go

If the direction is adopted, this is the proposed home of everything the current tool has. Nothing is dropped.

| Step | Holds | From the current tabs |
|---|---|---|
| Home | Projects on this device, demos, new from a block, new from reference pictures, open a file | project (the list), file (open), new |
| Fabric | The project's fabric cards; make one from table tests; which piece is cut from which | fabric, project (cards) |
| Block | Draft from measurements, trace from a photo, correct the block, record a fitting, toile | blocks, trace, fit, toile, project (block) |
| Design | The canvas and the context panel: every operation offered on what it acts on; style lines on the body; edits from a chat | change, body, claude, project (steps) |
| Check | Seams, the review (errors, warnings, questions) | check, review |
| Drape | The drape | drape |
| Cut | Layout on the cloth, derived pieces, sewing order and instructions, the PDFs, the project file | layout, sew, order, print, project (export), file (save) |

### Open points if this goes ahead

- Where the less-used operations go in the context panel (slash and spread, split, facings, linings). The prototype shows the pattern
  for eight; the other thirty or so need the same treatment and some need a form.
- Whether the rail should be allowed to hide while drawing, to give the height back.
- Hints are kept per browser. Clearing site data brings them back.
- The step states are computed, not ticked off: "Block ? 1" means it is on PLACEHOLDER measurements. Whether a step can be marked
  done by hand is undecided.

## 5. Adopted (Dec 31)

Eva adopted the direction. The shell is now `/draper` itself, on the real page: projects are kept, undo and redo work, and every panel
the old tool had is a section of a step. `/draper-next` redirects there. Sections 1 to 4 above describe the tool before this, and the
pictures under "Screens" are of the prototype.

Where everything is now:

| Step | Sections under the drawing |
|---|---|
| Fabric | fabric |
| Block | draft, from pictures, trace, fitting, toile |
| Design | selected (follows what is tapped on the drawing), operations, on the body, from a chat |
| Check | seams, review |
| Drape | drape |
| Cut | pdf, layout, sew, sewing order, project, file |

How the findings stand: F1 to F5, F7, F8, F10, F11, F13 and F14 are fixed as proposed. F6 is fixed for the steps (short panels, more
height where the drawing is not the subject), but the long sections themselves ("draft", "sew", "fabric") are as long as before. F9 is
partly fixed: one "make the PDF" on Cut, but "project" and "file" still each save a file. F12: the bar has three buttons and a
back arrow; a long title is still cut.

Three things differ from the prototype. Moving a dart opens the real form (already on that dart; tap the edge, then apply) instead of
the prototype's own two-tap mode. A tap on the drawing changes what "selected" shows only on Design and Check; on the other steps it
selects without leaving the step. The count of errors is written in words on the Cut step.

| | Folded | Unfolded |
|---|---|---|
| Home, first visit | ![](img/draper-shell/folded-1-home.png) | ![](img/draper-shell/unfolded-1-home.png) |
| Demo A, opened with one tap | ![](img/draper-shell/folded-2-demo-a.png) | ![](img/draper-shell/unfolded-2-demo-a.png) |
| A seam being walked | ![](img/draper-shell/folded-8-seam-walked.png) | ![](img/draper-shell/unfolded-8-seam-walked.png) |
| "Move this dart", from the dart point | ![](img/draper-shell/folded-11-dart-form.png) | ![](img/draper-shell/unfolded-11-dart-form.png) |
| Check, review | ![](img/draper-shell/folded-3-check-review.png) | ![](img/draper-shell/unfolded-3-check-review.png) |
| Cut, pdf | ![](img/draper-shell/folded-4-cut-pdf.png) | ![](img/draper-shell/unfolded-4-cut-pdf.png) |
| "?" labels | ![](img/draper-shell/folded-12-labels.png) | ![](img/draper-shell/unfolded-12-labels.png) |
| Drape, with its frame times | ![](img/draper-shell/folded-15-drape.png) | ![](img/draper-shell/unfolded-15-drape.png) |

Checks: `node tools/draper/e2e-mega.mjs --only=shell` (EX1 to EX20 at 382 × 618, 626 × 890 and 890 × 626), and the whole of
`verify-draper.mjs`, `verify-mega.mjs` and `e2e-mega.mjs` on the new page. `node tools/draper/shot-shell.mjs` makes the pictures.

## 6. Checks on the prototype (as they were)

The tools named here were deleted when the direction was adopted; the history has them.


- `node tools/draper/audit-walk.mjs`: all 32 walkthroughs complete (8 tasks × 2 sizes × 2 pages).
- `node tools/draper/e2e-mega.mjs --only=next`: 51 checks on the prototype at 382 × 618, 626 × 890 and 890 × 626 (EX1 to EX17).
- `verify-draper.mjs` VN1 to VN7: the prototype has no way to send anything anywhere, and the same page policy as `/draper`.
- `node tools/draper/shot-next.mjs` makes the pictures above.
