# /hand — panel geometry and per-screen calibration (Dec 22)

The durable memory of this session. A fresh session reads this FIRST and resumes from **NEXT**.

**NEXT:** Eva, on the Duo: unfold, open a prompt, calibrate the inner screen against a ruler when it asks, then fold and
turn once with a prompt open. If anything is off, `/hand#/diag` → copy report (it now prints the measured layout viewport,
the reported screen beside the key in use, and whose scale is in use).

## What was wrong

1. **Both screens had one key.** Safari on the Duo goes on reporting the OUTER screen (`screen.width` × `height` 466 × 678)
   with the phone open. This is from search summaries of several independent write-ups (dev.to, a GitHub issue on
   leeguooooo/iphone-use, viewport.al); the pages themselves could not be opened from here, and it fits Eva's export
   exactly. The calibration was keyed on that report, so the inner screen used the outer's calibration and looked calibrated. It also explains Dec 16, when the page thought the unfolded phone was the outer screen.
2. **The panel was computed from `visualViewport`, once per event.** 49 × 135 mm is the inner screen UPRIGHT under the old
   half-screen split (half of 669 px less 5 mm). After the turn, that value was written into CSS as pixel numbers and nothing
   looked again.
3. **The crease was assumed the wrong way round.** The outer screen is half the inner one (466 × 678 against 669 × 951), so
   the crease halves the LONG side: sideways it runs DOWN the middle. The old layout split the sideways screen into top and
   bottom to keep the crease off the lines; every sideways line crossed it anyway.
4. **A pen lift that never arrives left the surface deaf**: with a stroke still open, every later pen-down was ignored until a
   reload. This is a likely cause of "will not accept ink at all", with the stale panel; not reproduced on the device.

## What changed

- **Layout.** The writing view is laid out by CSS from the window itself; no pixel number is written unless the canvas is kept
  to one side of the crease. Sizes are read off a fixed element (`#viewProbe`), and a ResizeObserver on it and on the surface
  notices a change even when no event is sent. The parts that settle late are looked at again at 150, 500 and 1200 ms.
  A pen landing on a surface that has moved lays the page out first.
- **The canvas takes the whole window under one short bar** (Eva, item 3). Settings can still keep it to one side of the
  crease, with the split now on the correct side. Sideways, about 158 mm and 6 rows; it was 158 mm and 3–4 rows. Upright,
  111 mm and 9 rows; it was 50 mm. *Placement: this replaces the Dec 14 "canvas is one half or one segment" default, whose
  reason (keep the crease off the lines) the old split never achieved. The lines cross the crease sideways, as they always did.*
- **Which screen** (`resolveScreen`): a window that does not fit the reported screen is on the other one. Keys: `466x678@3`
  outer, `669x951@3` inner.
- **Calibration prompt** over the surface on a screen never measured, naming the borrowed scale. "Write anyway" is one tap,
  remembered for that visit, so the Dec 16 rule stands: a wrong reading of the screen cannot lock the page.
- **`scale` on every attempt, specimen and draft**: `{ key, pxPerMm, source: measured | borrowed | guess, from, at }`. (Not
  `calibration`: on an attempt that already means a signature session that sets the time limit.) Specimen exports carry it, the
  layout, and every screen measured. Older records are worked out from their surface size and marked `inferred`; the catalogue
  report counts them.
- A calibration made before Dec 14 (no screen named) is borrowed, never measured.
- **Unfinished writing keeps its own layout and scale.** Drafts are filed per screen AND way up; calibrating with writing on
  the page does not move its lines or relabel it.
- A fold while the ruler is open switches the ruler to the new screen (it would have saved one screen's scale as the other's).

## The Dec 18 export: were the specimens on a borrowed calibration?

**Yes, all 179.** The scale was 6.03 px per mm under the outer screen's key. The export (see `docs/hand-measurement-check.md`)
holds 112 sideways specimens, 951 px wide, and 67 upright ones, 304 px wide. 951 px does not fit a 466 × 678 screen. 304 px is
the old half-panel of a 669 px wide window; on the outer screen that panel was about 203 px. So both groups are the inner
screen. (Eva's note says every surface was 951 wide; the 67 upright ones are not, and the conclusion holds for them too.) The
file is not in this container, so this is read from the recorded aggregates, not re-run. One caveat: because both screens shared
the key, the key alone cannot prove WHICH screen the ruler was held to.

**Survive (no millimetre in them):** every multiple of the ruling or of her x-height (0.815, 0.924, 0.09 float, 2.60×, 1.57×),
every slant, shape scatter, spacing, construction, distinguishability, counts, scores, speeds in x-heights a second, the
chooser's fit and ranking.

**Rest on the borrowed scale:**

| where | figure |
|---|---|
| `hand-measurement-check.md`, `hand-xheight-reconciliation.md` | x-height 3.26 mm; float 0.36 mm; the 3.56 / 3.26 mm set against the paper sheets |
| the ruling itself | "4 mm": 24.1 px, so 4 mm only if 6.03 is right for the inner screen |
| the catalogue's report | every "mm" column, mm per second, and the paper comparison |
| the specimen export | every SVG path (`unit: mm`), its `xHeightMm` and viewBox |
| `config` / `surface.panel` | canvas and panel widths in mm |

The Dec 16 millimetres (`hand-catalogue-plan.md`: 3.0 mm body, m and n 3.02 mm, tops 7–11 mm) came from an earlier export of
the same phone and are under the same doubt; which screen they were written on is not recorded here.

**How far off? Probably very little.** Apple's specifications give the inner screen as 1878 × 2670 px at 430 ppi. If 951 CSS px
span the 2670, that is 6.030 px per mm, against the outer's 6.037 (1398 × 2034 at 460 ppi, 3×) and Eva's 6.03. On those
numbers the borrowed scale is right to about 0.1 %. That is arithmetic on a spec sheet, not a measurement: the ruler decides.
If it reads P on the inner screen, multiply every millimetre above by 6.03 / P.

## Gate

- **S35**: which screen, whose scale, old records, the export. **S25** restated for the crease and the whole-window default.
- **P35**: a Duo as Safari presents it — the reported screen stuck on the outer one, `visualViewport` stale, and NO event sent.
  Folded, inner upright, inner sideways, and all six transitions between them. In each: the canvas that takes the pen, the
  painted extent of the rules, and the host are one rectangle inside the window; the panel and rows are that layout's; the hint
  shows only upright; the pen writes at the end of the last line. Then a fold mid-stroke, a lost lift, the borrowed and measured
  records, and a fold with the ruler open.
- Headless Chromium stands in for Safari: P35 proves the page's logic under those conditions, not the phone.

## Log

- Dec 22: built. The first name for the new field was `calibration`; it collided with the signature sessions' flag and would
  have lifted the time limit from every attempt. P28's "no page errors" caught it; the field is `scale`, and P35 holds that an
  attempt carries no `calibration`.
