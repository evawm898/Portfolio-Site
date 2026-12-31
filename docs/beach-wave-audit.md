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
- Two comments were stale: `scene.html` and `scene/registry.js` described a section with
  one scene built. Three are. Corrected here.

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

## 3. The catalogue

Share of swept states showing each defect, **before → after**. "Ruled" means within 3 px
of a straight line over 40% of the width, on a frame 1080 px tall. Both columns are the
same detectors over the same 6,660 states, run on `main` as the audit found it and on the
finished branch, wide-screen rule included.

| defect | 21:9 | 16:9 | 16:10 | 4:3 | phone | worst instance, before |
|---|---|---|---|---|---|---|
| **Ink islands**: lumps of dark water cut off by the foam, or standing on the paper with a flat bottom | 59% → **<1%** | 55% → **0** | 53% → **0** | 49% → **<1%** | 12% → **0** | 11 in one frame; 16:9, energy 1, seed 22, breaking right to left, phase 0.66-0.85 |
| **Ruled face** (your item 1): the bottom of the dark face is a straight line | 46% → **0** | 47% → **0** | 48% → **0** | 50% → **<1%** | 64% → **<1%** | 89% of the width; phone, live at max, seed 2, t 106.8 |
| **Ruled sea bands** (item 3) | 100% → **0** | 100% → **0** | 100% → **0** | 100% → **0** | 100% → **0** | 68% of the width; every state |
| **Ruled wet sheet** (item 3) | 19% → **0** | 21% → **0** | 21% → **0** | 21% → **0** | 29% → **0** | the full width; energy 0, seed 21, phase 0.27-0.37 |
| **Ruled foam edge**: with the beach drained, a heavy straight line and its bubbles are still drawn at the waterline | 33% → **0** | 33% → **<1%** | 35% → **<1%** | 36% → **1%** | 53% → **13%** | the full width; energy 0, seed 21, phase 0.31-0.49 |
| **That line ruled across an arriving wave** | 18% → **0** | 18% → **0** | 18% → **0** | 18% → **0** | 19% → **0** | the full width; energy 0, seed 21, phase 0.82-1.00 |
| **Ruled crest**: a spent wave's crest settles into a straight line | 10% → **1%** | 10% → **1%** | 10% → **1%** | 10% → **2%** | 10% → **2%** | 66% of the width; energy 0.5, seed 21, breaking right to left, phase 0.83-1.00 |
| **Ruled high-water line** | 0 | 0 | 0 | 0 | 54% → **0** | 56% of the width; phone, at rest |
| **Foam cut off by the wet sheet**, which was painted over a wave still arriving | 22% → **0** | 19% → **0** | 19% → **0** | 17% → **0** | 15% → **0** | the full width; energy 0, seed 21, phase 0.69-0.87 |
| **Hairlines**: paper slivers under a pixel thick, drawn as dotted lines | 61% → **0** | 61% → **0** | 65% → **<1%** | 66% → **2%** | 65% → **1%** | the full width; live at rest, seed 1, t 102.6 |
| **Corners** in the crest, which turned the sea between waves into polygons | 33% → **0** | 33% → **0** | 33% → **0** | 33% → **0** | 33% → **5%** | 37.7 degrees; phone, live at max, seed 4, t 104.2 |
| **Lip still outlined on a spent wave** | 24% → **0** | 24% → **0** | 24% → **0** | 24% → **0** | 24% → **0** | 62% of the width; live at max, seed 5, t 115.2 |
| **A bar of ink opening along a spent crest** | 22% → **0** | 22% → **0** | 22% → **0** | 22% → **0** | 22% → **0** | 15 px thick over 81% of the width; energy 1, seed 24, phase 0.83-1.00 |
| **Sand marks drawn on top of the water** in an overrun | 7% → **0** | 7% → **0** | 7% → **0** | 7% → **0** | 7% → **0** | 15 marks; live at max, seed 1, t 125.2 |
| **Stubs** (item 2): the hook pops in as a short heavy tick at the edge where the peel starts | 1% → **0** | 2% → **0** | 2% → **0** | 3% → **0** | 7% → **<1%** | 34 px long at the left edge; phone, live at max, seed 5, t 112.6 |
| **Knots**: a stroke folded over itself | 0 → **<1%** | 0 → **<1%** | 1% → **0** | 5% → **0** | 100% → **0** | phone: every sand mark is a smudge, and the foam outline folds |
| **One weight all along** (item 4): a long stroke whose width varies less than 2.5 times within half a frame height | 100% → **1%** | 100% → **<1%** | 100% → **<1%** | 100% → **1%** | 0 | 1.5 times; every state on the four wide frames |
| Band whose top crosses its bottom | 0 | 0 | 0 | 0 | 0 | none |
| Foam lobe with no edge round it | 0 | 0 | 0 | 0 | 0 | none |

