# The Bench — design doc (phase 1)

A game for Field Notes No. 09, Smart Textiles. It is separate from the study page (`smart-textiles-study.html`,
untouched). It lives at `/smart-textiles-bench.html` (`noindex`, not yet linked from anywhere).

**Phase 1 ships** this doc, a virtual multimeter, meter practice on four bench targets, and Mission 1, the heated
glove panel. Everything else here is designed, not built. Phase 1 stops here for Eva's ruling.

- Files: `smart-textiles-bench.html` / `.css` / `.js`, plus `smart-textiles-bench-physics.js` (pure: solver,
  meter, heater, scheduling), `smart-textiles-bench-targets.js` (what the probes touch) and
  `smart-textiles-bench-rig.js` (the meter drawing, the probes, the explanations).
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
| 02 | Find the break | designed | continuity, divide and conquer, contact vs break | the stretch-test rig |
| 03 | A stretch sensor you can read | designed | gauge factor, contact resistance, the divider, signal range | the oscilloscope view |
| 04 | Electrodes on a sweaty arm | designed | skin impedance, sweat, motion artefact, mains hum, shielding | shielded thread, gel |
| 05 | Thirty washes | designed | plating wear, encapsulation, strain relief, snaps | the wash machine on the bench |
| 06 | An LED sewn in thread | designed | thread resistance in series, the LED drop, the current-limiting resistor | — |
| ·· | Ohms to megohms | designed | magnitude: estimation, a log ladder, speed rounds | runs between missions |

Missions 02 to 06 open in order. Phase 1 leaves 01 open from the start, even before practice, so Eva can try it
at once; "meter first" is a recommendation on the card.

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

### 2.2 Missions 02–06 and the magnitude rounds (designed, not built)

- **02 Find the break.** A sleeve sensor reads OL. It has six snaps, two traces and a hidden break (a cut filament,
  a cracked print, or a snap whose spring lost contact). Tools: continuity, plus probes placed anywhere along a
  trace (the garment target's `trace` surface already does this). Scored on how many probe placements it took,
  against log₂ of the trace's length in stitches. A "break" that is really a light contact is the trap: pressing
  harder makes it beep. Concepts: `open`, `beep`, `pressure`, contact vs continuity.
- **03 Stretch sensor.** Pick a knit (single jersey, interlock), a yarn (silver, carbon-loaded, stainless blend), a
  length and a divider resistor. The bench stretches it 0–30 % and plots the divider's output. Pass: a swing ≥ 0.3 V
  on 3.3 V, monotonic over the range, hysteresis under a threshold. Draws on the study page's chapter 06 laws
  (gauge factor 1 + 2ν for a solid conductor; contact-dominated for knits).
- **04 Electrodes on a sweaty arm.** Pick an electrode (dry silver knit, dry stainless, hydrogel), a size, a
  compression level, a lead (bare trace, insulated, shielded twisted pair) and a ground. The bench plays an
  ECG/EMG trace with noise added: 50/60 Hz hum ∝ lead loop area × electrode impedance imbalance; motion artefact
  ∝ impedance change × movement. Sweat lowers skin impedance (helps contact) but bridges bare traces, corrodes
  silver and drifts the baseline. Score: SNR in dB against a threshold.
- **05 Thirty washes.** Pick a trace (silver yarn, stainless, printed silver ink), an encapsulation (none, TPU,
  silicone), strain relief and a connector. The bench washes it and plots R against wash count, using the sourced
  order of magnitude for silver (about 10× after 17 washes). Pass: R under its limit at 30.
- **06 An LED in thread.** A coin cell, thread traces, an LED and a resistor. The thread's own Ω/m becomes part of
  the current-limiting resistance; a long silver trace can dim the LED. The LED circuit target already models the
  cell's internal resistance and the LED drop.
- **Ohms to megohms.** Between missions:
  - estimation ("how many ohms is 50 cm of stainless thread?", answered on a log slider);
  - a ladder: drag real things (a copper wire, a snap, a thread, a heater, wet skin, dry skin, polyester) onto a
    log axis;
  - speed rounds converting mA↔A and kΩ↔MΩ.

  The same `SCALE` references (`smart-textiles-bench-rig.js`) seed it.
- **Atoms up.** Conductor, semiconductor or insulator is a *choice* inside missions, not a lesson. In 03 you pick
  carbon because it changes with strain; in 05 you pick stainless because its oxide heals. Each choice links to
  part 00 (`smart-textiles-atoms.html#bands`, `#bonds`).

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
- ★ a bench habit (Mission 01: measure before you power);
- ★ a magnitude call (Mission 01: watts within 25 %).

### 6.2 Progress

Stored in `localStorage['st-bench.v1']`:
- `tasks` (practice);
- `heater` (attempts, best stars, the design last used);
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
- **Phase 1** builds the store and the scheduler (gate B8) and shows the queue in the journal ("comes back in your
  next mission"). The twists themselves arrive with Mission 02.

## 7. What phase 1 verifies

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

Also:
- `node tools/verify-site-palette.mjs` passes.
- `node tools/verify-site-mobile.mjs --only smart-textiles-bench` passes, M1–M8 all 0, in WebKit at 390, 466,
  626 and 890.
- The wide layout puts the bench on the left half and the meter on the right, with the gap on the centre line,
  so a book-style fold falls in the gap. Below 720 px the meter is on top and the bench below.

## 8. Eva to verify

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

## 9. Decisions made without a ruling (Eva's to rule)

1. **The name** (§0). RULED Dec 19: The Bench.
2. **Unlinked and `noindex`.** A card on No. 09 beside the study link is the obvious entry point. RULED Dec 19: keep it unlinked (and `noindex`).
3. **Probe colours** are a muted red and near-black on the leads and handles: the real convention, kept as content
   colour (DESIGN.md rules 10 and 11). Each probe is also labelled + / COM, so colour is never the only cue. RULED Dec 19: kept.
4. **Mission 01 is open from the start;** practice is recommended, not required.
5. **The meter is a three-jack 6000-count meter with an A position.** The brief listed Ω, beep, V DC and mA. Amps
   were added because a glove heater draws 0.8 A, past the mA fuse, and that lesson needs the 10 A jack.
6. **Ω on a powered circuit reads OL here,** not a plausible wrong number. The constant-current model always
   overflows with volts across the tips. The line under it says the reading is wrong and why.
7. **Every passing glove build needs fleece outward.** This is deliberate (heat flows both ways), and it rests on
   the thermal model in item 2 of §8.
