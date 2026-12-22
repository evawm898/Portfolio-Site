# /hand on the iPhone Duo — device plan (Dec 14)

The durable memory of this run. A fresh session reads this FIRST and resumes from **NEXT**.
Target: the iPhone Duo, iOS 27.2+, Apple Pencil (USB-C). Until now /hand was written device-agnostic and
has never run on the hardware. Nothing in this run can be measured on the device from here: every number
that depends on the hardware is surfaced in `/hand#/diag` for Eva to read and report back.

Checkpoints ride inside each PR (this session may push only its own branch), not as direct commits to
`main` as the Dec 3 run did.

**NEXT:** nothing in code: Eva opens `/hand#/diag` on the Duo (both screens, upright and sideways, folding with it open) and sends the screenshots or the copied report. What it measures decides the open numbers below.

**[Dec 22: SUPERSEDED in part by `docs/hand-panel-and-calibration-plan.md` — the crease runs DOWN the middle sideways, not across;
the canvas takes the whole window by default; Safari's reported screen is not trusted.]**

## Backlog

| # | Item | Status | PR / squash sha | Notes |
|---|------|--------|-----------------|-------|
| 1 | Pressure: detect per stroke, `pressureSupported` on every attempt and every capture session; the specimen export omits pressure where unsupported (schema 2); scoring proved not to read pressure. Sample rate measured and stored, never assumed | done | #624 `4d7c879` | S24, S8 (+4), P14 (+1), P28; 9 mutants |
| 2 | The fold: writing views landscape only (prompt to rotate), the canvas confined to ONE viewport segment (Viewport Segments API: `window.viewport.segments`, the `*-viewport-segments` media features and `env(viewport-segment-*)`), fallback = half the viewport minus a margin on a touch screen; the outer screen offers no drills; calibration kept per screen, re-prompted when the scale could have changed | done | #627 `5daa62e` | S25, P9 (rewritten for a stacked fold), P29; 12 mutants |
| 2b | **Eva's amendment (Dec 14): TWO MODES.** Folded (outer, 5.4 in) = phone mode: today's lesson and progress, streak and target, charts, lesson select, settings, the capture queue; no drills. Unfolded (inner, 7.6 in, landscape) = tablet mode: the writing surface in one segment, drills, capture, the superimposition feedback, replay. Switch automatically on fold, unfold and rotation; state survives: a drill interrupted by folding resumes where it was and never discards strokes; a fold mid-stroke must not corrupt the sample array (tested). Working target for the writing panel, to be confirmed on /diag: ~135 mm usable width, ~3 ruled lines at 4 mm x-height — if the device measures materially smaller, REPORT the numbers; never shrink the x-height (the ruling size is a scoring input, not a layout variable) | done | #628 `bec1e5f` | S26, P30; 9 mutants |
| 3 | `/hand#/diag`: one screen to open on the Duo and screenshot back (pointer types, pressure and tilt ranges, measured rate, coalesced per move, DPR, visual viewport, segments from every source, safe-area insets, orientation, px per mm, and a scribble box that checks stored samples against drawn vertices) | done | this PR | P31; 2 new mutants, 2 ink mutants also caught by the diag |

## Decisions made here (not rulings — Eva may overturn any)

- **Pressure "supported"** = some stroke's pen-down samples carry more than one distinct pressure value.
  A sample with pressure exactly 0 is not counted: a pointerup reports 0 on every device, so counting it
  would make a constant stream "vary" at every lift.
- **The full-data backup (`em-hand` v2) stays verbatim**: it round-trips every stored record, pressure column
  included, and each record now carries `pressureSupported` beside it. Only the CAPTURE export (the one a font
  tool reads) drops the column.
- **Which half gets the canvas**: the second segment (the lower half when sideways), with the prompt and
  buttons on the first; a setting flips it. With no segments reported, the same split on a touch screen;
  on a desktop browser (no touch, no segments) the whole window, as before.
- **Fold margin with no segments reported**: 5 mm either side of the middle — an assumption about the crease,
  shown on /diag so it can be checked on the hardware.
- **The outer screen** is told apart by its measured size (calibrated diagonal under 165 mm, the midpoint of
  the stated 5.4 in and 7.6 in), or by a mark Eva sets on /diag, or as the inner screen when segments are
  reported. Unknown until one of those exists.
- **A screen** is keyed by its CSS size (sorted, so rotation keeps the key) and devicePixelRatio. A new key, or
  a visual zoom other than 1, means the physical scale could have changed: drills ask for calibration again.

- **Auto-resume**: unfolding resumes a drill that is still the open route (the gate lifts, the strokes return). A drill
  left for another page while folded is not navigated back to: home lists it under "Unfinished" with a link (tablet)
  — moving the reader off a page they chose is not done for them.
- **"Short of the target"**: more than 10 % under 135 mm wide, or fewer than 3 rows at 4 mm, judged at 4 mm whatever
  the x-height setting. The drill's note then gives the numbers; the attempt stores `surface.panel` either way.

## Waiting on the device (read off /diag)

- Does Safari on the Duo report segments at all, and from which source? If none, the 5 mm fold margin is a guess.
- Pressure: confirm "does not vary" with the Pencil (USB-C); tilt ranges; altitude/azimuth reported or not.
- The sample rate (stored) and the pointermove rate; coalesced per move.
- Each screen's CSS size and DPR (the screen keys), and whether folding changes them (if both screens share a key,
  calibration cannot tell them apart and the outer screen must be MARKED on /diag).
