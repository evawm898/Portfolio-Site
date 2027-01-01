# /draper — the long build: plan, decisions and progress

The checkpoint for the build that turns the pattern core into a usable drafting, fitting and draping tool. A fresh session reads
`PLAN.md`, `PREP-PLAN.md`, `SIM-PLAN.md`, `docs/draper-conventions.md`, then this file from **STATUS**, and resumes there.

Started Dec 24, 2026. Branch `claude/charming-gates-z2s35v`.

## How to work here (every session, every helper)

- **Privacy is absolute.** Nothing the user enters (measurements, photos, scans, fabric cards, projects) is uploaded, committed or
  deployed. No network call of any kind from the page: no fetch, XMLHttpRequest, WebSocket, sendBeacon, no remote script, font or image.
  `tools/draper/privacy.mjs` (gate check V) reads every script the page can reach and fails on a way out, and on `eval` / `new Function`.
  Every fixture in the repository is invented and says so ("invented", "PLACEHOLDER").
- **Follow `docs/draper-conventions.md`.** cm for geometry, mm for tolerances; allowances by edge kind; numbered match points; regular
  sewing machine only; closures pull-on, then hooks / snaps / lacing; plain factual wording, no flavour text.
- **Reuse.** `draper/model.js` (format), `geom.js`, `ops.js` + `make.js` (operations), `steps.js` (the step vocabulary and its text form),
  `walk.js` (seam walk), `order.js`, `print.js`, `project.js`, `store.js`, `view.js`; the cloth engine in `draper/sim/`.
- **A project stores its block and its steps, never the finished pattern.** A change to a pattern is a step (`steps.js`), with a text
  form in `docs/draper-ops.md`. The gate (`verify-draper.mjs`, N1/N2/T2) fails if code and document disagree.
- **Pure modules, no DOM,** for anything that can be tested in Node. A module that needs the page is `draper/page-<name>.js` and exports
  `{ id, title, panel(ctx) }`; it is listed in `draper/panels.js`. `ctx` is the page's tools (see `draper.js`, `const ctx`).
- **Checks.** Node checks go in `tools/draper/checks/<name>.mjs` (`export default async ({ ok, near, throws, load, REPO, fixture })`), run by
  `node tools/draper/verify-mega.mjs [--only=<name>]`. Expected values are written down or worked out from the shape in hand, never read
  from the function under test. Page runs go in `tools/draper/e2e/<name>.mjs`, run by `node tools/draper/e2e-mega.mjs [--only=<name>] [--shots=<dir>]`
  at the Duo's sizes (382 x 618 and 466 x 678 folded, 626 x 890 and 890 x 626 unfolded) with pen and touch events.
- **Never report something done that was not seen working.** A milestone is done when its gate was run and a screenshot was looked at.
- Code style: the existing files' own (dense, commented at the top of each block, plain English identifiers, 2 spaces).
- The body. The dress-shell skill's rules apply to anything about bodies and measurements: measured values are frozen inputs, authored
  values are design choices with defaults, solved values are outputs and are reported; every value that did not come from the chosen body
  stays flagged. The demo body is PLACEHOLDER measurements (`tools/draper/demos/measurements.json`); Eva replaces them on her device.

## STATUS

