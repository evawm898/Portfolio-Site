# /bloom page health audit (Dec 16)

The tool is `tools/bloom-page-health.mjs` (its header says what it checks and what it does not). It loads the real
page in headless Chromium at a DESKTOP width (1440 × 900) and a PHONE width (390 × 844, touch, DPR 3). Three.js is
served locally and the webfonts are aborted, as in every bloom gate. It measures no geometry and reads no canvas.

Run it by hand: `CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium node tools/bloom-page-health.mjs` (both widths, every
phase). `--negative-control` reverts each fix this audit shipped and requires the check that names it to fail.

## 1. Results

Run on the tree of #640 (the layer ring follow-up) plus this branch's fixes.

| | desktop | phone |
|---|---|---|
| console errors / warnings / page errors / failed requests / HTTP ≥ 400 | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 |
| time to first settled build (median of 3) | 785 ms | 775 ms |
| states run (each a fresh page) | 21 | 21 |
| controls seen visible | 199 of 206 (with the sweep) | 185 of 206 (no sweep) |
| sections opened by a real click on the summary | every visible one, in every state | every visible one, by a tap, in every state |
| sliders swept to min and max (build settled, read-outs scanned) | 156 | not run (desktop covers it) |
| sliders typed into (click-to-type: in range, out of range, garbage) | 156 × 3 | not run (desktop covers it; see §5) |
| save → reload → load → save, default | file identical but for `savedAt`; STL 24,688 tris, byte-identical | same, byte-identical |
| same, lotus v12 (loaded as new: 9 of 9 named controls, 0 notes) | file identical; STL 52,246 tris, byte-identical | same, byte-identical |
| export at defaults | 1,234,484 bytes = 84 + 50 × 24,688; the read-out says 24,688 | – |
| layer ring read-outs (§3) | correct | correct |

**Typed values (desktop):** 156 of 156 in-range values set; 156 of 156 garbage strings ignored (value kept);
156 of 156 out-of-range values clamped to the maximum, silently. The silent clamp is a proposal (§4, P2), not a defect.

**Never visible in any state (7):** `infillBase` (parked and hidden by ruling), `textureSize` (shown only under the
retired PEBBLE / CELLULAR patterns), and five drawn-curve twins (`sepalOutlineCurve`, `sepalSpineCurve`,
`leafSpineCurve`, `leafOutlineCurve`, `leafletOutlineCurve`), which need their organ's CURVE mode. None is a defect.

## 2. Plain defects found and fixed

Each has a negative-control row (`FIXES` in the tool): the page is served with the fix reverted and the check that
names it must fail. `--negative-control`: PASS, 5 of 5 caught (four umbel read-outs, the shared-node line).

| # | What | Where | Check |
|---|---|---|---|
| 1 | The umbel's knot read-outs printed **"NaN mm across"** (and "a dome NaNx the stem"). They read `knot.radiusMm`, a field the knot record no longer carries (it has `widthMm`). Four read-outs: Type (single and compound), Florets, Rays. | `bloom-registry.js` | `bad-text` in the `umbel` and `umbel depth 2` states |
| 2 | A raceme with pedicels at **90°** printed **"Infinity"** in the SHARED NODE read-out. The offset is infinite there by the law (no leaf is seated), and the line still quoted the rods' offset as a number. It now says no leaf can be seated, in words. | `bloom.js` | `bad-text` in the new `raceme with vertical pedicels` state |

Fix 1 was in the parked overnight work-in-progress (`730f929`), reviewed here. That WIP also changed the sub-umbel's
"each ray-tip knot … mm across" clause to read the PLAN's knot; that was not a defect (the clause reads the BUILT knot,
which does carry `radiusMm`, and prints the emitted width), so the change was taken back out. The tool keeps an
expected-read-out check that the clause is printed (`readout-missing`). Fix 2 was found by this run's min/max sweep
(`pedicelAngle` at its maximum on the raceme). The panel gate's mutant anchor that quoted the old
umbel text is re-anchored (`the rays are shown at depth 1`).

## 3. The layer ring read-outs (Eva's Dec 16 rulings, #640)

