# /hand — never hard-block writing on device detection (Dec 16)

Eva, unfolded on the Duo, in the drill stage, saw the "unfold and turn sideways" screen and
rotating did not clear it. The page had decided, wrongly, that she was on the outer screen. She
cannot debug detection from the device and a session has no device, so the rule changes first and
the detection is investigated second.

## The rule (shipped in this PR, independent of understanding the detection)

1. **No gate.** `drillGate`, the `#drillGate` overlay, "write anyway" and "calibrate this screen"
   as a precondition are gone. Drills, capture and the feedback view are open on both screens, in
   any orientation, folded or unfolded, zoomed or uncalibrated. Detection may be wrong or absent
   (no Viewport Segments API, nothing returned); the page fails OPEN.
   - The screen role (outer / inner) is still computed and shown on `/diag`, but it is only a
     label. The `hd-phone` / `hd-tablet` classes remain on `<html>`; nothing reads them to refuse.
   - Zoom and an uncalibrated screen are *told* on the note under the surface, never refused.
2. **Orientation is a hint.** Upright with a short usable line (under 90 % of the 135 mm target;
   `layoutHint` in hand-device.js) shows one small note, "Turning sideways gives you a longer
   line.", with a dismiss button. `settings.hintTurnDismissed` keeps it dismissed. No modal, no
   empty state; the canvas is always there.
3. **One segment, sized to what is there.** When segments are reported the canvas is still exactly
   one segment (unchanged `planLayout`); the ruled lines span whatever width that gives (about
   77 mm upright on the inner screen). The drill's asked repetitions are not changed: scoring
   depends on them, and a row simply holds what fits.
4. **The configuration is recorded on every attempt and specimen** (`config`, built by
   `configRecord`): `folded` (true / false / null when the screen is unknown), `screen`, `screenBy`,
   `screenKey`, `orientation`, `segments`, `layout` rule, `panel`, `canvasWidthMm`,
   `canvasHeightMm`. Nothing guesses which configuration is better. **Not built:** the catalogue
   check of whether configuration predicts scatter. The data is now being collected for it.
5. **Diagnostics for the wrong detection** (`/hand#/diag`, "fold" section): segments count and
   each rect, the code path the layout took, orientation as the layout used it beside the window,
   media and `screen.orientation` readings (flagged when they disagree), the screen role with the
   reason it concluded (mark / segments / calibrated diagonal against the 165.1 mm split), the exact
   `config` that would be stamped, and the hint's state. All of it is in "copy report".

## Found while doing it

Writing is now possible on a second screen, and the draft store kept ONE draft per route, so
writing on the folded screen would have overwritten unsaved strokes stashed from the unfolded one
(the gate used to make that unreachable). A draft entry now carries the other screens' strokes in
`others`; saving, restoring and scoring act on the current screen's writing only.

## Likely cause (a hypothesis, not tested)

The message shown is the OUTER screen's text. The role comes from, in order: a mark set on /diag,
reported segments, then the calibrated diagonal under 165.1 mm. A calibration made at the wrong
scale on the inner screen (a diagonal under 165 mm) or a stale "mark outer" would produce exactly
this, with segments absent. The /diag "screen role concluded" row names which one it was.

## Gate

`node tools/verify-hand.mjs`: S25 (no gate exported, hint rule, configuration record), P29 (upright
is not refused, hint dismissal persists, another screen is not asked first, an outer-sized screen is
labelled and refused nothing), P30 (folded: not paused, home / capture / feedback open), P28
(attempt carries `config`). Mutants: the outer screen refusing again, the configuration dropped,
the hint returning after dismissal, the hint showing sideways, folded guessed.
