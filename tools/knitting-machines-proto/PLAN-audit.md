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
| 2 every violation fixed, both checks at zero, 0.25x visual pass | claimed | |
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

## Front bed: sources and mismatches

Checked against Spencer (*Knitting Technology*, 3rd ed.), Stoll patents US 4,713,948 / 4,827,739 / 4,505,134, Schieber
US 4,012,927, Shima US 6,799,443 / EP 0751248 / US 7,380,419, Groz-Beckert's flat-needle brochure and US 6,298,693,
Asahi EP 0235987, customs ruling HQ 958642, US 4,080,807, two dissertations (TU Dresden 2011, RMIT 2009) and CMU papers.
Every line below has at least two of them unless it says otherwise.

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
- Front-bed corrections F1 to F11 and machine-logic corrections M1 to M11 are made in that rebuild.
- The checks' own rules: a page that hangs or throws is reported as not measured, and an empty selection is an error, so
  neither can read as "no violations".
