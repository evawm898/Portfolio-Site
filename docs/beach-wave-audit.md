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
same detectors over the same 6,660 states, run on `main` and on this branch.

| defect | 21:9 | 16:9 | 16:10 | 4:3 | phone | worst instance, before |
|---|---|---|---|---|---|---|
| **Ink islands**: lumps of dark water cut off by the foam, or standing on the paper with a flat bottom | 59% → **1%** | 55% → **<1%** | 53% → **<1%** | 49% → **<1%** | 12% → **0** | 11 in one frame; 16:9, energy 1, seed 22, breaking right to left, phase 0.66-0.85 |
| **Ruled face** (your item 1): the bottom of the dark face is a straight line | 46% → **0** | 47% → **0** | 48% → **0** | 50% → **<1%** | 64% → **<1%** | 89% of the width; phone, live at max, seed 2, t 106.8 |
| **Ruled sea bands** (item 3) | 100% → **0** | 100% → **0** | 100% → **0** | 100% → **0** | 100% → **0** | 68% of the width; every state |
| **Ruled wet sheet** (item 3) | 19% → **0** | 21% → **0** | 21% → **0** | 21% → **0** | 29% → **0** | the full width; energy 0, seed 21, phase 0.27-0.37 |
| **Ruled foam edge**: with the beach drained, a heavy straight line and its bubbles are still drawn at the waterline | 33% → **0** | 33% → **<1%** | 35% → **<1%** | 36% → **1%** | 53% → **13%** | the full width; energy 0, seed 21, phase 0.31-0.49 |
| **That line ruled across an arriving wave** | 18% → **0** | 18% → **0** | 18% → **0** | 18% → **0** | 19% → **0** | the full width; energy 0, seed 21, phase 0.82-1.00 |
| **Ruled crest**: a spent wave's crest settles into a straight line | 10% → **2%** | 10% → **2%** | 10% → **2%** | 10% → **2%** | 10% → **2%** | 66% of the width; energy 0.5, seed 21, breaking right to left, phase 0.83-1.00 |
| **Ruled high-water line** | 0 | 0 | 0 | 0 | 54% → **0** | 56% of the width; phone, at rest |
| **Foam cut off by the wet sheet**, which was painted over a wave still arriving | 22% → **0** | 19% → **0** | 19% → **0** | 17% → **0** | 15% → **0** | the full width; energy 0, seed 21, phase 0.69-0.87 |
| **Hairlines**: paper slivers under a pixel thick, drawn as dotted lines | 61% → **<1%** | 61% → **<1%** | 65% → **1%** | 66% → **2%** | 65% → **1%** | the full width; live at rest, seed 1, t 102.6 |
| **Corners** in the crest, which turned the sea between waves into polygons | 33% → **0** | 33% → **0** | 33% → **0** | 33% → **0** | 33% → **5%** | 37.7 degrees; phone, live at max, seed 4, t 104.2 |
| **Lip still outlined on a spent wave** | 24% → **0** | 24% → **0** | 24% → **0** | 24% → **0** | 24% → **0** | 62% of the width; live at max, seed 5, t 115.2 |
| **A bar of ink opening along a spent crest** | 22% → **0** | 22% → **0** | 22% → **0** | 22% → **0** | 22% → **0** | 15 px thick over 81% of the width; energy 1, seed 24, phase 0.83-1.00 |
| **Sand marks drawn on top of the water** in an overrun | 7% → **0** | 7% → **0** | 7% → **0** | 7% → **0** | 7% → **0** | 15 marks; live at max, seed 1, t 125.2 |
| **Stubs** (item 2): the hook pops in as a short heavy tick at the edge where the peel starts | 1% → **0** | 2% → **0** | 2% → **0** | 3% → **0** | 7% → **<1%** | 34 px long at the left edge; phone, live at max, seed 5, t 112.6 |
| **Knots**: a stroke folded over itself | 0 → **<1%** | 0 | 1% → **0** | 5% → **0** | 100% → **0** | phone: every sand mark is a smudge, and the foam outline folds |
| **One weight all along** (item 4): a long stroke whose width varies less than 2.5 times within half a frame height | 100% → **0** | 100% → **<1%** | 100% → **<1%** | 100% → **1%** | 0 | 1.5 times; every state on the four wide frames |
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

All of it is in `scene/beach-brush.js`.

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
trees at three viewports: 0 differences in 565,354, 543,714 and 856,568 operations. The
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
  draws. A spent crest is still the likeliest of them (2%).

## 5. Proposal for item 5: the composition should follow the frame's shape

**Nothing here is built. It needs a ruling.**

![now and proposed, at five aspects](img/beach-composition-proposal.png)

**The rule: on a frame wider than 4:3, bring the camera closer.** Draw the beach as if the
frame were taller by `z = 1 + 0.4 × (aspect − 4/3)`, never more than 1.30, and let the
extra dry sand fall off the bottom. The sea, the waves and the strokes all grow together.

| | zoom | waterline | normal high-water | dry sand below it |
|---|---|---|---|---|
| 21:9 | 1.30 | 40% → 52% | 60% → 78% | 40% → 22% |
| 16:9 | 1.18 | 40% → 47% | 60% → 71% | 40% → 29% |
| 16:10 | 1.11 | 40% → 44% | 60% → 66% | 40% → 34% |
| 4:3 and taller | 1.00 | unchanged | unchanged | unchanged |

**Why this one.** The wave gets bigger as well as lower, which is what a wide frame is
missing. Two others were considered. Sliding the shoreline down without a zoom leaves the
wave the same thin band under a deeper black sea. Stretching only the sea changes how far
apart waves travel, and so when they break.

**What it would cost, said before it is made:**

- **It moves the published edge in pixels.** The mapping lives in `beach-shore.js`, so the
  drawn edge and both queries move together and stay one curve: about 130 px down on a
  2560 x 1097 screen, 77 on 1920 x 1080, 38 on 1440 x 900. Nothing in the simulation
  changes; the same swash in beach units lands at a different height. Birds and sand
  marking are cheaper to build after this than before it.
- **Big waves run off the bottom of a wide frame**, because there is less beach to cross.
  This is the real cost. Share of time the foam edge is below the frame, at its middle
  (180 moments, three seeds):

  | set energy held at | now | 16:10 | 16:9 | 21:9 |
  |---|---|---|---|---|
  | rest | 0% | 0% | 2% | 4% |
  | mid | 0% | 3% | 6% | 22% |
  | max, scrolling all the time | 5% | 32% | 38% | 48% |

  An untouched beach is hardly affected. While someone is scrolling hard on a very wide
  screen, the edge would be out of sight about half the time, which matters to birds.
- The sand marks have to be laid out again so that they stay in the strip still showing.

**If that cost is too high,** the same rule capped at 1.15 keeps most frames in view and
gives up about half of the effect on 21:9 (waterline at 46% instead of 52%). Shortening
the biggest runs to fit would also solve it, but that changes the swash itself, which this
audit was told not to touch.

The picture was drawn on a scratch copy with two edits, the zoom and the sand marks.

## 6. Checks

`tools/verify-scene.mjs` has a `look` section: one check per defect class above, read off
the drawn paths over a fixed quarter of the sweep, one that the inked foam edge is the
published edge wherever there is water behind it, and one that `brush()` still draws what
scene 4 was built on. Each has at least one mutation that must redden it.

162 of 162 on this branch, with no edit to any check that was there before. The one-edit
mutations are run in two halves, because the browser half takes minutes each: all 90 against
the Node checks, then the 41 that touch the drawing or claim a browser check on the real page.