After: [21:9](img/beach-audit-after-21x9.png) ·
[16:9](img/beach-audit-after-16x9.png) ·
[16:10](img/beach-audit-after-16x10.png) ·
[4:3](img/beach-audit-after-4x3.png) ·
[phone](img/beach-audit-after-9x19.png)

One more was seen and has no counter: a dotted pale seam between the two grey sea bands,
where two fills shared an edge and the paper showed between them. It is gone; the lighter
grey is laid over the whole sea and the darker one brushed on top.

## 4. What was changed, and why each one happened

Items 1 to 4 and everything the sweep turned up. All of it is in `scene/beach-brush.js`.

![before and after, three states at 16:9](img/beach-audit-compare.png)

- **The face's depth varies along the wave** (item 1), by about 60% either way, and the
  shape belongs to the wave, so it travels with it. Its straight bottom was also what made
  the ink islands: a scallop that dipped past it cut the water into lumps. Where the foam
  comes down past the face now, the face thins to a shadow hugging the scallop.
- **The tick at the left edge** (item 2) was an on/off gate. The columns off the side of
  the canvas share one break phase, so the hook switched on at full weight in all of them
  at once. Lip, crest, hook and foam lines are now pressed and lifted along their length.
- **The sea greys and the wet sheet have brushed, wandering edges** (item 3). The sheet's
  depth varies, and as the beach drains it breaks into patches and dries unevenly.
- **A long stroke now swells 3.5 to 5 times** (item 4) and does it within about half a
  frame height, so it reads at full size. It was 1.8 to 2 times over the whole width.
- **The beach is painted from the ground up**: sand marks, high-water line, sheet, foam
  edge, then the waves. The sheet used to cut the foam off an arriving wave, and sand marks
  lay on top of the water.
- **The crest is limited softly** instead of clamped, which is where the corners came from,
  and a spent wave keeps a long bend of its own instead of settling onto a straight line.
- **Marks are sized to the frame's shorter reach** on a phone, and a sand mark's wobble is
  a share of its own length.

### The published edge did not move

None of the changes in this section moves it (section 5 does, by moving the whole beach).
`swashYAt` and `highWaterYAt` answer exactly what they answered, and every column of the
foam edge that is inked is inked on that curve (the gate holds it to a millionth of a
pixel). Two things a later session should know:

- **While the beach is fully drained, no line is drawn at the waterline.** The published
  edge is still there and is a straight line; inking it was the ruled line in the table. It
  is inked wherever there is water behind it.
- **An arriving wave's foam is painted over the sheet**, so for a moment it can cover part
  of the foam edge underneath.

### Scene 4 did not move