| # | Item | Status | Where |
|---|---|---|---|
| G1 | Piece-making operations: rect, flounce, cuff (face / folded), facing, sleeve, copy-piece, delete-piece, ease, finish | done | `draper/make.js`, `checks/make.mjs` A1–A35 |
| G2 | Lengthen/shorten lines and drill holes, drawn and printed; `lengthen` | done | `draper/make.js`, `print.js`, `view.js` |
| G3 | Storage safety: persist(), last exported, export prompt | done | `draper/store.js`, `guard.js`, `checks/storage.mjs`, `notes/storage.md` |
| G4 | Two tabs: the second is read-only, with a notice | done | `draper/store.js` (Tabs), `e2e/storage.mjs` |
| M2 | Blocks from measurements (bodice, skirt, sleeve; woven and knit); photo trace within 2 mm (worst corner 1.83 mm) | done | `draper/blocks.js`, `trace.js`, `notes/blocks.md`, `notes/trace.md` |
| M3 | Fit-correction loop: eleven corrections, each compiled to existing steps on the block | done | `draper/fit.js`, `notes/fit.md` |
| M4 | Style lines on the body: a body from measurements or an OBJ / STL scan; a line drawn with the pencil becomes steps; a princess line gives two pieces, both sides 41.39 cm | done | `draper/body.js`, `styleline.js`, `page-body.js`, `notes/body.md` |
| M5 | Fabric against design: rules; hard errors hold the PDF | done | `draper/rules.js`, `page-review.js`, `e2e/hold.mjs`, `notes/rules.md` |
| M6 | Layout: Demo A's main cloth takes 86.5 cm of 230 at 140 wide; two overflow cases get a workable suggestion | done | `draper/nest.js`, `notes/nest.md` |
| M7 | Derived pieces (lining, interfacing, closure) and instructions; printable | done | `draper/derive.js`, `instruct.js`, `print-text.js`, `notes/instruct.md` |
| M8 | Drape: the pattern meshed, sewn and settled on the demo body; each piece its own card; strain map marked approximate; Demo B with flutter sleeves 0 crossings at the 20 mm mesh, live at about 17 ms a frame in the test browser, still solve as the fallback | done at 20 mm; finer meshes start crossed | `draper/drape.js`, `page-drape.js`, `draper/sim/`, `notes/drape.md` |
| M9 | Claude loop: copy, apply, before/after, accept, reject, undo | done | `draper/claude.js`, `page-claude.js` |
| M10 | From reference: a fabric card from table tests (taps on a photo or video frame, or typed; each value says how it was got); a checklist with confidence that drafts Demo A (12 pieces, 12 seams) and Demo B with 0 errors | done | `draper/capture.js`, `reference.js`, `page-capture.js`, `page-new.js`, `notes/capture.md`, `notes/reference.md` |
| M11 | Toiles and fitting method: substitute toile, corrections mapped back, refusals; wearable toile; decision at cut time | done | `draper/toile.js`, `page-toile.js`, `notes/toile.md` |
| M12 | Output and polish | partly: tiled PDF with test square existed; printable instructions done; folded and unfolded runs in every e2e | |

Gates as of Dec 26: `verify-draper.mjs` 291 passed (`--negative-control` 42 of 42, `--page-control` 16 of 16); `verify-mega.mjs` 644 passed, `--negative-control` 566 of 566; `e2e-mega.mjs` 497 passed; `verify-sim.mjs` 281. Merged: #697 `6372aa2`, #700 `f8d9f68`.

Gates as of Dec 25: `verify-draper.mjs` 291 passed, `--negative-control` 42 of 42, `--page-control` 16 of 16; `verify-mega.mjs` 571 passed; `e2e-mega.mjs` 354 passed; `verify-sim.mjs` 281.

### After the first merge (Dec 26): Eva's ruling on errors, then four items in order

