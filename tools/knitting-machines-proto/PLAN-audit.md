# /knitting-machines — full audit and repair (Eva, Dec 22)

Checkpoint file. A session that picks this up reads this first, then `git log origin/main -5 -- knitting-machines*`.
Rules: one PR per phase, against `main`, from `claude/wizardly-brown-n1vq7u`. Each PR passes the palette gate, a green
deploy preview, `verify-page.mjs`, `check-geometry.mjs` and `check-logic.mjs`, and the session merges it.
"No clipping" is only ever claimed from `check-geometry.mjs`.

Purpose of the page: someone who has never seen inside a knitting machine understands how yarn is held on the needles
of each bed, and when and why loops have to be transferred.

## Status

| Item | State | Merge |
|---|---|---|
| 1a `check-geometry.mjs` (yarn/steel, yarn/yarn, bunching, length, snaps, layout; 3D and 2D) | done | `e77f886` (#680) |
| 1b `check-logic.mjs` (per-needle state model, machine rules, drawn = model) | done | `e77f886` (#680) |
| 1c front bed against ≥ 2 sources, mismatches listed (F1 to F11; corrected with the rebuild in item 2) | done | `e77f886` (#680) |
| 1d starting counts recorded below | done | `e77f886` (#680) |
| 2a the yarn solved offline, clip by clip (`solve/README.md`) | done | PR 2 |
| 2b every animation of needles and yarn rebuilt on one state model; F1 to F14, M1 to M11 corrected | done | PR 2 |
| 2c both checks at zero over everything; slow visual pass at 1280 and 390, with and without WebGL; five rules added | done | PR 2 |
| 2d `verify-page.mjs` rewritten, notes list checked, dead code out, palette and mobile gates | done | PR 2 |
| 3 teaching clarity, fresh-eyes loop | open | |
| 4 facts, captions, cross-references, order, concision; word count | open | |

## Starting counts (Phase 1)

Measured on the page as it was at `d72f7e3` (Dec 22).

**3D, `check-geometry.mjs --3d`: 41,857 violations** in 62,658 drawn frames. One violation is one pair of parts (or one yarn) breaking one rule over one stretch of time.

| Animation | steel | yarn | bend | corner | segment | snap | length | total |
|---|---|---|---|---|---|---|---|---|
| Animation 1 | 203 | 49 | 36 | 40 | 63 | 90 | 22 | 503 |
| Animation 1, one after another | 239 | 230 | 57 | 218 | 71 | 151 | 24 | 990 |
| Animation 1, take-down off | cannot be drawn: the page throws `RangeError` | | | | | | | |
| Diagram C | 1 | · | · | · | · | · | · | 1 |
| Animation 2 · knit tuck miss transfer | 34 | 12 | 35 | 32 | 24 | 18 | 3 | 158 |
| Animation 2 · knit knit miss tuck | 41 | 26 | 61 | 23 | 14 | 28 | 7 | 200 |
| Animation 2 · tuck tuck knit transfer | 29 | 4 | 31 | 58 | 25 | 18 | 2 | 167 |
| Animation 2 · transfer transfer tuck knit | 30 | 15 | 33 | 20 | 19 | 22 | 4 | 143 |
| Animation 2 · transfer knit miss miss | 12 | 34 | 13 | 16 | 4 | 30 | 6 | 115 |
| Animation 2 · tuck transfer miss knit | 46 | 35 | 17 | 23 | 43 | 28 | 3 | 195 |
| Animation 3 · hold | 186 | 85 | 47 | 14 | 18 | 452 | 23 | 825 |
| Animation 3 · transfer | 12 | 15 | 15 | 4 | 3 | 17 | 26 | 92 |
| Animation 4 · stripes 2 | 191 | 402 | 322 | 96 | 371 | 411 | 47 | 1840 |
| Animation 4 · stripes 3 | 193 | 402 | 322 | 96 | 371 | 411 | 47 | 1842 |
| Animation 4 · intarsia 2 | 273 | 390 | 243 | 97 | 350 | 431 | · | 1784 |
| Animation 4 · intarsia 3 | 341 | 521 | 193 | 85 | 411 | 471 | · | 2022 |
| Animation 4 · intarsia 4 | 349 | 462 | 137 | 85 | 407 | 465 | · | 1905 |
| Animation 4 · plating | cannot be drawn: the page throws `RangeError` | | | | | | | |
| Animation 5 | 7437 | 1391 | 612 | 3 | 108 | 646 | 592 | 10789 |
| Animation 5, zones | 9540 | 1036 | 284 | 2 | 24 | 305 | 1262 | 12453 |
| Animation 6 | 57 | 80 | 76 | 20 | 13 | 101 | 153 | 500 |
| Animation 7, four beds | 393 | 204 | 224 | 224 | · | 926 | · | 1971 |
| Animation 7, two beds | 386 | 159 | 115 | 109 | · | 819 | · | 1588 |
| Animation 8 | 94 | 39 | 205 | 165 | 42 | 27 | 46 | 618 |
| Cast-on | 91 | 48 | 15 | 17 | 35 | 46 | 11 | 263 |
| Bind-off | 87 | 182 | 170 | 27 | 15 | 155 | 257 | 893 |
| all | 20265 | 5821 | 3263 | 1474 | 2431 | 6068 | 2535 | 41857 |

**Layout of the 3D views, `--layout`: 632** at 1280 and 390 px (a label over a needle, a yarn or another label; a label or a part cut off by its panel).

| drawing | label on part | label on label | label cut | part cut | total |
|---|---|---|---|---|---|
| Animation 1 | 18 | · | · | 20 | 38 |
| Animation 1, one after another | 18 | · | · | 20 | 38 |
| Animation 1, take-down off | 10 | · | · | 20 | 30 |
| Diagram C | 19 | · | · | · | 19 |
| Animation 2 · knit tuck miss transfer | 20 | · | · | 4 | 24 |
| Animation 2 · knit knit miss tuck | 20 | · | · | 2 | 22 |
| Animation 2 · tuck tuck knit transfer | 20 | · | · | 4 | 24 |
| Animation 2 · transfer transfer tuck knit | 20 | · | · | 4 | 24 |
| Animation 2 · transfer knit miss miss | 20 | · | · | 2 | 22 |
| Animation 2 · tuck transfer miss knit | 20 | · | · | 4 | 24 |
| Animation 3 · hold | 29 | · | · | · | 29 |
| Animation 3 · transfer | 20 | · | · | 4 | 24 |
| Animation 4 · stripes 2 | 8 | · | 2 | · | 10 |
| Animation 4 · stripes 3 | 10 | · | 2 | · | 12 |
| Animation 4 · intarsia 2 | 8 | · | 2 | · | 10 |
| Animation 4 · intarsia 3 | 10 | · | 2 | · | 12 |
| Animation 4 · intarsia 4 | 12 | · | 2 | · | 14 |
| Animation 4 · plating | 8 | · | 3 | · | 11 |
| Animation 5 | 8 | · | 1 | · | 9 |
| Animation 5, zones | 10 | · | 1 | · | 11 |
| Animation 6 | 34 | · | · | 25 | 59 |
| Animation 7, four beds | 44 | 3 | 4 | · | 51 |
| Animation 7, two beds | 30 | · | 4 | · | 34 |
| Animation 8 | 10 | · | · | · | 10 |
| Cast-on | 22 | · | · | 2 | 24 |
| Bind-off | 31 | · | · | 16 | 47 |
| all | 479 | 3 | 23 | 127 | 632 |

**2D drawings, `--2d`: 161** at 1280 and 390 px (the fallbacks a browser without WebGL shows, and the drawings that are always 2D).

| drawing | label on part | label cut | drawing cut | bend | snap | total |
|---|---|---|---|---|---|---|
| 2D · actions | 4 | 2 | 1 | 12 | 1 | 20 |
| 2D · cycle | 8 | · | · | 8 | 1 | 17 |
| still · cycle · km-cycle__needle | 5 | · | · | · | · | 5 |
| still · actions | · | 2 | · | · | · | 2 |
| still · hold · km-hold__xfer | 16 | · | · | · | · | 16 |
| still · carrier | · | 4 | · | · | · | 4 |
| still · path-flat · km-path__svg | 3 | · | · | · | · | 3 |
| still · path-circ · km-path__svg | 2 | · | · | · | · | 2 |
| still · twobed | 1 | · | · | · | · | 1 |
| still · three | · | 2 | · | · | · | 2 |
| 2D · transfer | 18 | · | · | 1 | · | 19 |
| 2D · carrier | · | 10 | 1 | 9 | 1 | 21 |
| still · shaping | 1 | · | · | · | · | 1 |
| 2D · hold | · | · | · | · | 1 | 1 |
| 2D · twobed | 1 | · | 1 | 2 | 1 | 5 |
| 2D · garment | 10 | 6 | 1 | · | · | 17 |
| 2D · pathFlat | 3 | · | 1 | 1 | · | 5 |
| 2D · pathCirc | 2 | · | · | · | · | 2 |
| 2D · sideTension | 1 | · | 1 | 1 | · | 3 |
| 2D · circ | · | · | 1 | · | 1 | 2 |
| still · side-tension | 1 | · | · | · | · | 1 |
| 2D · increase | · | · | · | 1 | · | 1 |
| 2D · weftwarp | · | · | 1 | 9 | 1 | 11 |
| all | 76 | 26 | 8 | 44 | 7 | 161 |

**Logic, `check-logic.mjs`: 222**, one of them Animation 1 without take-down, which cannot be read because the page throws. The 73 notation panels agree with the independent model. "Model" is the page's own knitting program held to machine rules; "drawing" is the loops, needle heights and carrier read back off the 3D scene, needle by needle, against the intended sequence.

| What | Violations | Of which |
|---|---|---|
| model: Animation 7, 4 beds | 8 | cast-on 1, next pass 4, carrier 2, bind-off 1 |
| model: Animation 7, 2 beds | 3 | carrier 2, bind-off 1 |
| drawing: Animation 4 · stripes 2 | 23 | carrier place 12, carrier jumps 11 |
| drawing: Animation 4 · stripes 3 | 13 | carrier place 12, carrier jumps 1 |
| drawing: Animation 6 · the edge | 23 | feed 8, loop lost 8, story 7 |
| drawing: Bind-off | 35 | feed 14, loop lost 14, story 7 |
| drawing: Animation 3 · hold | 10 | carrier place 2, story 8 |
| drawing: Animation 1 | 4 | carrier place 1, feed 2, loop lost 1 |
| drawing: Animation 1, one after another | 13 | carrier place 1, feed 6, loop lost 4, story 2 |
| drawing: Animation 2 · knit tuck miss transfer | 13 | carrier place 1, feed 4, transfer 1, carrier 1, story 6 |
| drawing: Animation 2 · tuck transfer miss knit | 13 | carrier place 1, feed 4, transfer 1, carrier 1, story 6 |
| drawing: Animation 2 · transfer transfer tuck knit | 21 | carrier place 1, feed 8, transfer 2, carrier 2, story 8 |
| drawing: Animation 2 · knit miss tuck tuck | 5 | carrier place 1, story 4 |
| drawing: Animation 3 · transfer | 11 | feed 2, loop lost 2, story 7 |
| drawing: Animation 6 · the move | 4 | feed 2, loop lost 2 |
| drawing: Cast-on | 22 | carrier place 3, feed 9, loop lost 1, carrier 1, story 8 |

**Negative controls:** every planted fault is found (`--negative-control` on both checks).

## Counts after Phase 2

| Check | Before | After | Drawn moments after |
|---|---|---|---|
| 3D geometry, `--3d` | 41,857 | **0** | 12,586 |
| 3D layout, `--layout` | 632 | **0** | 1280 and 390 px |
| 2D drawings, `--2d` | 161 | **0** | 1280 and 390 px |
| Logic, `check-logic.mjs` | 222 | **0** | 12 programs, the cylinder, the sweater on 4 and 2 beds, the warp panel, the compound needle, 73 notation panels, 3 rule cards |

(Fewer frames than in Phase 1 because the animations are fewer and shorter; the steps are finer: 200 a pass and more, and wherever
two samples differ by a jump the check halves the step until it knows whether the jump is real.)

Negative controls: geometry 31 of 31 planted faults, 1 of 1 right record left alone; logic 73 of 73 and 20 of 20.
`verify-page.mjs`: 462 checks, all pass. Everything runs in under 12 minutes: 3D 140 s, layout 55 s, 2D 170 s, logic 100 s, the page 90 s.

**Rules the visual pass added**, each for something that looked wrong and had passed, each with a planted fault:

| Rule | What it says | What it found |
|---|---|---|
| `alike` | a loop nothing has touched yet looks like plain knitting (0.5 mm) | fabric already pulled out of shape by 1 to 4.5 mm before any needle moved, at the start of four animations |
| `stir` | yarn does not move while every needle, bed, carrier and guide stands still | the warp panel twitched at every join between rows |
| `dark` | no yarn among the needles is drawn at less than half its own brightness | yarn faded out at row ends, so a row seemed to stop in mid-air |
| `corner` in 2D | no stroke of yarn turns by more than 15 degrees at a point | sharp corners at the hooks of the loop map |
| `letter` | each letter is on its own loop from start to end, points at that loop, at a part of it you can see | letters lost on the way, letters pointing at the yarn in front of their loop (15 places) |

**Found on the way and fixed** (beyond F and M below): a tuck loop that slipped under the held loop inside the hook; loops that ended beside
the hook instead of in it (three clips; `solve/stages.mjs` now refuses such a clip); the bind-off ending with two loops and its
carrier parked over needles about to hand a loop across; the "next pass" rule card showing a transfer between needles that do not
face each other; the caption that a compound needle "can park a loop and still knit"; the carrier jumping 1.3 needles at a turn; cut
yarn ends drawn as hollow pipes; two Animation 1 and 4 programs that threw and could not be drawn at all; a player whose first frame
could step its clock below zero, which stopped Diagram D for good.

## Front bed: sources and mismatches

Checked against Spencer (*Knitting Technology*, 3rd ed.), Stoll patents US 4,713,948 / 4,827,739 / 4,505,134, Schieber
US 4,012,927, Shima US 6,799,443 / EP 0751248 / US 7,380,419, Groz-Beckert's flat-needle brochure and US 6,298,693,
Asahi EP 0235987, customs ruling HQ 958642, US 4,080,807, two dissertations (TU Dresden 2011, RMIT 2009) and CMU papers.
Every line below has at least two of them unless it says otherwise. F12 to F14 were found while Phase 2 rebuilt the drawings.

What the sources agree on: the beds stand 90 to about 104 degrees apart (45 each is the usual figure); the verge is the
gap-side edge of the bed, where the old loop is held as the needle rises and knocked over as it falls; the hook, its tip
and the latch are on the upper side of the needle, so a front-bed hook opens up and toward the operator; new loops are
drawn through old ones from the gap toward the operator, so the technical face lies against the front bed; order of
heights, low to high: knock-over, rest, tuck, clearing, transfer (delivering needle), the receiving needle going to about
tuck height; a missed needle stays at rest and the yarn floats on the gap side of the loop it holds.

| # | The page (before) | Sources | Correction |
|---|---|---|---|
| F1 | 3D beds 3.2 mm apart at a 5.08 mm pitch | 5 mm on a gauge-5 Stoll (Dresden p. 67); about one pitch (CMU) | gap 5 mm |
| F2 | at rest the hooks stand 2.1 mm proud of the verge | heads level with the knock-over edge (Spencer p. 212; Stoll training p. 17) | rest height lowered to the verge |
| F3 | the carrier's eyelet runs at z -6.15, past the back bed's verge | it hangs over the middle of the gap (US 4,505,134; US 4,827,739 fig. 5) | eyelet over the middle |
| F4 | yarn is laid while the needle is still at clearing height | on the way down, at about half the clearing height, below the hook and ahead of the open latch's pivot (Spencer p. 214; EP 0235987) | feed on the way down |
| F5 | the receiving needle rises 4 to 7 mm | to about tuck height (Spencer p. 174; EP 0751248) | raised to tuck height |
| F6 | Animations 3 and 6 put the receiving needle half a pitch to the side | the stems pass side by side, almost touching: about a quarter pitch from each other (Spencer p. 174; RMIT p. 28; US 4,012,927) | quarter pitch, to the operator's right |
| F7 | the transfer spring is drawn as a bump on both sides of the stem | one leaf spring on one side; the receiving hook goes up between it and the stem (US 4,012,927 fig. 4; US 6,298,693) | one spring, one side, with a shoulder to stop the loop |
| F8 | Animation 1 lifts every needle at once by default | the cams lift them one after another (Spencer p. 212) | a wave, always |
| F9 | knock-over is only 2.2 mm below rest, far too shallow for the 21 mm loop that is drawn | the stitch cam pulls the hook well below the verge; that depth is the loop length (Spencer p. 24) | depth from the loop length |
| F10 | 2D Animation 1 stands its bed at 40 degrees, the yarn-path drawing (D) far flatter, everything else at 45 | 45 degrees each side | one angle, 45, everywhere |
| F11 | "directly opposite" is said of needles that must pass each other | opposite in the count, a little to one side in the machine (F6) | said once, where transfer is taught |
| F12 | the flat drawings of the beds in section draw the hooks opening down, into the gap | the hook and latch are on the upper side of the needle (Spencer p. 212; Stoll training p. 17) | every hook opens up, on every bed, in 2D as in 3D |
| F13 | the page says the transfer spring is "the shoulder that opens a loop" | two parts: the shoulder on the stem lifts the loop, the leaf spring beside the stem holds it wide (US 4,012,927; US 6,298,693) | drawn as two parts in Phase 2; the sentence is corrected in Phase 4 |
| F14 | a tucked loop is drawn beside or under the held loop, whichever way it fell | like rings on a rod, two loops keep the order they came in, the youngest nearest the hook; in the fabric the tuck's head lies on the reverse of the held stitch (Spencer, the tuck stitch, quoted by Textile Learner). One source and a mechanical argument | the order is held in the solver, and the logic check reads it |

## Machine logic: sources and mismatches

Full notes with quotes and links: `research/four-bed-transfers.md`, `research/front-bed.md`.

| # | The page (before) | Sources | Correction |
|---|---|---|---|
| M1 | Animation 7: the rib's reverse stitches stay on the upper beds from row to row | they go up just before the knitting and come back down just after it, in the same stroke: leading system up, middle systems knit, trailing system down (US 4,905,483; US 4,100,766) | up, knit, down inside each pass |
| M2 | Animation 7: which upper bed holds them is not said | the front fabric's reverse stitches are knitted on the BACK upper bed, the back fabric's on the FRONT upper bed (US 4,905,483) | drawn and said that way |
| M3 | the "next pass, same direction" rule is given for every four-bed machine | one source, about two named machines (US 11,713,525); Stoll's manual shows the return on the reverse stroke | "in the next pass", with no direction |
| M4 | Animation 7's cast-on tucks neighbouring needles | every other needle on one bed, every other needle on the other coming back, then the skipped ones (CMU; Underwood p. 74; MIT) | four passes |
| M5 | Animation 7's bind-off just empties needles | the edge loop goes across, racks one needle, comes back onto its neighbour, both are knitted (Underwood p. 75; US 5,487,282) | a chain, worked along one edge and back along the other |
| M6 | Animation 7 parks carriers over working needles | parked just outside the fabric edge (Stoll M1plus p. 83), or kicked back (EP 0,872,587); never over needles that rise (Kniterate p. 44; MIT) | parked outside |
| M7 | Animation 4's stripes change carrier every pass | on one system a colour needs an even number of courses, so its carrier is back at the side it came from (Buck ch. V; UAL) | two courses each |
| M8 | Animation 2: the carrier crosses the needle standing up to transfer | a carrier cannot be where a needle is triggered (MIT; knitout spec); a system that transfers cannot knit (US 11,713,525) | knit pass, then a transfer pass |
| M9 | the join shown as whole tubes sliding over | the sleeve moves as two halves, back beds racking one pitch each way, then the body knits (US 6,655,175) | two moves, then the round |
| M10 | rack limits | 7 to 8 needles (Shima SWG091N2), 4 (Kniterate), 6 to 12 common (CMU), 1 to 2 with loops on both beds (US 11,713,525) | a range, not one number |
| M11 | knitting through stacked loops | 2 safely, 3 may fail (MIT); up to 3 tucks (Kniterate); up to 4 (Spencer p. 96) | both limits given, as section 15 does |

## Decisions and things left

- **Phase 2 replaces the yarn, it does not patch it.** The old loops were hand-shaped curves relaxed a little each
  frame. The new ones are solved offline: unstretchable yarn, needles, latches, beds and carriers as solid bodies, the
  machine's own cam timing. The solved motion is baked as clips one needle wide, and the page puts clips side by side from
  each needle's state, so a wrong state cannot be drawn. (A trial of the plain knitting clip, put back together for a row
  of seven needles, measures no contact violation at 468 moments.)
- What the page is made of now is said at the head of each module and in CLAUDE.md. One moment of one program (`Cloth.when(t)`) is
  drawn three ways: the 3D view, the loop map under it and the caption. Without WebGL the page paints the same scene itself
  (`knitting-machines-soft.js`), so the old hand-drawn fallbacks are gone.
- Animations 1, 2, 3, 6 and 7 show a whole row with its edges; 4, 5 and 9 show a piece of something wider, cut off square.
- Colours: knitted yarn petrol, the yarn being laid light teal, the loop being followed plum (letter A). With several yarns: A petrol,
  B plum, C indigo, D mint.
- Dropped: Animation 1's take-down switch and Animation 5's "seamless zones" (neither helped the page's two questions). Animation 3
  is about holding only; transferring is Animation 6. Animation 4 shows two carriers, two rows each; intarsia and plating are
  section 14's still figures.
- Left alone: the edge row's caption calls the sleeves "the sleeve on the left" and "on the right", since a left sleeve is the wearer's.
- The checks' own rules: a page that hangs or throws is reported as not measured, and an empty selection is an error, so
  neither can read as "no violations".

## After Phase 2: the views in perspective (Dec 26)

Eva, on the merged page: "The audit removed the 3D animations?" Nothing was removed from the 3D code, but Phase 2 drew every view with a
parallel camera, square on from the operator's side, and that reads as a flat diagram. The main view of every animation is now seen
in perspective, from the operator's left and above (Animations 1 to 4, 6, 7), from outside (5), over the whole machine (5, 8), and the
two needles of section 02 and the pair of section 16. Titles say "drag to turn". The yarn is the same solved yarn, so the geometry
counts do not move; the layout check passes at 1280 and 390 px, and without WebGL.

What Phase 2 did take out of 3D, because no yarn was solved for it: the cast-on and the bind-off (section 12, loop maps only), and
intarsia and plating (section 14, still figures). Each needs a scene of its own in `solve/` (bare needles and a gripper; a chain at an
edge; two yarns meeting at a join; two yarns in one hook), and the solver's scenes so far all stand between two plain neighbours.

## For Phase 3

At 390 px Animation 3's front bed has no name in the view from above. The four-bed side view is small at 1280 px with height to spare.
Animation 6's loop map marks the carrier's line although only its last pass lays yarn. In the loop map a knocked-over loop A
disappears at "Drawing the stitch"; it could stay, faded. Hooks or slider: a latch needle holds a loop on its hook or on its stem; only
a compound needle has a slider that can hold one.

## For Phase 4

Section 02: the transfer spring's sentence (F13), and a slider's loops: knitting cannot go on while the slider of the same needle, or the
transfer bed it serves, holds a loop (MIT; US 5,992,183). Section 03 uses racking, the back bed, parking, four beds and
carriers before they are taught; `aside#holding` mentions racking before section 09. Section 15 quotes "The simulator" without
saying what it is. Section 17 has placeholders. The glossary's weft entry names the wrong sections. Diagram F's card keeps two sources in brackets
that have no note. Yarn A is ink in section 14's figures and the notation and petrol in Animation 4. Word count "before": the page at `e77f886`.
After cutting citations: `node tools/knitting-machines-proto/notes.mjs --write`.

## Dec 26: the cast-on is back in 3D

Solved as its own scene (`solve/scenes/caston.mjs`, clip `caston.json`): eight empty needles, the yarn's end in a clamp.
The order changed to needles 2, 4, 6, 8, then 7, 5, 3, 1, then every needle knits: a row has to end on a needle that takes
the yarn, or it has nothing to turn round. `check-geometry` and `check-logic` read it like any other animation (both zero).
The bind-off has a 3D view since Dec 27 (five needles, `bindoff.json`, both checks at zero; recipe in `solve/scenes/bindoff.sh`).
Plating and intarsia have 3D views since Dec 27, in their §14 cards (`plating.json`, five needles, two rows; `intarsia.json`, six needles, four
passes). Plating: one carrier, both yarns through its one eyelet, yarn B a little behind and above yarn A; in every hook B lies nearer the
head. Intarsia: A across with a tuck on B's first needle, B across (that needle casts the tuck off with its old loop) with a tuck on A's
first needle, A back, B back. An order where each yarn knits there and straight back was tried and dropped: such a tuck has both legs on one
side and is not round its needle. The page shows the carriers one after the other and says so.
