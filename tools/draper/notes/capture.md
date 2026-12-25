# M10 part A: fabric capture → fabric card

Dec 25, 2026. Files: `draper/capture.js` (pure), `draper/page-capture.js` (the "fabric" tab), one line in `draper/panels.js`,
`tools/draper/checks/capture.mjs` (Q1–Q40, 28 checks), `tools/draper/e2e/capture.mjs` (EQ1–EQ19 at folded and unfolded).

## What was built

- A protocol of five tests (`PROTOCOL`), each shown on the tab with what to do:
  1. **Weight**: grams and the two sides of the piece → g/m² (`weightGsm`).
  2. **Stretch and recovery**, along and across: marks 10 cm apart (or another length), pulled, read, let go, read again
     (`stretch`). Pulled by hand, or with a weight hung from a strip (`loadPerMetre`: 500 g on 5 cm = 98.1 N/m).
  3. **Bending**: a strip over the table edge. Typed (half the overhang at the card's 41.5° slope), or measured on a picture by
     five taps: a point on the table, the table edge, the tip, and the two ends of a known length (`overhang`, `bendingLength`).
  4. **Drape coefficient** (optional): typed, or the shadow of the card's own circle test tapped round on a picture
     (`outlineArea`, `drapeCoefficient`). Left out, it is estimated (`drapeEstimate`) and flagged.
  5. **By eye and hand**: frays, runs, sheer, nap as yes / no / not checked; thickness and friction optional.
- A **photo or a video** may be chosen. A video is shown with the browser's own controls; "use this frame" takes the frame on show.
  The picture is opened from the device as an object address, drawn into a canvas in memory and never read: the only thing taken
  from it is where the user taps. It is not kept, not put in the project, and gone after a reload (EQ19). Q40 reads both files for
  any call that would read pixels or turn the picture into bytes.
- Taps are placed with the pencil (a finger scrolls the page; a tick box lets a finger tap instead). Holding and sliding shows a
  4× magnifier. A placed point can be dragged.
- `buildCard` makes a card that `draper/sim/card.js`'s `readCard` accepts. It refuses, by name, a card without a name, a weight,
  both stretches and one bending length. The card carries, beyond the documented fields:
  - `capture.how`: for each number `taps`, `typed` or `assumed`;
  - `capture.assumed`: the fields that were not measured; the same list is in `source`;
  - `capture.flags`: the yes / no answers; `capture.thickness_mm`;
  - `note`: only the things that are so ("Frays. Sheer."), because `draper/rules.js` looks for those words there.
- The tab shows each number as it is typed, the card as lines with how each was got, what was assumed and why, and which yes / no
  question was not answered. "add to this project" puts the card in the project under a chosen role (replacing the card of that
  role, and saying so in the list) and tells the layout about a nap (`project.stock[role].nap`). "save the card as a file" writes
  an `em-fabric-cards` file that `unbundle` reads back.
- Kept on the device: the typed numbers under `draper.capture`, the cards made under `draper.cards` (the "new" tab offers them).

## Accuracy, stated

The geometry is a two-point scale with no perspective correction. It holds only when the camera looks square at the plane the
strip and the reference lie in.

| Source of error | Size |
|---|---|
| A tap, with the magnifier | taken as ± 3 picture px (`TAP_PX`); `overhang` returns ± degrees, ± cm and ± % from this |
| Droop angle, two 200 px lines | ± 1.7°, which is 2 to 4 % of the bending length (Q12) |
| Camera 10° off square | lengths across that direction read 1.5 % short; 20° off, 6 % |
| Reference 5 cm nearer than the strip on a 50 cm shot | lengths read 10 % long |
| Overhang taken from the picture instead of typed | about 3 % more (straight distance × (1 + 0.07 θ²)) |
| Droop outside 25° to 60° | flagged as less sure; outside 10° to 75° refused |
| One picture, all together | about ± 5 to 10 % on the bending length, against ± 2 to 3 % for the card's 41.5° slope |
| Drape estimate from bending lengths | ± 10 points; always flagged |
| Shadow outline by taps | the taps' own ± % is shown; a lobed shadow tapped with few points reads low |

The page shows the tap error only and says that a camera not square to the strip adds to it. Nothing measures the camera's angle.

## Assumed values (all flagged on the card)

| Field | When | Value |
|---|---|---|
| `stretch.load_N_per_m` | pulled by hand | 98.1 N/m. The simulator's stretch stiffness rests on this guess. The rules only read how far the cloth stretches. |
| `recovery_pct` | no reading after letting go, or no readable stretch | woven and lace 90 %, knit 85 % |
| `stretch.*_pct` | under what a ruler reads (0.5 mm) | half a millimetre over the marked length (0.5 % on 10 cm) |
| `bending_length_cm` | only one direction measured | the same both ways |
| `drape.coefficient_pct` | circle test not done | Cusick's regression as quoted in `draper/sim/card.js`, shear angle assumed 8° woven, 12° lace, 15° knit |

## Known gaps

- A hand pull is not a load. The card format wants stretch at a known load, so a hand-pulled card is weaker for the simulator
  than for the rules. The tab offers the hung weight as the better way; it does not insist.
- Bias stretch (optional in the card) is not in the protocol.
- The magnifier is the only zoom. There is no pinch zoom on the picture as the trace tab has; its canvas code is private to
  `page-trace.js`.
- Video is only tried with a webm recorded in the test browser. A phone's .mov depends on the browser that opens it.
- Nothing checks that the card is within reach of the simulator's tuner ("Some cards are out of reach" in `docs/fabric-card.md`).
- `kind: 'lace'` is new as a value. `readCard` allows any text.

## Decisions for Eva

1. **A hand pull is written as 98.1 N/m, flagged.** The other way is to refuse a card without a hung weight.
2. **Only the pencil taps the picture** unless the box is ticked, as on the rest of the page.
3. **The drape coefficient is estimated when the circle test is skipped**, with an assumed shear angle by kind. The card needs the
   number; the estimate is ± 10 points and the simulator's dial is set from it.
4. **A tap is taken as good to 3 px.** Not measured.
5. **Adding a card replaces the card that has the same role** in the open project.
6. **Photos are not kept at all**, not even on the device. Repeating a test means taking the picture again.

## Changes needed from the page owner

- `docs/fabric-card.md` does not mention `capture`, `note` flags, or the hand-pull assumption. A short section would do; I did not
  edit it.
- `draper/page-project.js`'s card picker lists the invented cards and the /draper-sim ones, not the cards kept under
  `draper.cards`. The "new" tab reads them; the project tab could too.
- A shared tap-and-zoom canvas (from `page-trace.js`) would give this tab pinch zoom.
