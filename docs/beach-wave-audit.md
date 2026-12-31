# Scene 3 — the wave audit

A look audit of the beach: does the drawing's language (generated marks, brushed
strokes, solid dark water, foam cut as bare paper) hold in every state the scene
can reach, and are there stray lines anywhere.

`node tools/audit-beach.mjs` prints the table below in about half a minute;
`--sheets <dir>` draws the contact sheets; `--root <worktree>` reads another tree.
States come from the real scene code (`tools/beach-states.js`), and the detectors
read the paths that were drawn, not the numbers that were meant to draw them.

## 1. The scene as it is now, against its docs

Nothing in `scene/beach-*.js` has changed its behaviour since #271. The gate is
145 of 145 on `main`. What has moved around it:

- **Scene 4 draws its whole room through `beach-brush.js`'s `brush()`** (#540), so a
  change to that function's defaults repaints the studio. Everything done here is
  opt-in for that reason, and scene 4 is checked for it (section 4).
- `brush()`'s run buffer grows instead of being replaced (#540). No effect on scene 3.
- The shell gained `?dev=1` and `panel()` (scene 4), design tokens for the nav, safe-area
  insets, and the installable-app tags. The stage and the canvas are unchanged.
- Two comments are stale: `scene.html` and `scene/registry.js` still describe a section
  with one scene built. Three are.

**Fewer than three waves alive is not reachable.** Over 2,160 live moments (six seeds,
three energies) the count runs 3 to 9. One and two are drawn on the sheets as pinned
states and labelled so. The wired scene also has no `peel` number: its peel is each
column's break phase, 0 to 1, so that is what was swept.

## 2. The sweep

6,660 states: five aspects, and at each one 900 moments of a single wave (three energies,
five seeds, both break directions, 30 steps through the peel) and 432 live moments (rest,
mid, max; six seeds). A sheet of 105 or more cells per aspect was looked at cell by cell:

[21:9](img/beach-audit-before-21x9.png) ·
[16:9](img/beach-audit-before-16x9.png) ·
[16:10](img/beach-audit-before-16x10.png) ·
[4:3](img/beach-audit-before-4x3.png) ·
[phone](img/beach-audit-before-9x19.png)

## 3. The catalogue, before anything was changed

Share of swept states showing each defect. "Ruled" means within 3 px of a straight line
over 40% of the width, on a frame 1080 px tall.

| defect | 21:9 | 16:9 | 16:10 | 4:3 | phone | worst instance |
|---|---|---|---|---|---|---|
| **Ink islands**: lumps of dark water with flat bottoms, cut off by the foam and standing on bare paper | 59% | 56% | 54% | 50% | 22% | 11 in one frame; 16:9, energy 1, seed 22, breaking right to left, phase 0.66-0.85 |
| **Ruled face** (your item 1): the bottom of the dark face is a straight line | 46% | 47% | 48% | 50% | 64% | 89% of the width; phone, live at max, seed 2, t 106.8 |
| **Ruled sea bands** (item 3) | 100% | 100% | 100% | 100% | 100% | 68% of the width; every state |
| **Ruled wet sheet** (item 3) | 18% | 20% | 20% | 20% | 27% | the full width; energy 0, seed 21, phase 0.27-0.37 |
| **Ruled foam edge**: with the beach drained, a heavy straight line and its bubbles are still drawn at the waterline | 33% | 33% | 35% | 36% | 53% | the full width; energy 0, seed 21, phase 0.31-0.49 |
| **That line ruled across an arriving wave** | 18% | 18% | 18% | 18% | 19% | the full width; energy 0, seed 21, phase 0.82-1.00 |
| **Foam cut off by the wet sheet**, which is painted over a wave still arriving | 22% | 19% | 19% | 17% | 15% | the full width; energy 0, seed 21, phase 0.69-0.87 |
| **Hairlines**: paper slivers under a pixel thick, drawn as dotted lines | 61% | 61% | 65% | 66% | 65% | the full width; live at rest, seed 1, t 102.6 |
| **Corners** in the crest, which turn the sea between waves into polygons | 33% | 33% | 33% | 33% | 47% | 37.7 degrees; phone, live at max, seed 4, t 104.2 |
| **Lip still outlined on a spent wave** | 24% | 24% | 24% | 24% | 24% | 62% of the width; live at max, seed 5, t 115.2 |
| **A bar of ink opening along a spent crest** | 22% | 22% | 22% | 22% | 22% | 15 px thick over 81% of the width; energy 1, seed 24, phase 0.83-1.00 |
| **Sand marks drawn on top of the water** in an overrun | 7% | 7% | 7% | 7% | 7% | 15 marks; live at max, seed 1, t 125.2 |
| **Stubs** (item 2): the hook pops in as a short heavy tick at the edge where the peel starts | 1% | 2% | 2% | 3% | 7% | 34 px long at the left edge; phone, live at max, seed 5, t 112.6 |
| **Knots**: a stroke folded over itself | 0 | 0 | 1% | 5% | 100% | phone: every sand mark is a smudge, and the foam outline folds |
| **Ruled high-water line** | 0 | 0 | 0 | 0 | 54% | 56% of the width; phone, at rest |
| Band whose top crosses its bottom | 0 | 0 | 0 | 0 | 0 | none in 6,660 states |
| Foam lobe with no edge round it | 0 | 0 | 0 | 0 | 0 | none in 6,660 states |

One more was seen and has no counter: a dotted pale seam between the two grey sea bands,
where two fills share an edge and the paper shows between them.

### What causes them

- **Islands and the ruled face are one cause.** The foam's edge is scalloped and the bottom
  of the face under it is a smooth line. Wherever a scallop dips past that line the face is
  cut in two, and what is left between two scallops is a lump with a flat bottom.
- **The corners** come from a hard clamp on the crest's height: it flattens the trough of
  the wave and meets the curve at an angle.
- **The ruled foam edge** is the published swash edge telling the truth: with no swash
  running it is exactly the waterline, which is straight.
- **The stub** is an on/off gate. The columns off the side of the canvas all share one break
  phase, so they switch on together and the hook arrives at full weight.
- **The phone's knots** are a wobble of a fixed 0.7 px whatever size the mark is.