Three layers, layer 2 owning 0.60 and layer 3 owning 1.30:

- layer 2: `0.90x the hub ring = 11.91 mm — Layer 2's OWN ring · asked 0.60x, built 0.90x (PUSHED OUT WITH THE RIM
  0.60x -> 0.90x: another layer's ring grew the hub)`; the slider shows 0.60.
- layer 3: `1.42x the hub ring = 18.80 mm — Layer 3's OWN ring · asked 1.30x, built 1.42x (moved out 1.30x -> 1.42x to
  keep a 1.60 mm gap, one ring floor, outside layer 1) · the HUB GREW 13.23 -> 18.80 mm to fit it`; the slider shows 1.30.
- the panel's LAYER RINGS and HUB GROWN lines say both.

The tool's `ring` phase asserts all of it (check `ring-readout`).

## 3b. Robustness of the tool itself

The first phone run lost its browser mid-run (Chromium closed under DPR 3 after about twenty states, then the run hit
the 30-minute background limit). The tool now relaunches a dead browser for the next state and reports it as a finding
(`browser-relaunched`) instead of dying. The second phone run (no sweep, no typed phase) ran clean with no relaunch.

## 4. Proposals (not done — wording, layout, read-out length, visibility)

- **P1. Over-long read-outs.** 31 slider read-outs run past 160 characters (desktop, the longest seen in any state or at
  any sweep end). Each is listed below with a draft trim beside it. The trims keep every number the read-out carries
  and drop the explanation, which could move to a tooltip or the help text.
- **P2. Out-of-range typed values clamp silently.** Typing 241 into a 0–90 slider sets 90 with no word. Proposal: flash
  the read-out with "clamped to 90".
