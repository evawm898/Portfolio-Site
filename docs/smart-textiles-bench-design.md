# The Bench — design doc (phases 1 and 2)

A game for Field Notes No. 09, Smart Textiles. It is separate from the study page (`smart-textiles-study.html`,
untouched). It lives at `/smart-textiles-bench.html`, public since Dec 2026: linked from Workshop and from Smart Textiles.

**Phase 1 shipped** this doc, a virtual multimeter, meter practice on four bench targets, and Mission 1, the heated
glove panel (Eva's rulings of Dec 19 are recorded in §0, §8 and §9). **Phase 2 (Dec 21) builds missions 02–06, the
"Ohms to megohms" magnitude rounds and the spaced-return twists.** Atoms up stays a choice inside missions; nothing
else here is still unbuilt. **RULED (Eva, Dec 21): phase 2's numbers (§8.2) and decisions (§9.2) stand as built.**

- Files: `smart-textiles-bench.html` / `.css` / `.js`, plus `smart-textiles-bench-physics.js` (pure: solver,
  meter, heater, scheduling), `smart-textiles-bench-targets.js` (what the probes touch) and
  `smart-textiles-bench-rig.js` (the meter drawing, the probes, the explanations). Phase 2 adds
  `smart-textiles-bench-missions.js` (pure: the models of missions 02–06, the twists, the magnitude rounds) and
  `smart-textiles-bench-scenes.js` (the five mission benches the probes touch).
- Gate: `tools/smart-textiles/verify-bench.mjs`. Sheet: `tools/smart-textiles/shoot-bench.mjs` →
  `docs/img/smart-textiles-bench-slice.png`.

## 0. Names

**RULED (Eva, Dec 19): the name is The Bench.** The page already uses it. The alternatives that were offered are kept below as the record.

| Name | Why |
|---|---|
| **Continuity** | The beep test, and the habit the game is built on (what you get wrong comes back). |
| **Closed Loop** | Nothing works until the circuit is closed; the game is a design → test → fix loop. |
| **Probe & Prove** | Says what you do: touch it, then show it works. |
| **OL** | The meter's "over limit". Short, odd, and the first thing everyone sees on a meter. |
| **The Bench** | Plain, and true to how textile electronics is actually developed. |

## 1. Why, and the rules the game keeps

The study page tests recognition: cards, options and arrow grids. Eva learns by making something and watching it
work or fail. So every screen here is a **decision with a consequence**:

1. **You act first, the explanation comes after.** The meter shows its reading, then one line says why (the rig's
   `explain()`). The heater shows its result, then one line of physics per check. There are no reading walls
   before you start.
2. **Failure teaches.** A failing run is logged, costs nothing, and names the one thing that broke and the
   physics behind it. The game never says "wrong" and stops there.
3. **Immediate, physical feedback.** The beep, the LED lighting, the panel warming from indigo to plum, the
   current dots moving, the power bank's lights going out.
4. **Visible progress.** Mission cards with stars, a practice checklist, and a bench journal of every line learned.
5. **Hidden spaced return.** A concept you get wrong is scheduled to come back inside a *later, different*
   mission, never as the same question (§6.3).
6. **Every number has a sense of scale.** Under every reading, a line places it between two things you know
   ("between 30 cm of stainless thread (9 Ω) and the LED's resistor (68 Ω)").
7. **Physics restated in a gate.** Every formula is typed a second time in `verify-bench.mjs` and checked
   against the module, as the study page's V20 does.

## 2. Missions and progression

| # | Mission | Status | What it teaches | Unlocks |
|---|---|---|---|---|
| 00 | Meter practice | **built** | the meter's behaviours (§5) on four targets, 11 tasks | the REL habit; the series-current habit |
| 01 | Heated glove panel | **built** | P = V²/R at fixed voltage, parallel lines, losses, insulation, bank limits, joints, sweat | carbon tow and pogo pads for later missions; the thermal camera view |
| 02 | Find the break | **built** | continuity, divide and conquer, a clean break vs a crack vs a loose contact | — |
| 03 | A stretch sensor you can read | **built** | gauge factor, saturation, hysteresis, the divider, measuring out of circuit | — |
| 04 | Electrodes on a sweaty arm | **built** | skin impedance, sweat, motion artefact, mains hum, the reference and the driven right leg | — |
| 05 | Thirty washes | **built** | plating wear, encapsulation, stitch, the weakest joint | — |
| 06 | An LED sewn in thread | **built** | thread resistance in series, the LED drop, the resistor, the cell's own limit | — |
| ·· | Ohms to megohms | **built** | magnitude: estimation, a log ladder, unit conversions | opens after one heater attempt |

01 is open from the start, even before practice, so Eva can try it at once; "meter first" is a recommendation on
the card. **02 to 06 open in order: a mission opens once the one before it has passed, or after three tries at it**
(a decision made without a ruling, §9.2). `?m=<id>` opens any mission directly, for review.

### 2.1 Mission 01, the heated glove panel (built)

**The brief:**
- a 9 × 9 cm panel on the back of a glove liner;
- a 5 V USB power bank (5000 mAh, 2 A port);
- about 40 °C (the band is 38–42) on a windy 0 °C day;
- 3 hours on one charge;
- it has to cope with sweat;
- at most 8 credits.

**Decisions:**

| Decision | Options |
|---|---|
| Yarn | copper magnet wire 0.3 Ω/m · Ag–Cu wrapped 10 · stainless 3-ply 30 · carbon tow 100 · silver-plated nylon 150 |
| Layout | one zig-zag, or 2 / 3 / 4 / 6 lines in parallel between two bus bars |
| Total yarn length | 0.20–3.00 m, in 0.05 m steps |
| Insulation | bare on the lining · sealed in TPU · TPU with fleece outward |
| Joint, yarn to cable | solder · crimp · sew to a snap · magnetic pogo pads |

**The loop:** design → (optional) measure the panel with the meter → predict the watts → run (5 simulated minutes
in 5 s) → read the checks → change one thing and run again.

**The checks** (each has a pass/fail value, one line of why, and a link):

1. **Joint.** Solder on stainless or carbon is open (OL). Solder on silver-plated nylon is flaky: the iron melts
   the nylon core.
2. **Power bank.** 0.08 A ≤ I ≤ 2.0 A. Above that the bank trips; below it auto-offs.
3. **Temperature.** 38–42 °C. Over 42 the line names the long-contact burn risk.
4. **Runtime.** ≥ 3 h.
5. **Even heat.** Runs of yarn 4–15 mm apart.
6. **Sweat.** A bare zig-zag fails: neighbouring turns sit at different voltages and sweat bridges them. Bare
   silver fails: it tarnishes and migrates. Bare parallel lines of stainless or carbon pass: neighbours sit at the
   same voltage.
7. **Budget.**

**What the design space does,** measured over all 17,100 builds on the slider's own grid:
- Every passing build has fleece outward. That is the "heat flows both ways" lesson, and it is unavoidable:
  without fleece, 40 °C needs 6.5 W (TPU) or 7.3 W (bare), and a 15.7 Wh bank can't give that for 3 h.
- Copper always trips the bank: it needs metres of wire to reach even 1 Ω.
- Passing builds per yarn: Ag–Cu 12 (one zig-zag, 0.55–0.65 m, soldered), stainless 43 (2 or 3 lines), carbon 34
  (3, 4 or 6 lines), silver 38 (4 or 6 lines).

**Wrong, then right** (the sheet's run; figures from `heaterChecks`):

| Build | Result | Why |
|---|---|---|
| Copper, one line, 2 m, TPU, solder | R 0.60 Ω, I 4.1 A | the bank trips |
| Stainless, one zig-zag, 1.5 m, TPU, snap | R 45 Ω, 0.56 W, 23 °C | too cold; with TPU only, heat flows both ways |
| Stainless, 2 lines, 0.75 m, fleece, solder | open joint | stainless won't take solder |
| Stainless, 2 lines, 0.75 m, fleece, snap | R 5.63 Ω, 0.80 A, 3.63 W, 39.8 °C, 3.9 h, 10.8 mm, 5.8 credits | **passes** |

The same yarn and layout in TPU without fleece settles at 31.8 °C.

**Scoring:**
- ★ for a passing build;
- ★ for measuring the panel's resistance with the meter before powering it (a real bench habit);
- ★ for predicting the panel's watts within 25 % before the run.

Failures cost nothing; the attempt log keeps the last six runs.

### 2.2 Missions 02–06 and the magnitude rounds (built, phase 2)

Every design mission has the same shape as 01: a brief, a few choices (chips or a slider) with a budget, the bench
to measure on, a prediction before the run, a run that plays out on the bench, then one line of physics per check.
Each awards ★ pass, ★ a bench habit, ★ a prediction within its tolerance.

- **02 Find the break.** A sensor sleeve: a controller on the cuff, two traces (A stitched in stainless thread, B a
  printed silver track) with three snaps each, and a sensor at the far end. One fault is hidden, seeded per sleeve
  (`newFault`): a clean break in trace A, a crack in trace B, or a loose snap. Probes go on any snap or anywhere
  along a trace. A cut reads OL; a crack reads megohms (2 MΩ); a loose snap reads OL resting and closes only when
  that probe is pressed (press ≥ 0.7). Mark the place and the kind. ★ found it, ★ the right kind first time,
  ★ six readings or fewer (a reading is a distinct pair of probe places on ♪ or Ω, counted once the probes are
  put down). "Try another sleeve" seeds a new one.
- **03 A stretch sensor you can read.** Pick a yarn (silver-plated, carbon-loaded, stainless), a knit (single
  jersey, interlock, 1×1 rib), a length (4–20 cm) and a divider resistor (100 Ω–330 kΩ); budget 6. The strip sits
  on top of a divider on 3.3 V; the bench stretches it 0–30 % and plots the output out and back. Checks: swing
  ≥ 0.3 V; still moving in the last third (≥ 60 mV); hysteresis under 10 %; under 5 mA through the strip; budget.
  The jumper takes the strip out of circuit so Ω reads the strip alone (with it in, the divider is in parallel and
  the explanation says so). Only carbon interlock passes: silver draws too much current, stainless saturates,
  carbon jersey and rib fail hysteresis.
- **04 Electrodes on a sweaty arm.** Pick an electrode (dry silver knit, dry stainless, hydrogel), a size (1–4 cm),
  a fit (loose, snug, compression), a lead (bare stitched, insulated, shielded) and a reference (none, a reference
  electrode, a driven right leg); budget 10. The bench plays an ECG with hum, pickup and motion added, judged in
  two conditions: at the start (dry, still) and in a workout (sweaty, moving). Checks: a reference exists; hum
  under 50 µV; motion under 100 µV; no sweat bridge between bare leads; SNR ≥ 20 dB; reusable (gel is not);
  budget. Every passing build needs compression; one needs the driven right leg.
- **05 Thirty washes.** Pick a trace (silver-plated yarn, stainless, printed silver ink, Ag–Cu wrapped), an
  encapsulation (none, TPU, silicone), a stitch (straight, meander, couched) and a connector (snap, crimp, epoxy,
  solder); budget 7. The bench washes it in steps of five and plots R against washes. Checks: the joint holds; the
  trace is under 3× its start after 30 and has not opened; budget.
- **06 An LED sewn in thread.** Pick a cell (CR2032, 2×AAA, LiPo), an LED colour, a thread (stainless,
  silver-plated), a run length (0.1–1.5 m) and a resistor (0–470 Ω); budget 5. Checks: at least 5 mA (lit); at most
  20 mA; 8 hours on the cell; budget. Blue and white never light on a coin cell.
- **Ohms to megohms.** Three rounds, each its own score: estimation on a log slider (spot on within ×1.25, right
  order within ×2), a ladder of five real things to put in order, and six unit conversions. Opens after one heater
  attempt. The estimate's log track never opens near the answer (it sits 15–35 % or 65–85 % along), so an untouched
  slider is always at least ×4 off.
- **Atoms up** stays a choice inside missions: carbon because it changes with strain (03), stainless because its
  oxide heals (05), hydrogel because it is an ionic conductor (04).

## 3. The bench's physics

Everything is in `smart-textiles-bench-physics.js`. Every formula below is restated in the gate.

### 3.1 Circuits

Nodal analysis over resistors, sources with internal resistance (Norton form) and LEDs:
- An LED is a two-state element: on means V_f in series with R_led, found by iteration; off means open.
- Every connected piece of the circuit gets its own 0 V reference node.
- Two nodes in different pieces have no path between them: the meter reads OL. (A first version leaked every node
  to ground through 10⁻¹² S. That skewed a 2.2 MΩ reading by 5 Ω, and it gave a floating node half a cell's
  voltage, which faked a "powered" warning.)

### 3.2 The meter

Each probe tip is its own node, joined to whatever it touches by a contact resistance `k · p^−n`. Here p is the
normalised press: 0.25 resting, rising to 1 while you hold the probe still. The meter is then put *into* the
circuit and the whole circuit is solved:

| Mode | The meter in the circuit | It reads |
|---|---|---|
| V | 10 MΩ between the tips | V_red − V_black |
| mA | 1.8 Ω + 0.2 Ω leads between the tips | the current through it. Past 0.4 A the fuse blows (permanent until refitted) |
| 10 A jack | 0.02 Ω + leads, **whatever the dial says** | amps, shown on A only |
| Ω | a test current I = 0.5 V / range, pushed in at red and out at black | R = ΔV / I + 0.2 Ω leads − REL |

- **Ω autoranging:** 600 Ω, 6 kΩ, 60 kΩ, 600 kΩ, 6 MΩ, 40 MΩ, the lowest range that holds the reading.
  Past 40 MΩ it reads OL.
- **Display:** 6000 counts (600.0 / 6.000 / 60.00).
- **Continuity:** the 600 Ω range, beeping under 30 Ω.
- **Powered circuits:** an outside voltage adds to the test current's ΔV, so the reading is wrong (here: OL, or
  off the range). Any outside voltage over 10 mV that can drive current through the tips raises `powered-ohm`.

The meter's display samples three times a second, like a real one. On fabric, the reading drifts down as you
press.

### 3.3 The heated panel

```
R_line   = Ω/m × (L / N)
R_heater = R_line / N                   = Ω/m × L / N²
R_total  = R_heater + R_bank + R_cable + 2 × R_joint
I        = V_open / R_total             (0 if a joint is open, or if I > 2 A: the bank trips)
P_heater = I² × R_heater
V_port   = V_open − I × R_bank
runtime  = E_usable / (V_port × I),     E_usable = 5 Ah × 3.7 V × 0.85 = 15.7 Wh
T_panel  = (P_heater + G_skin T_skin + G_out T_air) / (G_skin + G_out)
T(t)     = T_panel − (T_panel − T_0) e^(−t/τ),   τ = C / (G_skin + G_out)
spacing  = panel area / L
cost     = cost/m × L + (1 if N > 1, bus bars) + insulation + joint
```

### 3.4 The practice targets

| Target | Model |
|---|---|
| Power bank | 5.1 V, 0.15 Ω. Trips above 2 A, reset by its button. Switches itself off after 25 s under 80 mA. |
| Garment swatch | A stainless trace, 30 Ω/m × 0.3 m, from a snap to a silver-plated patch. The patch is 0.1 Ω/sq; spreading resistance (R_s/2π) ln(d/a) from each probe to the trace's end, a = 0.5 mm. MODEL: a star approximation of a sheet. |
| Hands | Two skin contacts + 1 kΩ inside. Dry: k = 600 kΩ; sweaty: k = 40 kΩ, n = 1. Resting, dry: 4.8 MΩ; firm, dry: 1.2 MΩ; resting, sweaty: 321 kΩ. |
| LED circuit | Coin cell 3.0 V with 12 Ω inside, a switch, 68 Ω, an LED (V_f 1.9 V, 10 Ω). Lit: 12.2 mA. With the meter in series on mA: 11.95 mA (the burden shows). |

### 3.5 Find the break (02)

The sleeve is a resistor network: each trace segment is 0.15 m (thread 30 Ω/m, print 25 Ω/m), each snap two halves
joined by 0.02 Ω, the sensor 100 kΩ. A probe on a segment splits it at its position. A cut leaves the two sides
unjoined; a crack joins them through 2 MΩ; a loose snap joins its halves through 0.3 Ω only while a probe on it is
pressed. A probe on a snap touches its cap. With the controller plugged in and on, a 3 V source with 10 kΩ inside
sits across the cuff (the powered-ohm twist). Contact on the print is k = 0.3 Ω, n = 1 (MODEL).

### 3.6 The stretch sensor (03)

- Silver and carbon knits: R(ε) = R₀(1 + GF·ε). Stainless knits fall and level off: R(ε) = R₀(1 − D(1 − e^(−ε/ε₀))).
- R₀ = Ω/cm × length. The divider output is V = 3.3·R_d/(R + R_d); it swings most when R_d = √(R₀·R₁).
- Hysteresis is a fraction of the swing between the way out and the way back.
- The current check reads the larger of 3.3/(R₀ + R_d) and 3.3/(R₁ + R_d).

### 3.7 Electrodes (04)

- Contact impedance: Z = Z_spec·fit/area, halved for a dry electrode on sweaty skin. Electrode to electrode on the
  arm: 2Z + 400 Ω.
- Hum = V_cm·0.3·Z/1 GΩ (the divider effect of a mismatched contact against the amplifier's common-mode input).
  V_cm is 1 V with a reference electrode and 1/30 of that with a driven right leg; with no reference the input
  floats and the check fails.
- Pickup is the lead's own (bare 50 µV, insulated 30 µV, shielded 2 µV).
- Motion = base·fit·√(2 cm area/area), × 0.6 for a dry electrode on sweat. Bare leads on a sweaty arm are a 50 kΩ
  shunt: the signal is divided by 50k/(50k + 2Z).
- SNR = 20 log(signal / √(hum² + pickup² + motion²)), signal 1 mV, taken at the worse of the two conditions.

### 3.8 Washing (05)

- R(n) = R₀·10^(rate·n), with rate = trace rate × encapsulation factor × stitch factor. R₀ = Ω/m × 0.3 m × the
  stitch's length factor (a meander is 1.3× longer).
- Silver's rate gives ×19.3 after 30 unprotected washes.
- A print opens at 20 washes unless sealed. Ag–Cu straight-stitched opens at 20 (fatigue).
- Solder on any trace but Ag–Cu is open from the start. Epoxy opens at 10 washes and solder at 15, unless sealed.
- The trace and the joint are judged separately, so an open joint never fails a trace that would have survived.

### 3.9 The LED in thread (06)

- I = (V − V_f)/(R_cell + Ω/m·L + R + 10 Ω for the LED). The thread's own resistance is part of the limit.
- Runtime: effective capacity mAh/(1 + I/I_ref), so a coin cell gives less at high current; hours = capacity/I.

### 3.10 Coming back (the twists)

`twistFor(mission, due)` takes the first concept due that the mission has a twist for:

| Mission | Concept due | What changes |
|---|---|---|
| 02 | powered-ohm | the controller starts plugged in and switched on |
| 03 | current-parallel, current-bypass, current-series | measure the sensor's current before the run |
| 04 | sweat-bridge | the kit starts with bare stitched leads |
| 05 | joint-solder | the sample starts with a soldered wire on it |
| 06 | current-parallel, fuse-blows | measure the LED's current before you go |
| 06 | runtime | it has to last a whole night out (8 hours) |

A twist that is handled moves its concept up a box; one that is missed again resets it. It is never the same
question: the concept comes back on a different bench, in a different form.

## 4. Every number, its source, its status

Statuses: **Sourced** (manual, standard, paper or datasheet), **Sourced (weak)** (vendor support page, seller
listing, forum, encyclopedia), **MODEL** (the bench's own choice, inside a sourced range where one exists),
**Eva to verify** (also listed in §8).

**Caveat:** the sourcing ran by web search. Four documents were read in full: the Fluke 114–117 spec sheet, the
original Fluke 87 manual (not the 87V), an older UNI-T UT61A–E manual, and a UL brief on touch temperature. The
rest are search excerpts. The working table, with every quote and URL, is `docs/smart-textiles-bench-sources.md`.

### Meter

| Number | Value used | Source | Status |
|---|---|---|---|
| Test leads, tip to tip | 0.2 Ω | Fluke 87 manual, Measuring Resistance: "usually 0.1 to 0.2 ohms… use REL" | Sourced |
| Continuity threshold | 30 Ω | Fluke 115–117: on < 20 Ω. Fluke 87: on < 40 Ω on 400 Ω. UT61: < 10 Ω on, > 35 Ω off | Sourced (range 10–40); 30 is MODEL |
| Ω ranges, 6000 counts | 600 Ω … 40 MΩ | Fluke 114–117 Detailed Specifications | Sourced |
| Ω test current | 0.5 V across full scale | Fluke 114–117: full-scale voltage < 0.7 V to 6 MΩ, < 0.9 V at 40 MΩ; open circuit < 2.7 V | MODEL, inside the sourced range |
| De-energise before Ω | — | Fluke 87: "impossible to take an accurate measurement"; UT61: "to avoid damages…" | Sourced |
| V DC input | 10 MΩ | Fluke 114–117; Fluke 87; UT61 | Sourced |
| mA burden | 1.8 Ω | Fluke 87: 1.8 mV/mA, "1.8 ohms for mA" | Sourced |
| mA fuse trips at | 0.4 A | Fluke 87: 440 mA fast fuse; UT61E: 500 mA (retailer) | MODEL (the 400 mA range's top) |
| 10 A shunt | 0.02 Ω | Fluke 87: "0.03 ohms for A"; Fluke 117: 2 mV/A on 6 A | MODEL |
| Probes across a source with leads in a current jack | blows the fuse | UT61: "do not parallel them across any circuit"; Fluke 87 fuse warning | Sourced (no manual says "blows" verbatim) |

### Body and contact

| Number | Value used | Source | Status |
|---|---|---|---|
| Skin, dry, hand to hand | 1.2–4.8 MΩ | Wesleyan demo ~3 MΩ dry; Elektor ~1 MΩ; Fish & Geddes 2009 "> 100,000 Ω" for a dry hand | Sourced (weak) |
| Skin, sweaty | ~80–320 kΩ | Wesleyan: "a bit over 0.1 MΩ" salt-wet; forum 50 kΩ damp and tight; Illinois: varies × 100 with moisture | Sourced (weak) |
| Body inside, hand to hand | 1 kΩ | Fish & Geddes: internal ~300 Ω; IEC 60479-1 values paywalled | MODEL — **Eva to verify** |
| Contact law | k · p^−n | Holm: n = 1/3 to 1/2 for one contact spot; n ≈ 1 where contact points multiply with force (textile patent US 10,240,265) | MODEL (n = 1 on fabric, thread and skin; 0.5 on metal) |
| Fabric contact k | 1.5 Ω (light 6 Ω, firm 1.5 Ω) | none found for a probe tip on silver ripstop | MODEL — **Eva to verify** |
| Thread contact k | 0.8 Ω | none found | MODEL |
| Silver ripstop sheet resistance | 0.1 Ω/sq | none sought this round | MODEL — **Eva to verify** |

### Power bank and cable

| Number | Value used | Source | Status |
|---|---|---|---|
| Open-circuit voltage | 5.1 V | USB allows 4.75–5.25 V | MODEL |
| Bank output resistance | 0.15 Ω | none | MODEL |
| Cable | 0.47 Ω | L-com USB 2.0 cable drawing: 28 AWG 237 Ω/km per conductor, two conductors, 1 m | Sourced |
| Port limit | 2.0 A | not found as a standard; USB BC 1.2 DCP is 1.5 A | MODEL — **Eva to verify** |
| Auto-off | below 80 mA, after 25 s | Anker 30–90 mA; Huawei 80 mA; Ugreen 30–90 mA | Sourced (weak); the 25 s is MODEL |
| Usable energy | 85 % of mAh × 3.7 V | Anker: ~82 %, "85–90 % conversion efficiency" | Sourced (weak) |

### Heater

| Number | Value used | Source | Status |
|---|---|---|---|
| Silver-plated thread | 150 Ω/m | Madeira HC 40: < 300 Ω/m; HC 12: < 100 Ω/m (maxima) | Sourced |
| Stainless 3-ply | 30 Ω/m | Adafruit: 10 Ω/ft = 32.8 Ω/m | Sourced |
| Carbon tow | 100 Ω/m | Toray T300 datasheet → 151 Ω/m (3K), ~76 (6K), by arithmetic | Sourced (100 sits between) |
| Ag–Cu wrapped wire | 10 Ω/m | not found; the study page uses 0.3–20 | **Eva to verify** |
| Copper magnet wire | 0.3 Ω/m | handbook ρ, about 0.24 mm wire | MODEL |
| Glove heater power | ~3.6 W at 40 °C | seller listings: 3.8 W and 5 W per glove | Sourced (weak); consistent |
| Skin side conductance | 0.25 W/K | none | MODEL — **Eva to verify** |
| Outward, fleece | 0.03 W/K (≈ 1.7 clo) | plausible for an insulated glove; EN 511 levels not seen | MODEL — **Eva to verify** |
| Outward, bare / TPU | 0.12 / 0.10 W/K | **in wind:** still air alone caps a bare 81 cm² panel near 0.074 W/K (0.109 m²K/W boundary layer) | MODEL; the brief says "windy" for this reason |
| Skin under the liner | 30 °C | cold hand | MODEL |
| Heat capacity | 18 J/K (τ ≈ 51–64 s) | none; sets only the warm-up time | MODEL |
| Long-contact burn | 43 °C over 8 h | ISO 13732-1 §4.2.3 not seen. Seen: IEC 62368-1 (built on ISO 13732-1) gives 48 °C for contact over 1 min | **Eva to verify** |
| Spacing band | 4–15 mm | stitchability and even heat; none sought | MODEL |
| Stainless and solder | open joint | SparkFun "not an easy material to solder to"; phosphoric-acid flux needed (US 3,597,285) | Sourced (weak) — simplified to "open" |
| Silver-plated and solder | flaky | SparkFun: the nylon core melts under the iron | Sourced (weak) |
| Carbon and solder | open | sources plate copper or nickel on first; none says "cannot" | Sourced (weak) |
| Sweat | conducts | Baker 2017: sweat Na⁺ 10–90 mmol/L (≈ 0.06–0.5 % NaCl) | Sourced |
| Silver in sweat | tarnishes, migrates | Frontiers Chem 2023: AgCl detaches; RSC Adv. 2017 on electrochemical migration | Sourced |
| Credits | — | game money, not prices | — |

### Phase 2: stretch sensor (03)

The phase 2 sources were read the same way: a few documents in full, the rest through search excerpts or fetch
summaries. Each row is in `docs/smart-textiles-bench-sources.md` with its quote and URL.

| Number | Value used | Source | Status |
|---|---|---|---|
| Silver knit gauge factor | +2 jersey, +0.75 interlock, +2.5 rib (positive) | Atalay 2013 (Sensors 13:11114): silver-plated nylon on elastomer, R rises with strain, GF 0.75–3.75; Jansen 2020 review: positive on an elastic base | Sourced; the per-knit split is MODEL |
| Carbon knit gauge factor | +6.7 jersey, +2.0 interlock, +10 rib | Jansen 2020 review table: 0.75 (Pacelli), 6.7 (Tognetti), 14 (Bickerton); one negative (Zhang 2006) | Sourced range; the choice per knit is MODEL, **Eva to verify** |
| Stainless knit | falls and levels: D 0.3 / 0.2 / 0.066, ε₀ 0.06 | Jansen review: Zhang 2005 "about −10 over the first 10 % stretch", "nearly dropped to zero after 20 %"; Yang 2009 rib −1.1 | Sourced shape; D and ε₀ are MODEL |
| Hysteresis | silver 5 / 3 / 6 %, carbon 14 / 9 / 16 %, stainless 8 / 6 / 8 % (jersey / interlock / rib) | Atalay 2013: 3 %, 5.8 %, 3.4 %; Jansen: carbon 0.14 (Pacelli, Tognetti), 0.08 (Zhang) | Sourced for silver and carbon; **carbon interlock 9 % is MODEL and decides the only passing builds**; stainless not found (MODEL) |
| Yarn Ω/cm | silver 5, carbon 3000, stainless 0.8 | Li 2022: silver-coated nylon 14 Ω/cm; carbon sensors R₀ 15–90 kΩ (lengths not read) | Sourced (weak); MODEL within it |
| The 10 % hysteresis and 0.3 V swing limits | — | the mission's own pass marks | MODEL |

### Phase 2: electrodes (04)

| Number | Value used | Source | Status |
|---|---|---|---|
| ECG amplitude | 1 mV | URI BME360 notes: ECG 0.1–5 mV | Sourced (weak) |
| Contact impedance per cm² at 50 Hz | dry silver 1 MΩ·cm², dry stainless 2 MΩ·cm², hydrogel 100 kΩ·cm² | Not found per cm² at 10–100 Hz. Anchors: IEC 60601-2-27's test load 51 kΩ ∥ 47 nF (via Guermandi 2016); "dry … at least a factor 10" higher | MODEL, **Eva to verify** |
| Sweat on a dry electrode | Z × 0.5 | Kusche 2018 (arXiv 1910.05033): dry metal electrodes "decrease by half" in 5 min, at kHz | Sourced (at kHz, not 50 Hz) |
| Amplifier common-mode input | 1 GΩ | TI ADS1292R datasheet: DC input impedance 1000 MΩ | Sourced |
| Hum mechanism | V_cm × mismatch × Z / Z_cm | Guermandi 2016 (IEEE TBioCAS 10:507): the divider effect of contact mismatch against Z_cm | Sourced |
| Contact mismatch | 30 % | — | MODEL |
| Body common-mode voltage | 1 V | Not found | MODEL, **Eva to verify** |
| Driven right leg | ÷30 | Guermandi 2016: DRL reduction "generally no more than 10 to 100", "hardly higher than 40 dB" | Sourced range; ÷30 MODEL |
| Fit factors | loose Z×3, motion×4; snug ×1, ×1; compression ×0.7, ×0.4 | Kusche: force "can help … significantly"; Alizadeh-Meghrazi 2021: pressure "insignificant" on agar | Mixed sources; MODEL |
| Motion artefact | silver 0.4 mV, stainless 0.6 mV, gel 0.05 mV (at 2 cm, snug) | Not found | MODEL, **Eva to verify** |
| Lead pickup | bare 50 µV, insulated 30 µV, shielded 2 µV | Not found | MODEL, **Eva to verify** |
| Bare leads on sweat | 50 kΩ shunt | — | MODEL |

### Phase 2: washing (05)

| Number | Value used | Source | Status |
|---|---|---|---|
| Silver-plated yarn | ×19.3 after 30 washes, unprotected | Gaubert 2020 (Sensors 20:1739): liquid detergent, R30/R0 = 2.4 / 19.3 / 43.5 for three yarns; detergent dominates | Sourced (the middle yarn) |
| Stainless yarn | rate 0.004 / wash (×1.3 at 30) | Cal Poly senior project: stainless "not affected" over 10 washes | Sourced (weak); 30 not found |
| Printed silver | opens at 20 washes unsealed | Kazani dissertation: "nearly half of the samples lost their conductivity after 20 washing cycles when not protected", TPU-covered washable to 60 | Sourced (weak, snippet) |
| Ag–Cu straight stitch | opens at 20 (fatigue) | — | MODEL |
| Encapsulation | rate × 0.15 TPU, × 0.25 silicone | Kazani: 20 → 60 cycles with TPU (only a statement) | MODEL, **Eva to verify** |
| Stitch | meander × 0.8 (1.3× longer), couched × 0.7 | Not found | MODEL, **Eva to verify** |
| Joints | epoxy opens at 10, solder at 15, unless sealed | Not found | MODEL |
| The 3× limit | — | the mission's own pass mark | MODEL |

### Phase 2: LED in thread (06)

| Number | Value used | Source | Status |
|---|---|---|---|
| LED forward voltage | red 1.9 V, green 2.0 V, blue 3.3 V | Kingbright WP7113 datasheets (typ., 10–20 mA) | Sourced |
| LED forward voltage | yellow 2.0 V, white 3.1 V | not fetched | MODEL |
| LED limit | 20 mA | Kingbright: DC 25–30 mA absolute; 20 mA is the usual working figure | Sourced, rounded down |
| CR2032 | 3.0 V, 15 Ω, 225 mAh, derated by 1/(1 + I/20 mA) | RS-hosted datasheet: 225 mAh min, <15 Ω fresh; Energizer: high draw "can reduce usable capacity" | Sourced; the derating law is MODEL, **Eva to verify** |
| 2×AAA | 3.0 V, 0.5 Ω, 1000 mAh | E92 datasheet copies: 150–300 mΩ a cell, 1250 mAh at 25 mA | Sourced (weak) |
| LiPo | 3.7 V, 0.1 Ω, 110 mAh | Wikipedia: nominal 3.6–3.7 V | Sourced (weak); size MODEL |
| Thread | stainless 30 Ω/m, silver-plated 150 Ω/m | Adafruit 640: 1.3 Ω/inch (51 Ω/m), 641: 0.83 Ω/inch (33 Ω/m); silver thread not found | Sourced (weak) / MODEL |

### Phase 2: the sleeve and the ladder

| Number | Value used | Source | Status |
|---|---|---|---|
| Snap, closed | 0.02 Ω (0.005 Ω on the ladder) | Not found | MODEL |
| Crack | 2 MΩ | — | MODEL |
| 24 AWG copper | 0.084 Ω/m | Wikipedia AWG table: 84.22 mΩ/m | Sourced (weak) |
| Polyester thread | 10¹³ Ω | PET volume resistivity >10¹⁴ Ω·cm (AZoM, Ertalyte datasheet) | Sourced (weak, bulk resin) |

## 5. The multimeter's behaviours

| Behaviour | Where you meet it | Line in the journal |
|---|---|---|
| Dial: OFF, V⎓, Ω, ♪, mA, A; tap the dial or the chip row | everywhere | — |
| Three jacks: 10A, COM, VΩmA; the red plug moves, black stays in COM | everywhere | — |
| Auto-range, 6000 counts, AUTO on the display | everywhere | — |
| OL past 40 MΩ, or with no path | open tips, an LED in Ω, a powered circuit | `open` |
| The leads read 0.2 Ω on their own; REL subtracts them | tips together | `leads`, `rel` |
| Pressing harder lowers a fabric reading | the electrode patch | `pressure` |
| Your body: MΩ dry, about ten times less sweaty | your hands | `body`, `body-sweat` |
| Ω on a powered circuit reads wrong, and the line says why | the LED circuit, switched on; the panel while running | `powered-ohm` |
| Current needs the meter in series | the LED's open switch; the glove's open snap | `current-series` |
| On current, the meter across a part in a closed loop steals the current | the resistor with the LED on | `current-parallel` |
| With the loop still closed beside the meter, the current skips it | the closed snap | `current-bypass` |
| mA across a source blows the fuse; "Fit a new fuse"; refit with the probes still across and it blows again | the bank | `fuse-blows` |
| The 10 A jack is a shunt whatever the dial says; across a source the bank trips | the bank | `jack-10A`, `bank-trip` |
| A on the VΩmA jack reads nothing | anywhere | `jack-A` |
| Negative volts with reversed leads | the bank | `negative` |
| A power bank turns itself off when nothing draws current | the bank, left alone 25 s | `bank-off` |
| Continuity beeps under 30 Ω (WebAudio, with a visual ♪ for a muted phone) | the trace | `beep` |
| The display samples three times a second | everywhere | — |

The probes are dragged by their handles, with 44-unit hit areas. On touch, a probe has `touch-action: none` so the
page still scrolls elsewhere. **Holding a probe still on something presses harder**, shown by a ring growing at the
tip. On a mouse, "Hold to press harder" presses both probes. "Place the probes from a list" puts each probe on any
pad without a drag, for the keyboard.

## 6. Scoring, progress and the return of what you missed

### 6.1 Stars

Per mission, best kept:
- ★ pass;
- ★ a bench habit;
- ★ a magnitude call before the run.

| Mission | The habit | The prediction |
|---|---|---|
| 01 | Ω across the panel before powering | the panel's watts, within 25 % |
| 02 | (scored differently: ★ found, ★ the right kind first time, ★ six readings or fewer) | — |
| 03 | the strip on Ω out of circuit, relaxed and at 30 % | the output's swing, within 25 % |
| 04 | Ω across the two electrodes on the arm | ohms electrode to electrode, within 25 % |
| 05 | Ω end to end before the first wash | ohms after 30 washes, within 50 % |
| 06 | the LED's current, in series | the LED's milliamps, within 25 % |

### 6.2 Progress

Stored in `localStorage['st-bench.v1']`:
- `tasks` (practice);
- `m`, one record per mission (attempts, best stars, the design last used). A phase 1 `heater` record moves into
  `m.heater` on load;
- `breakSeed` (the sleeve in play) and `scale` (each magnitude round's best and play count);
- `journal`;
- `concepts`;
- `runs`, the mission clock.

### 6.3 Coming back

- **The record.** Each concept carries a Leitner box. Boxes are counted in missions played, not days: box 0 is
  due in the next mission; boxes 1 to 4 add 1, 3, 7 and 15 more.
- **What moves it.** A miss resets the concept to box 0. Getting it right in a later mission moves it up one box.
- **What counts as a miss.** A failing heater check counts as a miss for its concept. So does each meter mistake,
  once per visit: `fuse-blows`, `jack-10A`, `jack-A`, `current-parallel`, `current-bypass`, `powered-ohm`,
  `negative`, `bank-trip`.
- **How it comes back.** `dueConcepts()` hands the next mission its twists. Mission 02 starts with a powered sensor
  if `powered-ohm` is due. Mission 03 asks for current in series if `current-parallel` is due. Mission 04's lead is
  a bare zig-zag if `sweat-bridge` is due. It is never the same question again.
- **Phase 1** built the store and the scheduler (gate B8) and shows the queue in the journal ("comes back in your
  next mission"). **Phase 2 builds the twists** (§3.10). A mission opened with a concept due starts already changed,
  and says so in one line ("Comes back: …").

## 7. What the gate verifies

`NODE_PATH=/opt/node22/lib/node_modules node tools/smart-textiles/verify-bench.mjs` (`--no-browser` for part one,
`--negative-control` for the planted defects). Not in CI: no workflow names these files.

| Check | What it holds |
|---|---|
| B1 | every heater formula of §3.3, restated, over 17,100 builds |
| B2 | the checks agree with restated conditions. Copper trips at every length; solder on stainless and carbon is open; nothing passes without fleece; every other yarn has a passing build on the slider grid |
| B3 | the meter on closed-form circuits: leads, every Ω range and its display, OL, the 10 MΩ input, the shunt, the fuse, the beep |
| B4 | the contact law and the body |
| B5 | Ω on a powered circuit is wrong and says so |
| B6 | the LED circuit in series and in parallel, and Ω across the LED |
| B7 | the trace and the patch under pressure |
| B8 | the scheduler |
| B9 | every journal line is reachable, and the scale line places readings correctly |
| W1 | no sideways scroll at 1280, 890, 626, 466 and 390 |
| W2–W10 | real pointer drags at 1280 and 390: bank volts, tips and REL, pressure, the fuse, the panel wrong then right, measure-first, amps in series through the 10 A jack (burden included), reload, tap targets |
| B10 | the stretch sensor restated over 1,224 builds (32 pass, all carbon interlock) |
| B11 | the electrodes restated over 324 builds in both conditions (11 pass, all with compression) |
| B12 | washing restated over 144 builds (80 pass); trace and joint judged apart |
| B13 | the LED in thread restated over 5,220 builds (1,465 pass; blue and white never light on a coin cell) |
| B14 | 60 seeded sleeves measured with the meter: a cut reads OL, a crack megohms, a loose snap closes only pressed; the sensor reads from the controller |
| B15 | every mission bench under the meter matches its own model |
| B16 | the twists, the estimates (restated), the ladder and the conversions |
| W11 | find the break by real drags at 1280 and 390: the cut found in five readings, three stars |
| W12–W15 | stretch, electrodes, washing and the LED by real drags: the meter matches the model plus leads and contacts; a failing build then a passing one |
| W16 | the three magnitude rounds, scored and stored; an estimate answered with the slider untouched scores 0 |
| W17 | the twists arrive on the page when their concept is due |
| W18 | the unlocks |
| W19 | no sideways scroll at 890, 466 and 390 on the mission pages; every control ≥ 44 px at 390 |

The negative control plants 18 defects one at a time (7 from phase 1, 11 for phase 2), each required to redden
the checks it names and nothing else.

Also:
- `node tools/verify-site-palette.mjs` passes.
- `node tools/verify-site-mobile.mjs --only smart-textiles-bench` passes, M1–M8 all 0, in WebKit at 390, 466,
  626 and 890.
- The wide layout puts the bench on the left half and the meter on the right, with the gap on the centre line,
  so a book-style fold falls in the gap. Below 720 px the meter is on top and the bench below.

## 8. Eva to verify

### 8.1 Phase 1 (ruled)

**RULED (Eva, Dec 19): all eight stand as built.** A measured source would still replace any of them.

1. **Long-contact burn threshold:** 43 °C over 8 h, from ISO 13732-1 §4.2.3, as the over-42 °C line says. (What
   was seen: 48 °C for contact over 1 min, IEC 62368-1.)
2. **The thermal model's three conductances** (0.25 W/K to the hand; 0.03 / 0.10 / 0.12 W/K outward) and 30 °C at
   the hand. They decide which builds pass. A measured heated-glove panel, or EN 511 levels, would replace them.
3. **Body inside, hand to hand:** 1 kΩ (IEC 60479-1's low-voltage figure).
4. **A probe on silver-plated ripstop:** 6 Ω resting, 1.5 Ω pressed; the ripstop at 0.1 Ω/sq.
5. **The power bank port limit:** 2.0 A as a cut-off.
6. **Ag–Cu wrapped yarn at 10 Ω/m** (the study page's lab uses it too; no datasheet found).
7. **Simplifications:** "solder won't wet stainless" is simplified to an open joint (aggressive flux can solder
   it). Bare parallel lines of stainless pass the sweat check (neighbours at equal voltage).
8. **Stainless yarn stable through washing** (Mission 05; only weak support found).

### 8.2 Phase 2 (ruled)

**RULED (Eva, Dec 21): all nine stand as built.** None of them is measured, and each decides which builds pass, so a
measured source would still replace any of them.

1. **Carbon interlock's 9 % hysteresis** (MODEL). The only passing stretch builds rest on it: jersey (14 %) and rib
   (16 %) fail.
2. **Carbon gauge factors per knit** (6.7 / 2.0 / 10) chosen inside the sourced 0.75–14.
3. **Electrode impedance per cm² at 50 Hz** (dry silver 1 MΩ·cm², stainless 2 MΩ·cm², gel 100 kΩ·cm²). Nothing
   usable was found at 10–100 Hz.
4. **The body's common-mode voltage, 1 V**, and the 30 % contact mismatch.
5. **Motion artefact amplitudes** (0.4 / 0.6 / 0.05 mV) and the fit factors.
6. **Lead pickup** (bare 50 µV, insulated 30 µV, shielded 2 µV).
7. **Wash slowdowns:** encapsulation (TPU × 0.15, silicone × 0.25) and stitch (meander × 0.8, couched × 0.7).
8. **The coin cell's derating,** capacity/(1 + I/20 mA).
9. **Snap contact,** 0.02 Ω closed.

## 9. Decisions made without a ruling (Eva's to rule)

### 9.1 Phase 1

1. **The name** (§0). RULED Dec 19: The Bench.
2. **Unlinked and `noindex`.** A card on No. 09 beside the study link is the obvious entry point. RULED Dec 19: keep it unlinked (and `noindex`). RULED Dec 21: public, listed on Workshop.
3. **Probe colours** are a muted red and near-black on the leads and handles: the real convention, kept as content
   colour (DESIGN.md rules 10 and 11). Each probe is also labelled + / COM, so colour is never the only cue. RULED Dec 19: kept.
4. **Mission 01 is open from the start;** practice is recommended, not required.
5. **The meter is a three-jack 6000-count meter with an A position.** The brief listed Ω, beep, V DC and mA. Amps
   were added because a glove heater draws 0.8 A, past the mA fuse, and that lesson needs the 10 A jack.
6. **Ω on a powered circuit reads OL here,** not a plausible wrong number. The constant-current model always
   overflows with volts across the tips. The line under it says the reading is wrong and why.
7. **Every passing glove build needs fleece outward.** This is deliberate (heat flows both ways), and it rests on
   the thermal model in item 2 of §8.

### 9.2 Phase 2

**RULED (Eva, Dec 21): all seven stand as built.**

1. **Unlocks.** A mission opens once the one before has passed, or after three tries at it, so a stuck player is
   never locked out. `?m=` opens any mission directly.
2. **The electrodes are judged in two conditions,** the start (dry, still) and a workout (sweaty, moving), so the
   driven right leg and compression matter. One condition left almost every build passing or failing together.
3. **Silver cannot pass the stretch mission:** 5 Ω/cm draws more than the 5 mA limit through any divider that still
   swings 0.3 V. The limit is the lesson (a low-ohm sensor wastes current), not an accident.
4. **The in-circuit reading is real:** with the jumper in, Ω across the strip reads the strip in parallel with the
   divider, and the explanation says to pull the jumper. The habit star needs the jumper out.
5. **Find the break counts readings, not probe moves:** a distinct pair of places, once both probes are put down,
   on ♪ or Ω. Dragging along a trace is free.
6. **A probe grabs by its body:** when the tips are close and one body covers the other's handle, the probe whose
   body passes nearest the pointer is the one picked up (the gate's W11 found the old behaviour picking up the
   wrong probe).
7. **The estimate for sweaty hands says "about tenfold"**, matching the bench's own hands target (dry 4.8 MΩ,
   sweaty 321 kΩ resting). The electrode mission uses the sourced ×0.5 for a dry electrode on sweat; the two are
   different contacts (fingertips on probes vs a pressed textile electrode).