| # | Item | Status | Where |
|---|---|---|---|
| R1 | Errors keep the plum rule (DESIGN.md) and never rely on colour: each blocking error carries the fixed words "Blocks export", each warning "Check"; the toolbar shows the error count (at zero too); the PDF button is off with every reason listed | done | `draper/rules.js` (`LABEL`, `errorCount`, `exportBlock().reasons`), `draper.js` (`errBar`, print tab), `page-review.js`; gate `checks/labels.mjs` L1–L7, `e2e/labels.mjs` EL1–EL12 |
| N1 | The drape hangs on the body in hand: the one the block is laid on and the style lines are drawn on | done | `draper/body-now.js` (the one owner; the body tab and the drape both ask it), `drape.js` `garmentBody` (the trunk is the body tab's mesh point for point; arms are added and said; a scan is used as it is and sleeves are left out), `checks/drape.mjs` P2–P3g, `e2e/drape.mjs` ED7–ED13 |
| N2 | A `note` step for taste choices, in the op history | done | `draper/make.js` `note`, `steps.js`, `docs/draper-ops.md`; `project.js` `settleChoices` (what stands now is worked out from the notes, so undo takes a choice back); written by the review's answers and "ask again", the toile's method, and the checklist's taste calls; `checks/note.mjs` NT1–NT13, `e2e/note.mjs` EN1–EN9 |
| N3 | Mutants for the newer checks | done: 566 mutants over 17 check files, all caught; 21 checks that a mutant showed to be blind were strengthened, none loosened; no mutant showed a bug in a module | `verify-mega.mjs --negative-control` (`--mutant=`, `--only=`), `tools/draper/mutants/`, `notes/mutants.md`, CI `draper-mega-mutants.yml` |
| N4 | M12 polish: piece names never lie on each other (canvas and PDF, one placer); a split, and any new piece, is laid clear of the others; one name per thing in the page's words; the toile's PDF holds follow the print tab's | done | `print.js` `placeLabels`, `ops.js` `layApart`, `make.js` `clearOf`, `checks/polish.mjs`, `e2e/polish.mjs`, `notes/polish.md` |

N1, what was found: `demoBody` (the drape's own turned body) is gone. On the shared body the trunk is wider above the armpit, and the
armhole edges of front and back started inside the arm; they are now moved straight forward or back to the arm's surface
(`clearOfArm` in `places`). Demo A and Demo B start and settle with 0 crossings at 20 mm on the shared body. The panel starts on
an ellipse as deep as the deeper of front and back, so it begins outside the body on both sides. Finer meshes are left until the
phone's frame times are in (Eva).

### Before the phone test (Dec 31): Demo B's errors and the small gaps

| # | Item | Status | Where |
|---|---|---|---|
| D1 | Both demos open, and draft from their step files, with 0 blocking errors | done | below; `checks/rules.mjs` U1b–U1d, `e2e/labels.mjs` EL13 |
| D2 | A name goes beside its piece before it is written across its own dart, grainline or lengthen/shorten line | done | `print.js` `placeLabels` (three levels of care); `checks/polish.mjs` PO10b, PO10c; `e2e/polish.mjs` (every size and zoom of Demo A: 0 names on their own lines) |
| D3 | After a split each part carries the stretch of a lengthen/shorten or fold line that lies on it, cut at its own outline | done | `ops.js` `lineWithin`; PO50–PO52 |
| D4 | A piece that grows onto a neighbour (a slash, a longer hem, a moved point, a wider allowance) is moved clear after the step, the shortest way, and the step says so; pieces that already overlapped are left | done | `ops.js` `keepApart`, run in `steps.js` `run`; PO53–PO56 |
| D5 | A traced piece is laid clear of its neighbours' allowances | done | `trace.js` `settle` → `clearOf` (now owned by `ops.js`); PO57 |

D1, each of Demo B's five errors, and which side was wrong:

1. **`match-curve` on the side seam: the demo was wrong.** The knit block's side seam joins two curved edges and had no match point. The block now carries two, a third and two thirds of the way down (`make-demos.mjs`, `matched`). This one showed as soon as the demo was opened.
2. to 5. **Four `corner` errors at the flutter sleeve: the step file was wrong, and so was the check's advice.** The file made the sleeve by widening the hem alone (`wrist=44` on a 22 cm sleeve), which leaves a point of 88° at the hem and a dip of 88° at the armpit once the underarm seam is sewn, and a dip of 41° where it meets the side seam. The file now drafts the sleeve straight (hem 24.49 cm) and slashes and spreads it from the hem to the cap in four places (4 × 4.88 cm, hem 44 cm): the underarm seam meets hem and armhole square. The hem is nine straight runs; cut it as one curve.
   The check was right to stop export, but each error offered `true-seam`, which leaves a corner more than 30° out alone (`BLEND` in `ops.js`), so its own fix did nothing. A corner past 30° now carries no step and says to redraw by hand (U15a–U15c, mutant `rules-corner-step-always`).

What followed from the new sleeve: its rows are arcs, so the drape reads a sleeve whose underarm edges open more than 20° as a fan (`FAN` in `drape.js`; angle about the point where the edges would meet, distance from it). Read by level rows it started with 30 crossings; as a fan Demo B starts and rests with 0 (P16–P19, mutant `drape-fan-read-by-level-rows`). The slashes also pushed the sleeve onto the back piece on the table, which D4 now prevents.

Gates on the final state of Dec 31 (run here, in Node and Chromium): `verify-draper` 291 passed, its mutants 42 of 42 and page mutants 16 of 16; `verify-mega` 660 passed, its mutants 574 of 574 (the rules file rerun after seven lists were widened for the new demo checks); `e2e-mega` 523 passed; `verify-sim` 281 checks pass. Three checks had leaned on Demo B's old errors or counts and were corrected, none loosened: N5 (four match points on the example's side seam), the toile run (opens its own unmatched Demo B to hold the PDF), and seven mutants' allowed lists.

### After the phone test (Dec 31): gestures, the audit, and a prototype of another layout

Eva tested on the iPhone Duo in Safari with the Pencil: it works, the drape is good, pen gestures work; it is hard to understand
(not clear what does what, too many tabs, Demo A could not be found).

| # | Item | Status | Where |
|---|---|---|---|
| T1 | Two taps on an edge add a corner where the first landed, at once; three taps on a corner, dart point or handle delete it (undo bar kept). Different targets: a tap within reach of a point is about the point, so three taps never add first and nothing waits on a timer. Press-hold-drag unchanged | done, PR #720 | `draper/view.js` (`taps`: `g` a point, `edge` an edge, `done` after an add), `draper.js` `tapTwice`; `checks-hands.mjs` H21–H30; five page mutants |
| T2 | A frame-time and fps readout on the drape picture: live while it falls; at rest the average and worst frame time, average and lowest fps, and the mesh | done, PR #720 | `draper/page-drape.js` `timing`, `perfLine`, `#drapePerf`; `checks/drape.mjs` P60–P64, `e2e/drape.mjs` ED5b; four mutants |
| T3 | Usability audit: eight tasks walked at both Duo sizes with tap counts, heuristics scored, findings by severity with fixes | done | `docs/draper-usability-audit.md`, `tools/draper/audit-walk.mjs` |
| T4 | Redesign proposal as a clickable prototype on a separate route, `/draper-next`; `/draper` untouched | done; **waits on Eva: adopt this direction or not** | `draper-next.html/.css/.js`, `draper/examples/demo-steps.js` (generated by `make-demos.mjs`), `e2e/next.mjs` EX1–EX17, privacy VN1–VN7, pictures by `tools/draper/shot-next.mjs` |

The prototype is a shell over the real modules (model, ops, steps, walk, rules, view, page-drape, print). It saves nothing and never
writes the store. A home screen (projects, both demos opened as the drafted design, the bodice); a rail of six steps (Fabric, Block,
Design, Check, Drape, Cut) with the state of each; a status strip that says the next thing to do; one context panel that follows the
selection; seam walking on the drawing (`view.notes`: a length on each side, the difference on the second); "?" labels, first-use
hints (`draper.next.hints` in localStorage) and a gesture sheet. Fabric and Block are read-only summaries; eight operations are
wired. The audit document has the map of where each of the 18 current tabs would go.

What the audit found first: "load demo A" opens only the block (2 pieces); the 12-piece design needs its step file, which is not on
the page. That is not fixed on `/draper` (the prototype opens the drafted design); it is the first thing to fix whichever way the
decision goes.

Gates on the prototype branch, Dec 31: `verify-draper.mjs` 318 passed (`--page-control` 21 of 21 on PR #720); `verify-mega.mjs` 666 passed;
`e2e-mega.mjs` 575 passed (51 of them `next`); `audit-walk.mjs` 32 of 32 walkthroughs done; palette, sitemap, links and head checks pass.
Not run here: the mobile gate (WebKit, CI only), Safari, a real Pencil.

### The prototype's direction adopted (Dec 31, Eva: "Adopt the prototype direction")

| # | Item | Status | Where |
|---|---|---|---|
| U1 | The shell is the page: `/draper` opens on a home screen the first time, then on the project as it was left. The rail of six steps, the strip, the hints, the "?" labels and the gesture sheet are the prototype's; everything is kept as before (store, undo and redo, read-only tabs, project files) | done | `draper.html`, `draper.css`, `draper.js` (`STEPS`, `needs`, `nextThing`, `home`, `hint`, `labels`) |
| U2 | Every one of the 18 old tabs is a section of a step, and there is a 19th, "selected", the context panel. Fabric: fabric. Block: draft, from pictures, trace, fitting, toile. Design: selected, operations, on the body, from a chat. Check: seams, review. Drape: drape. Cut: pdf, layout, sew, sewing order, project, file | done | `STEPS`, `SECTION` in `draper.js`; `e2e/shell.mjs` EX19 |
| U3 | Operations are offered on what they act on: a dart point offers move, let out, true; an edge offers add a corner, curve, allowance, pair; a seam offers true it, true it another way, merge; a piece offers add a dart, slash and spread, slash and pivot, split, allowance. The ones with a form open it already filled in | done | `PANELS.design` in `draper.js`; EX18 |
| U4 | Demos open as the drafted design from the home screen (audit F1). The file section no longer has demo buttons | done | `demoProject`, `home` |
| U5 | The error count in words ("0 errors") is the mark of the Cut step; a tap opens the PDF section, which lists what holds it | done | `needs().cut`, `#errCount`; `e2e/labels.mjs` EL1, EL6, EL10 |
| U6 | On screen a piece's name is left out before it is written across its own grainline, dart or lengthen line (the drawing is smaller now; paper is unchanged) | done | `strict` in `placeLabels` (`draper/print.js`), `view.js`; PO10d and a mutant |
| U7 | `/draper-next` is gone and redirects to `/draper` on both hosts. The prototype's files, its checks, `audit-walk.mjs` and `shot-next.mjs` are deleted; `shot-shell.mjs` makes the new pictures | done | `_redirects`, `netlify.toml` |

What changed for someone using it: the first visit opens on the home screen; a tap on the open step no longer hides the panel; the
status line is at the top of the panel, not on the drawing; "fit" is on the drawing's corner; folded, the drawing is 232 px high on
Design and Check (it was 305) and a 77 px strip on the other four steps, where the panel has the room.

Not done, and the next things if Eva wants them: the "project" section still holds five different things (references, cards, block
correction, the list, the file) and belongs split over Home, Fabric, Block and Cut; the less-used operations of "sew" (facings,
linings, cuffs) are not offered on a piece yet; the rail cannot be hidden while drawing; the shell's browser checks (EX1 to EX20) have
no mutants of their own.

Gates on the adoption branch, Dec 31, run here: `verify-draper.mjs` 311 passed, `--page-control` 21 of 21; `verify-mega.mjs` 667
passed, the polish file's mutants 17 of 17; `e2e-mega.mjs` 584 passed (60 of them the shell's). Not run here: the mobile gate
(WebKit, CI only), Safari, a real Pencil. Checks that changed, none loosened: the gesture checks bring the front piece close at the
folded size (H21 on) and measure H16 on the piece; H13 drags on the drawing's corner (its old fixed place is now the rail, and the
mutant went uncaught until it moved); the name checks read on the Design step; EL10 follows the count to the PDF section.