- **P3. The umbel's Florets read-out still describes the retired knot** ("each rod continues … the knot a dome …"). The
  umbel junction is the swelling now (Oct 28). Proposal: rewrite it from the swelling's record.
  **RULED Dec 18 (Eva): fixed.** Every slider read-out that said "knot" says "swelling" now (Florets, Rays, Head, and
  the Type read-out's umbel and compound lines). The Type line no longer calls it "a dome … flaring into it below": it
  gives the swelling's width against the stem's, the figure the JUNCTION line already prints. Text only; the record's
  field is still called `knot`, and the four page-health plants anchor on the new wording.
  **And "boss" (RULED Dec 18, Eva: retire it too).** The boss went with the knot on Oct 28; Depth, Rays, Ray length,
  Ray angle, Pedicel and Angle now say "swelling" (a sub-umbel's is "each ray-tip swelling"). The crossing figure is
  the swelling's (`knot.crossMm`), and the angle's note says it sets where the rods root in the swelling, where it
  said the boss's band height. Text only; no gate anchors on this wording.
- **P4. Two read-outs that look inconsistent and should be checked by someone who knows the law**, not changed here:
  - `stamenCoilTurns` at 12 turns: "3.95–3.95 laid after each strand gathers — 12 of 12 CLAMPED … to 5.93–5.93 turns
    built". The laid and built figures differ with no word on why.
  - `lobedToothCount` with 6 lobes a side: "2 / 2 / 2 / 2 / 2 / 2 / 0 on the 13 lobes" lists seven numbers for 13 lobes.
- **P5. Phone.** Reported, never failed (`tools/verify-site-mobile.mjs` gates the site's own mobile rules in WebKit). No horizontal
  overflow (document 390 px in a 390 px window). Under 24 px: every range input is 18 px tall (1,535 sightings over 405
  scans), every tap-to-type read-out 13 px, nested section summaries 23 px, the auto-rotate box 13 × 13. Text under
  10 px: nested section summaries at 9–9.5 px (559 sightings) and the curve editor's captions at 9.5 px. Proposal: taller
  slider hit areas and 10 px nested summaries on the phone layout.

### P1: the over-long read-outs, with draft trims

**RULED Dec 18 (Eva): apply the trims. Applied** (`bloom-registry.js` only; the geometry and `bloom.js` are untouched).
Where a draft dropped a number the read-out carried, the number was kept in a short form: the infill onset range, the
leaf stub's share of the width, the braid's laid turns, the lobe count on the rim, the coverage in hours, the sepal
index at contact, the hub extent and arc reading, the floret floor's size. Every state word a gate reads stays
(CLAMPED, FLOORED, BUILT, SATURATED, NO ROOM, ALREADY ROUND, START PAST END, INACTIVE). Notes:
- `umbelFlorets` says "swelling" where it said "knot": the record it reads is the swelling's (P3 is otherwise open).
- `sepalTiers` (the NOT-built reason) and `sepalHeight` (the INERT reason) end on a sentence the geometry writes; it is
  not trimmed here.
- `layerRing`: only the FLOORED reason is shorter. The gap and push wordings are Eva's Dec 16 rulings and stay.
- P4's two read-outs keep the numbers that show the inconsistency.
- One panel-gate route changed with its read-out: route (aa)'s split and onset now read "N rounded, M already rounder"
  and "at a–b". The page-health plant `umbel-knot-width-pedicels` now anchors on "swelling … mm across".
- Measured after (the full desktop pass with the sweep and typed values, this container): **30 of the 31 are now at
  or under 160 characters**; `sepalTiers` reads 279, almost all of it the geometry's NOT-built sentence. The audit
  passes (0 defects, 0 findings) and its negative control catches 7 of 7; the panel gate passes. The page-health
  state "umbel depth 2" now expects "ray-tip swelling … mm across", and the panel gate's mophead route reads the
  shorter Florets wording ("N florets, …", "CLAMPED to k a ray: A asked, B built").

| control | chars | draft trim |
|---|---|---|
| `umbelFlorets` | 504 | 2 pedicels, 180° apart · roots run 1.74 mm past the base plane (4.24 mm round the axis), staggered 0.28 mm, overlapping · knot 7.20 mm across · florets may touch (declared) |
| `lobeCount` | 364 | 10 asked, 6 built (the ladder holds 6) · even: the notch at twelve is flattened · pitch 7.36 mm (floor 1.20) · 9/10/9/6 stations a period |
| `infillRound` | 358 | holes opened to their inscribed circle · 18 rounded, 2 already rounder · median roundness 0.998 · holes 99.3 mm², 74.4% solid |
| `leafTipShape` | 337 | 1.30 pointed · ends 0.10 mm across · the last 14.65 mm (24.4%) is the stub — CLAMPED; a wider leaf shortens it |
| `lobedRound` | 335 | 0.12x the pitch · built 1.11 / 0.82 / 0.79 / 0.80 / 0.80 / 0.80 mm · 3 sinuses SHRUNK · no effect above 0.137 |
| `pedicelAngle` | 333 | 35° ascending · top node 169.6 mm below the head (pushed from 19.2 mm) · still does not clear the head: the florets reach past the stem (told) |
| `floretScale` | 317 | 0.20x · 13.13 x 6.00 mm — FLOORED at 0.375x (the depth-2 floret floor) |
| `lobeDepth` | 316 | 1.00x · 7.20 mm asked; 6 teeth can't take it (apex-most 3.18 mm) · saturates above 0.44x · apex sinus 0.00 mm (even count) |
| `sepalTiers` | 309 | 1 of 2 built — tier 2 needs a flare; the 12 mm stem asks for none (join inert) · pick a tier to edit it |
| `stamenCoilTurns` | 282 | 12 turns asked · 5.93 built (CLAMPED by the curvature floor, all 12 strands) · left-handed |
| `sepalHeight` | 255 | 0.00 — at the stem end: r 6.00 mm, 1.55 mm below the head (axial reading) |
| `lobedToothCount` | 235 | 4 a lobe on average · 52 asked, 28 built (rows) · 2/2/2/2/2/2/0 base to tip |
| `bonePoreSize` | 221 | 0.50–1.50 mm pores · the minimum, UNVALIDATED (may trap powder) · round in full detail and export |
| `lobeCoverage` | 215 | 100% of the rim (64.4 mm, from u 0.300) · holds 7 teeth (pitch floor 52) |
| `pedicelLength` | 214 | 20 mm · 3.00 mm across (FLOORED from 1.73) · crosses 2.75 mm of the boss |
| `leafNodeStart` | 213 | 0.95 (76.0 mm) — PAST END 0.86: one node, at 68.8 mm (told) |
| `leafNodeEnd` | 213 | 0.86 (68.8 mm) — START PAST END: one node, at 68.8 mm (told) |
| `hubShapeAmount` | 209 | 0.50x (default) · shapes the umbel swellings only (head off) · width 1.20x the rod |
| `layerRing` | 206 | 0.12x = 1.60 mm, Layer 1's own · asked 0.10x — FLOORED (smallest ring its feet fit) |
| `infillDensity` | 195 | 40 asked, 36 built · 22 holes ≥ 1.50 mm, 14 solid · most holes (24) at 32 cells |
| `textureHeight` | 191 | 2.50 mm — DEEP: blind pores up to ~4.8x deeper than wide, UNVALIDATED for powder · stands up to 2.50 mm proud |
| `hubLength` | 190 | auto · shapes the umbel swellings only (head off) · reach below the base plane |
| `stamenLengthVariance` | 185 | ±100%, seeded per stamen · 5.0–35.2 mm built · 1 of 12 CLAMPED to 5–120 mm |
| `lobedAngle` | 181 | 60° asked — CLAMPED at 55.15° (steeper folds the lattice) |
| `varianceForm` | 179 | 100% · up to ±270° curl, ±1.00 cup, ±180° twist, a third of a cycle apart |
| `sepalAngle` | 171 | 90° asked — CLAMPED at 21° (22° meets petal 0) · travel above the mark is dead |
| `leafletBasalRatio` | 170 | 0.80x basal : apical · 1 pair CLAMPED at the 3 x 4 mm minimum |
| `layerPhase` | 168 | 0.50 slot — INACTIVE (layers 1 and 2: 40 vs 8 petals) · inner whorl starts half its own pitch over |
| `ribHeight` | 167 | 0.30 mm — the floor, UNVALIDATED for SLS · stands up to 0.30 mm proud |
| `leafCup` | 161 | 0.35 · lift 2.38 / 2.97 / 3.32 mm (basal pair / top pair / terminal) |
| `lobedToothDepth` | 161 | 1.00x · 28 teeth at 4.79 mm — CLAMPED from 16.20 mm (fold cap) |

The full read-out text for each, and the state it was seen in, is in the tool's report ("over-long slider read-outs"). Every trim is a draft for Eva; none is applied.

## 5. Cost, and whether it belongs in CI

Measured on this container (headless Chromium, software GL):
- the no-sweep desktop pass (21 states, every section opened, the layer ring, both round trips): about 6 minutes;
- the desktop min/max sweep plus click-to-type on 156 sliders: about 40 minutes;
- the phone pass without the sweep and typed phases: about 15 minutes;
- `--negative-control` (5 reverted fixes, one or two states each): about 8 minutes.

**Proposal:** the no-sweep pass is cheap enough for `bloom-panel.yml` (which already runs about 2.5 hours). Its defects
are all page defects the panel gate does not look for: NaN / Infinity / undefined in any visible text, a dropped
expected read-out, the round trips, and the console. The sweep is too slow for every PR and is a by-hand tool. Not
wired in: that needs a workflow edit, which is Eva's call.

**RULED Dec 17 (Eva): (a), wired in.** `bloom-panel.yml` runs `--only desktop --skip sweep,typed` (measured 6.0 min
here) and `--only desktop --negative-control` (4.0 min, 7 plants). The tool was red on `main` when this was done: its
layer-ring check still expected "a 1.60 mm gap (one ring floor)", and #646 had made the gap the layers' own spacing.
The two ring regexes now read the spacing wording, and two plants (the clause dropped from the grower's control, and
from the HUB GROWN line) make the ring check a must-fail too. The first CI run failed on a CLICK, not on the page: in the
mophead state the Arrangement summary's click ran past its 8 s wait, because auto-rotate (on by default) redraws every
frame and a mophead frame is slow on the runner's software GL. The tool now switches auto-rotate off through the page's
own checkbox once the first build is timed (it reads no canvas), and a click waits up to 30 s.