The studio draws its whole room through `brush()`, so the beach has a stroke of its own
(`ink()`) and `brush()` is untouched. Op for op, the studio draws the same thing on both
trees at three viewports: 0 differences in 1,358,998, 1,311,024 and 1,997,120 operations
(taken again after its overhaul in #717 was merged in). The
gate pins a digest of what `brush()` draws.

### Cost

The same: a median of about 3.2 ms a frame in this container on both trees. The one-second
pause every so often here is the documented headless one and was not looked at again. The
real-hardware figures have not been re-taken; there is no display here.

### What is left

- **On a phone the foam edge is nearly straight in about one state in eight.** The
  scallops' depth follows the frame's shape by an earlier ruling, so on a tall frame they are
  shallow, and that curve is the published edge. It cannot be changed from the drawing.
- **At full energy, where waves crowd, the dark water of one wave can show as a few lumps
  above the crest of the next.** It is true overlap (the near wave is in front) and the line
  under them is that wave's crest, but it is the closest thing left to the old ink islands.
  See the 16:9 sheet, live at max, seed 1, t 103.6. It has no counter in the table.
- **At the hand-over the foam still jumps.** A spent wave's foam reaches about 55% of the way
  down the frame and disappears when the new swash starts at 40%. That is the settled
  hand-over model, so it is reported and not touched.
- The rest of the "after" column is a handful of states just over the line a detector
  draws. A spent crest is still the likeliest of them (1 to 2%).

## 5. Item 5: the composition follows the frame's shape

Proposed first, then built as proposed on Eva's ruling (Dec 31).

![before and after, at five aspects](img/beach-composition-built.png)

**The rule: on a frame wider than 4:3, the camera comes closer.** The beach is drawn as if
the frame were taller by `z = 1 + 0.4 × (aspect − 4/3)`, never more than 1.30, and the
dry sand there is no room for falls off the bottom. The sea, the waves and the strokes
grow together.

| | zoom | waterline | normal high-water | dry sand below it |
|---|---|---|---|---|
| 21:9 and wider | 1.30 | 40% → 52% | 60% → 78% | 40% → 22% |
| 16:9 | 1.18 | 40% → 47% | 60% → 71% | 40% → 29% |
| 16:10 | 1.11 | 40% → 44% | 60% → 66% | 40% → 34% |
| 4:3 and taller | 1.00 | unchanged | unchanged | unchanged |

**Where it lives.** `zoomFor` and `reach` in `beach-shore.js`, the scene's one mapping from
beach to screen. The drawing takes its height from `shore.reach` and both published queries
go through `yAt`, so the drawn edge and the published edge moved together and are still one
curve. Nothing in the simulation knows: the same swash in beach units lands lower on screen.

**What it changed, for birds and sand marking:**

- **The published edge moved in pixels**, about 130 px down on a 2560 x 1097 screen, 77 on
  1920 x 1080 and 38 on 1440 x 900, with a drained beach. `swashYAt` and `highWaterYAt`
  still answer in screen pixels, so a consumer that asks them needs no change.
- **An answer can now be below the bottom of the frame.** It could before in a full
  overrun; on a wide frame it is common while someone is scrolling. Share of moments the
  foam edge is out of sight at the middle of the frame (180 moments, three seeds):

  | set energy held at | 4:3 | 16:10 | 16:9 | 21:9 |
  |---|---|---|---|---|
  | rest | 0% | 0% | 2% | 3% |
  | mid | 0% | 3% | 6% | 22% |
  | max, scrolling all the time | 5% | 32% | 39% | 48% |

- An `overruns` entry's `extent` is in beach units, as it was. On a wide frame the bottom of
  the screen is at `1 / zoom`, not at 1.
- The marks in the sand are laid along the foot of the frame, wherever on the beach that is.

## 6. Checks

`tools/verify-scene.mjs` has a `look` section: one check per defect class above, read off
the drawn paths over a fixed quarter of the sweep, one that the inked foam edge is the
published edge wherever there is water behind it, one that the sand marks stay in the frame at
every shape, and one that `brush()` still draws what scene 4 was built on. The `shore` section
holds the five shapes to the waterline and high-water marks in the table above. Each has at least one mutation that
must redden it.

One check that was there before was edited, for the ruling in section 5: the one that holds the
waterline to 40% of the height now expects the zoom for the frame it uses. The one-edit
mutations are run in two halves, because the browser half takes minutes each: all 95 against
the Node checks, where all 95 behave, then the 46 that touch the drawing or claim a browser
check, on the real page. None of the 46 was missed. Thirteen first came back with failures they
had not listed: five were overlaps between checks and are listed now; seven tripped only the
koi frame-rate floor and one a check that still measured the beach in canvas heights (corrected
to `shore.reach`). All 13 behave on the final code, where the full run passes 164 of 164.

Scene 4's own gate passes 51 of 52 on the machine this ran on. The one that fails is its
frame-time budget, and it fails the same way on `main`: 99th percentile 9.3 ms, or a worst
frame of 18.5 ms, there, against 8.3 to 9.9 ms here, for a budget of 8.