### Known gaps (found, not fixed)

- `match-point` cannot be placed on a seam whose two sides are on one piece.
- `project.rebase` can lose a seam that was made and then gathered; `fit.lostSeams` catches it for the open design only.
- A pinch at the back neck of a back cut on the fold splits the `neck` edge.
- An extra panel that calls `ctx.act` outside `ctx.attempt` throws in a read-only tab.
- Photo trace: lens distortion (k1 -0.05) can reach 2.23 mm and is rarely flagged by the grid check.
- `NEED_PCT` is written in two modules.
- Seam truing is checked after every step (check tab, review tab); the red flag of the brief is a plum rule (decision 7).
- Drape: 0 crossings holds at the 20 mm mesh only (15 mm starts with 44 on Demo B, 10 mm with 196); garments run on the JavaScript solver, not WebGPU; lace overlay, lining, facings and cuffs are not draped; a scan has no arm marks, so sleeves are left out on a scan; the phone's own speed is not measured (WAITING ON MEASUREMENT).
- Body: every front/back depth is assumed (no side view); the block is laid on the body by height and girth; a mouse cannot draw the line (pencil only).
- From reference: collars, pockets, pleats, yokes and ruching are not asked; reference pictures are not kept with the project.
- Fabric capture: a hand pull is written as an assumed load; one picture gives bending length to about 5 to 10 %.
- Labels: a name set beside its piece has no leader line; with no room inside clear of its lines and none beside, a name is cut short, and only then written across a line. `keepApart` moves the piece that grew, never its neighbours, and works on boxes: two pieces whose boxes overlap but whose outlines do not count as overlapping.
- Mutants: the checks no mutant names are listed per file in `notes/mutants.md`; the page runs (`e2e-mega.mjs`) have no mutants.
- Safari and a real Pencil were never tried: every page run is Chromium at the phone's sizes with pen and touch events.
- Demo B's sleeve hem is nine straight runs after the four slashes; there is no step that redraws them as one curve.
- Each helper's `tools/draper/notes/<name>.md` has the detail.