- The writing panel in mm against ~135 mm and ~3 rows at 4 mm. If materially smaller, the numbers go to Eva; the
  x-height is not changed.
- Safe-area insets sideways (the notch side), and whether the page's toolbars eat height.

## Gate

```
node tools/verify-hand.mjs                    # part 1 (Node) + part 2 (Chromium)
node tools/verify-hand.mjs --no-browser       # part 1 only
node tools/verify-hand.mjs --negative-control # every mutant must fail the check that names it
```

## Invariants — never regress

All of `docs/hand-build-plan.md`'s, and: nothing scores pressure; no number about the hardware is assumed
where /diag can measure it.

## Log

- Dec 14: plan created. Baseline `a9cf2e4`: part one 235 passed, the whole gate 356.
- Item 1: scoring reads only x and y (its first step, `prepStroke`, keeps `[s[0], s[1]]`) — S24 holds it to that at
  run time. Two mutants were blind on their first run and the fixtures were at fault, not the code: the rate fixture's
  answer was 240 Hz, the very number the "assumed rate" mutant writes, and the scoring mutant read a pressure that the
  engine had already dropped. Both fixed; every item-1 mutant caught.
- PR #624's first CI run: the gate passed (375) and the negative control was cancelled at the 45-minute job limit
  (it printed nothing before the cancel). Cause: S24 rescores 114 fixtures three times, part one went 11 s → 21 s, and
  part one runs once per score mutant (65). Fix: under a score mutant S24's rescoring runs only when the mutant names
  it (the page mutants already run only what they name), and CI runs the control as a 4-shard matrix
  (`--shard=k/n`, slices of each list by index; every page anchor still checked in each shard). All 65 score mutants
  still caught locally. No frozen tag is owed (the ten tags absent from the remote are the declared refusals), so the
  workflow edit costs nothing outstanding.
- Item 2: headless Chromium cannot emulate a fold — `Emulation.setDisplayFeaturesOverride` is accepted and changes
  nothing (no segments, no media match, no env values) — so P9 injects `window.viewport.segments`, and the CSS-side path
  (media features + env()) is exercised on the device only. Screen size and DPR CAN be emulated (CDP device metrics),
  but that fires no event at all (no resize, no resolution change), so P29 sends the resize a real fold would. The page
  watches the resolution too, so a display-scale change with no resize is still noticed.
- Item 2b: the first draft filed a fold-cut stroke under the screen the page had just switched TO (the cut happens inside
  the resize that follows the switch), so a reload found no draft for its screen. Strokes now carry the key of the
  screen they were written on. P30 caught it.
- Rebuilt each PR on main after the previous squash. #628's first CI run was red on the new site-wide `mobile` gate
  (merged with #626 meanwhile): tablet mode's whole-line "Today" link was a 468×15 control, over hand.html's declared
  M3 ceiling of 1. It is a 44 px block link now (M3 back to 1, the declared `a.hd-back`); the PR 3 tree reads the same.