## Decisions for Eva

Each was needed to go on; each can be overturned.

1. **A full-circle flounce is drafted as a half circle on the fold**, because a piece has one outline and a ring has two. Two half circles (`sweep=180 cut=2`) is the other way.
2. **`lengthen` moves everything past the line and redraws the edges that cross it** (what truing does after a paper pattern is cut and spread), instead of cutting the piece in two.
   Edge names stay the same, and a dart that crosses the line gets longer. A slanted side seam changes length by a hair less than the amount; the seam walk says so when it passes 3 mm.
3. **Drill holes at dart points are 1.3 cm inside the tip**, drawn without being asked. The number is ordinary practice, not measured.
4. **The bodice example and both demo blocks now carry lengthen/shorten lines at y = 33 cm** (between bust and waist). Their place is an example.
5. **A sleeve's cap height is a third of the armhole length when none is given**, and its cap ease is 2 cm when none is given. Both are stored and shown; both are taste.
6. **Demo A as drafted** (`tools/draper/demos/demo-a-steps.txt`): cap ease 2.5 cm, wrist 40 cm gathered 1.82 to 1 into a 22 cm folded cuff with a 2 cm lap, rectangular peplum pieces gathered 1.8 to 1,
   neck facings 4 cm, centre-back opening with hooks. Every one of those numbers is a placeholder for a taste call.

7. **Errors are not drawn in red.** `DESIGN.md` rule 2 forbids red on this site and the palette gate fails every PR that adds it. A hard error is ink text behind a 3 px plum rule, with "!" before each, and it holds the PDF.
8. **Which body:** the PLACEHOLDER demo body (`tools/draper/demos/measurements.json`), flagged as such everywhere. Yours go in on your device.
9. **Blocks** (`notes/blocks.md`): woven ease 8 / 4 / 4 cm bust / waist / hip; sleeve cap ease 2, wrist ease 8, upper arm 5 (knit 0 / 2 / 0); skirt 60 cm when not measured; the woven skirt back has a centre-back seam with the opening; darts under 1 cm a quarter are not drafted.
10. **Fit** (`notes/fit.md`): a back-neck pinch on a seamed back leans the seam in; on the fold it becomes a 7 cm neck dart. An amount is the whole pinch. Limits: 4 cm neck / shoulder / armhole, 5 swayback, 8 seams, 20 length.
11. **Rules** (`notes/rules.md`): a card is a stretch cloth from 10 % across; use at most half the card's stretch and no more than -10 %; a corner over 25 degrees holds printing; serger wording, zipper and a missing lengthen line are warnings.
12. **Layout** (`notes/nest.md`): lace and chiffon taken as 140 cm wide with no direction; with nap nothing is cut crosswise; "buy more" rounds up to 10 cm; "gather less" tries 1.5 to 1.
13. **Instructions** (`notes/instruct.md`): lace is basted to the base first and each dart sewn once through both; Demo A's cuff opens 7 cm at the underarm seam; 17 hooks at 2.5 cm down the centre back; clear elastic in every gathered knit seam.
14. **Storage** (`notes/storage.md`): asks for a file at 10 steps, at a block correction, or when the file is over 3 days old; "not now" holds for 5 steps; the second tab never takes over by itself.
15. **Trace** (`notes/trace.md`): the photo is not stored with the project; a piece with no grainline gets one along the rectangle's long side, flagged assumed.
16. **Toiles** (`notes/toile.md`): the stand-in toile uses the same share of each cloth's stretch; a stand-in is refused when across stretch is over 25 % apart, weight over 1.5 times apart, or one is woven and the other knit; a wearable toile has 2.5 cm on side, shoulder, centre back and underarm seams; an amount mapped back is rounded to 0.01 cm.
17. **Body** (`notes/body.md`), **drape** (`notes/drape.md`), **fabric capture** and **from reference** (`notes/capture.md`, `notes/reference.md`): each lists its defaults (depth shares, 20 degree shoulder slope, arms at 40 degrees, 20 mm mesh, tap error of 3 px, hooks proposed for every non-stretch cloth, no default for any taste call).

18. **The adopted layout** (Dec 31), choices made while moving the prototype's shell onto the real page:
    - A first visit opens on the home screen; after that the page opens on the project as it was left, with the list one tap away ("‹"). Opening on the list every time is the other way.
    - "project" and "file" are sections of Cut for now. "project" still holds five things and should be split over Home, Fabric, Block and Cut.
    - "Move this dart" opens the real form on that dart (tap the edge, then apply) instead of the prototype's own mode: one more thing on screen, but the share and stop-short fields are there.
    - A tap on the drawing changes what "selected" shows only on Design and Check. On Fabric, Block, Drape and Cut it selects and stays on the step.
    - Folded, the drawing is a 77 px strip on Fabric, Block, Drape and Cut, so the panel has the height. Keeping the drawing larger there costs the panel.
    - On screen a piece's name is left out before it is written across its own grainline or dart. On paper nothing is left out, as before.
    - The status line keeps what the last tap said when the section changes, because the reminder to save a project file is said there once.

## Log

- **Dec 24** G1, G2: `draper/make.js`, twelve new steps, `docs/draper-ops.md`, Demo A's steps; the bodice example and the demos regenerated with lengthen/shorten lines.
- **Dec 24** M9 (Claude loop), M2 blocks.
- **Dec 25** G3, G4, M2 trace, M3, M5, M6, M7 integrated; new steps `blank`, `lining`, `interfacing`, `closure`, `traced-piece`; Demo A's steps set the closure and the peplum side match point; hard errors hold the PDF (`e2e/hold.mjs`).
- **Dec 25** M11 toiles. The helpers for M4 (body, style lines), M8 (drape) and M10 (fabric capture, wizard) stopped on the usage limit part-way; their files so far are untracked in the working tree (`draper/body*.js`, `styleline.js`, `page-body.js`, `drape.js`, `capture.js`, `page-capture.js`, `reference.js`, changes in `draper/sim/`).
- **Dec 25** M4, M8, M10 integrated. Left for a later session: M12 polish (label overlap, laying split pieces apart), a `note` step, the drape at finer meshes, wiring `body.js` into the drape, Safari and Pencil on the phone.

- Dec 26: Eva's ruling on errors (R1) and items N1 to N4 done, in two PRs. Left for a later session: the drape at meshes finer than 20 mm (waits on the phone's frame times: set the mesh from the measurement), Safari and a real Pencil on the phone, mutants for the page runs, and the label and layout gaps listed above.
- Dec 31: D1 to D5 (above): both demos open and draft with 0 blocking errors; names keep off their own lines; lines are cut at a split; a grown piece is moved clear; traced pieces are laid clear. Still waiting on the phone: Safari, a real Pencil, and drape frame times (the mesh stays at 20 mm until then).
- Dec 31 (after the phone test): T1, T2 (PR #720); T3 the audit and T4 the prototype at `/draper-next` (PR #723).
- Dec 31 (adopted): Eva adopted the prototype's direction. U1 to U7: the shell is `/draper`. The drape mesh still waits on her frame times, which the readout shows.
