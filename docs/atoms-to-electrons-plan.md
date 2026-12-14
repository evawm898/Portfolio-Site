# Atoms to electrons: placement, outline and build plan

Phase 1 of the "atoms to electrons" layer under Field Notes No. 09, Smart Textiles. Nothing here ships. It goes with
two other documents:

- `docs/atoms-to-electrons-primer.md`: the plain-language primer, for Eva;
- `docs/atoms-to-electrons-accuracy.md`: every claim, its source and its status, with an "Eva to verify" list.

Written at `7fc4797`, after reading CLAUDE.md, `docs/smart-textiles-audit.md` (§7 is the current state), both
Smart Textiles pages and their modules, both gates, DESIGN.md and the site palette gate, and
`docs/textile-101-accuracy.md`.

**What the pages have today.** Neither page says anything about atoms, bonding, bands, semiconductors, doping or
superconductivity (a word count over both pages, their modules and Textile 101: 0 hits for "semiconductor", "band
gap", "valence", "doping", "superconduct", "periodic"). Electrons appear only as moving dots and in drift velocity.
The note names "p-type and n-type" (thermoelectric), "conjugated polymer" (PEDOT) and "atoms vibrate harder" (the
temperature sensor) without explaining any of them.

---

## 1. Status of the Smart Textiles pages now

Field Notes No. 09 (`/smart-textiles`, #557) covers what makes a textile smart (Tao's three tiers), conductive yarns
(coated, extruded and combined, with a conductivity ladder), conductors in the fabric, sensing, acting, antennas and
power, and soft meets hard: 38 diagrams, every one animated. The study session (`/smart-textiles-study`, #558) has six
chapters: electrons and the push, why a yarn resists, choosing the metal, resistive vs capacitive, stack-ups, and
stretch and stiffness. Each chapter has labs, lines to remember, checks and a harder round. After the audit (#559),
three PRs merged on 14 Nov:

- PR 1 (#561), correctness: shuffled options, rewritten distractors, every fact fix, balanced arrow grids, tap targets.
- PR 2 (#563), wrong-answer feedback: a why-not for every wrong option.
- PR 3 (#571), mobile and navigation: portrait lab panels at 390, the note's Enlarge view, a sticky chapter jump bar.

**Queued, not started:** PR 4, a study chapter for the note's parts 05–07 (acting, antennas and power, soft meets
hard), the gap the audit ranked 16th.

**Waiting on your ruling:** the weaker hooks (audit rank 14), the forward references (rank 15), aligning the two
diagram keys (rank 17), and the Leitner and progress explainer (P8). This layer was ruled on 14 Dec (§8).

---

## 2. Placement: recommend a separate Field Note, No. 12, plus a study chapter 00

### The three options

| | A. Field Note No. 12, linked from No. 09 | B. A new part of No. 09 | C. A section of Textile 101 |
|---|---|---|---|
| Fits the page's subject | Yes: a note about why materials conduct | Partly: No. 09 is about textiles that sense and act | No: Textile 101 is fibre, yarn and fabric structure, with no electricity in it |
| Length | A new page of about 12–15 screens | No. 09 is already 18.5 screens at 1280 and 28 at 390; this adds about 12 | Textile 101 grows by about a half |
| Page order | Its own order: atoms → bonds → bands → electrons → textiles | Breaks No. 09's order, which follows Schneegass and Amft's book | Fits nowhere in a structure-first page |
| Interaction | Labs with sliders, like No. 06 | No. 09 has toggles only; its labs live on the study page, and its "nothing is static" ruling would apply to a periodic table | Textile 101 has figures, not labs |
| Translation | None owed | None owed | Textile 101 has a generated Simplified Chinese edition: every new string needs translating, glossary entries, and a native reader |
| Reuse | Imports No. 09's player (`smart-textiles-core.js`), its colours and its Enlarge view | Same | A different stroke language (`DRAW`) |
| Cost of the counters | Every note's "No. 0x / 11" becomes "/ 12" (11 pages) and a card on `/field-notes` | None | None |

**Recommendation: A**, titled **"Shell by Shell"** to sit with No. 10 "Needle by Needle" and No. 11 "Pick by Pick",
subtitled "Why some materials conduct". Reasons, in order of weight:

1. It is a different subject. No. 09 is engineering (what to build); this is the physics under it (why it works).
   Keeping them apart keeps No. 09 short enough to read and lets this note have its own order.
2. It needs labs (the band gap, resistance against temperature, the table). No. 09 deliberately has none; its labs
   live on the study page.
3. Textile 101 would put physics in a structure page, and costs a translation round each time it changes.
4. It is reachable from No. 09 exactly where needed: the lede, plus a short "Why? Shell by Shell §n" pointer at each
   place No. 09 now names something it doesn't explain (§6).

**And a study chapter in the existing study page, "00 Atoms and Electrons"** (short label "Atoms"), before chapter 01:

- It sits where it is needed: chapter 01 starts with electrons, and chapters 02–03 compare materials whose difference
  is explained here.
- It shares the page's one progress store, its jump bar, its mixed and hard rounds, and every gate clause that already
  applies to a chapter's data (shuffles, why-nots, balanced arrows).
- Numbering it 00 leaves every existing chapter number and every stored id untouched. Nobody loses progress.
- **One consequence, your ruling:** the progress percent has a larger denominator, so everyone's percent drops a little
  the day it ships. The alternative is a separate study page for No. 12, which would keep No. 09's percent but split
  the mixed round in two.

---

## 3. Outline of Field Note No. 12, "Shell by Shell"

Seven parts, each a few paragraphs, one or two figures, and the textile tie at the end. Figure ids (F1–F12) are used
below and in the accuracy sheet.

| Part | Title | Figures |
|---|---|---|
| 01 | The Periodic Table as a Map | F1 the table (interactive), F2 the atom panel |
| 02 | Atoms and Their Outer Electrons | F2 (shared with 01), F3 filling the shells |
| 03 | Bonding Decides Conduction | F4 three bonds, one voltage |
| 04 | Conductors, Semiconductors, Insulators | F5 the band-gap lab, F6 resistance against temperature |
| 05 | Superconductors | F6 (its third curve), F7 the Meissner effect |
| 06 | Electricity as Electron Movement | F8 random motion and drift, F9 collisions make heat |
| 07 | Back to Textiles | F10 the material map, F11 static, F12 a dielectric in a field |
| 08 | Sources | — |

### The figures

Every figure uses No. 09's conventions: **petrol dots are free electrons wherever they actually move**; plum is hot or
high, indigo cool or low, mint a signal (§4 for the new classes). Every animated figure follows No. 09's player (it
draws only on screen, pauses under reduced motion, a tap plays it).

**F1. The periodic table, clickable** (part 01).

- 118 cells in the usual 18-column layout, the lanthanides and actinides in two rows below.
- **Shaded by element class** (§4, ruled): metal, metalloid, nonmetal, by fill alone (solid, hatched, empty). The
  staircase is also drawn as a line. Conductor class is a property of a material and is shown on click (F2).
- **Textile elements marked** with a thread glyph and a heavier outline: Ag, Cu, Au, Al, Fe, Cr, Ni (stainless,
  nichrome, plating), C, H, O, N, S (every polymer and PEDOT), Ga, In, Sn (liquid metal), Si, Ga, N, In, P, As (LEDs,
  sensors), Bi, Te (thermoelectric), Ti, Ni (NiTi), F (PVDF), Cl, Na, K (sweat).
- **Filters:** "textile elements only", and one class at a time (the others fade).
- **Tap or click a cell** to open F2 for it. Arrow keys move the selection; each cell is a button with a full label.
- **Group and period** headers can be tapped to highlight a column or row, with a line on what the column shares
  ("Group 11: one outer electron each — copper, silver, gold").
- **At 390** the 18 columns would be 19 px wide. So it shows as an overview map with three tappable regions (the left
  two groups, the transition metals, the right six), each opening a zoomed window of 44 px cells, plus a row of chips
  for the textile elements. Nothing scrolls sideways.

**F2. The atom panel** (parts 01–02), beside F1, or under it at 390.

- The chosen element's nucleus and shells, Bohr style, with each shell's count and the outer shell's electrons moving
  (petrol, the only animated part).
- A read-out: name, atomic number, group, period, class, outer electrons, and "where you meet it in a textile" for the
  marked elements (for example, Ag: "plated nylon yarn, skin electrodes").
- A caption that says where the drawing breaks: electrons are clouds, not orbits.

**F3. Filling the shells** (part 02). An animation: protons added one at a time from hydrogen to argon, the electrons
taking their places shell by shell; it stops at each noble gas ("full") and each group-1 metal ("one on its own").
Shows why the table's columns line up.

**F4. Three bonds, one voltage** (part 03). Three panels side by side (stacked at 390):

- **Metallic:** a grid of + ions in a sea of moving petrol dots.
- **Covalent:** atoms joined by pairs of dots that stay put between them.
- **Ionic:** a lattice of + and − ions, then the same salt dissolved in water.

A toggle applies a voltage across all three. Only the metal's sea drifts. The covalent pairs strain and stay. The solid
salt does nothing; the dissolved salt's ions move (+ one way, − the other). Two more states on the same toggle: a
conjugated chain with a hole passed along it (PEDOT), and the salt water labelled "sweat".

**F5. The band-gap lab** (part 04). The centrepiece.

- **Drawing:** a valence band and a conduction band as two filled strips with a gap between them. Electrons are petrol
  dots in the conduction band; holes are petrol rings in the valence band.
- **Three sliders:**
  - **Gap** 0–6 eV, with stops at metal (bands overlap), germanium 0.66, silicon 1.12, gallium arsenide 1.42, blue LED
    2.7, diamond 5.5, and a plastic.
  - **Temperature** 0–600 K, with room temperature marked.
  - **Doping:** none, n-type or p-type, with an amount in parts per million.
- **Read-outs:** carriers per cubic centimetre, conductivity relative to pure silicon at room temperature (log scale),
  and a plain verdict (conducts / a little, and it depends / doesn't).
- **The law it draws,** stated in the caption: intrinsic carriers go as exp(−gap ÷ 2kT); a dopant adds its own. The
  gate restates the same law.
- **One more toggle, "let it fall back":** an electron drops across the gap and gives off light. The read-out gives
  the wavelength (1240 ÷ gap). The light is drawn in its real colour (R5, ruled).
- **Challenges** (on the study page): make silicon conduct a thousand times better without heating it; make an LED
  glow blue; find the gap that stays an insulator at 600 K.

**F6. Resistance against temperature** (parts 04–05). One plot, three curves you can toggle:

- a metal (copper, nearly straight, rising);
- a semiconductor (a thermistor, falling steeply);
- a superconductor (falling slowly, then dropping to zero at its critical temperature).

Each curve differs by dash pattern and is labelled at its end; colour is never the only cue. A temperature slider
moves a marker along all three at once, with each reading. A fourth curve, nichrome (nearly flat), can be shown,
linking to No. 09's heater. Linear axis, with a log toggle so the thermistor and superconductor both read.

**F7. The Meissner effect** (part 05). A disc cooled past its critical temperature: field lines pass through it while
warm, are pushed out as it crosses, and a small magnet rises and floats. The same disc with only zero resistance (no
expulsion) is drawn beside it, so the two signatures are visibly different.

**F8. Random motion and drift** (part 06). Electrons in a wire moving fast in every direction. A voltage switches on
and they pick up a slow net drift (shown with a marked electron's path). Meanwhile a front sweeps along the wire at
near light speed, and an LED at the far end lights before the marked electron has visibly moved. Read-outs: random
speed about 1.6 million m/s, drift about 0.07 mm/s at 1 A/mm², signal about 2 × 10⁸ m/s. This extends the study page's
"Slow electrons, fast push" scene; it doesn't replace it.

**F9. Collisions make heat** (part 06). The same wire with its ions vibrating. Each collision passes energy to an ion
(it shakes harder, plum). A slider for temperature shows the opposite effect: hotter ions, more collisions, a higher
resistance, which ties to F6. A second slider swaps a pure metal for an alloy: extra off-grid atoms, more collisions at
any temperature (nichrome, stainless).

**F10. The material map** (part 07). Every textile conductor from the primer's §7 table, placed on a resistivity scale
(log) and grouped by **mechanism**: metallic sea, alloy, graphitic, percolating composite, doped polymer, liquid metal,
insulator. Tapping one gives its mechanism, its textile use and a pointer to the No. 09 diagram that shows it. This is
not No. 09's ladder, which is in Ω per metre of yarn; this one is the material, in Ω·m, and says why.

**F11. Static** (part 07). Nylon and polyester rubbed and pulled apart: electrons cross at the contact; on the
insulators they stay where they landed. Humidity raises a film of water that lets them leak away; a conductive
(anti-static) fibre gives them a path. Ties to No. 09's triboelectric harvester.

**F12. A dielectric in a field** (part 07). A capacitor with air, then polyester, then water between the plates. In
polyester the electron clouds shift slightly; in water whole molecules turn. The read-out gives εᵣ (1, 3, 80) and the
capacitance for No. 09's plate size. Ties to the capacitive sensor and the antenna.

### Textile ties, part by part

| Part | It explains, on No. 09 |
|---|---|
| 01 | why silver, copper and gold head the ladder (group 11); why every carrier polymer is an insulator (nonmetals) |
| 02 | the outer electron as the thing that moves in every No. 09 diagram |
| 03 | PEDOT ("conjugated polymer"); why sweat conducts and corrodes; galvanic corrosion |
| 04 | the temperature sensor; carbon fibre's falling resistance; why nichrome holds steady; p- and n-type in the thermoelectric; what an LED is |
| 05 | why no garment uses superconductors |
| 06 | the heater (P = I²R); drift; resistivity against Ω/m |
| 07 | the whole conductivity ladder, by cause; the triboelectric harvester; the capacitive sensor and the antenna's εᵣ |

---

## 4. Colour, inside the palette

**Ruled (R4, Eva, 14 Dec): the table is shaded by ELEMENT class only, and petrol stays "free electrons" in drawings
of materials, never on an element cell.** Element class (metal, metalloid, nonmetal) is a property of the element.
Conductor class is a property of a material, and one element makes materials of every class (primer §1). So:

| Element class | Cell | Second cue |
|---|---|---|
| Metal | solid neutral fill (`--color-line-strong`) | — |
| Metalloid | neutral hatching | the staircase line drawn between metals and nonmetals |
| Nonmetal | no fill, ink outline | — |

- No colour is spent on element class: the three differ by fill (solid, hatched, empty), so the table reads the same
  in greyscale.
- **Material behaviour is shown on click**, in the atom panel (F2): each marked element lists the materials it makes
  and what each does, for example carbon → graphite (conducts: a semimetal), diamond (insulator), nanotubes (metallic
  or semiconducting), the backbone of every polymer (insulator); copper → copper metal (conductor), copper(I) oxide
  (a p-type semiconductor); titanium → nickel–titanium wire (metal), titanium dioxide, the delustrant in polyester
  (a wide-gap semiconductor). Each material carries a small drawing of its own: free electrons as petrol dots where
  they exist, none where they don't.
- Plum and indigo keep No. 09's meanings (hot, cool) and are used only on temperature.
- Textile elements carry a thread glyph and a heavier outline; no colour is spent on them.
- Real materials (copper, silver, carbon) keep their `--st-*` colours where a material is drawn (DESIGN.md rule 10).
- The band lab's emitted light is drawn in its real colour, as content inside the drawing (R5).
- Text in every figure is ink, ink-2, dim or petrol only.
- F6's curves differ by dash and are labelled. No two curves differ by petrol against plum alone (rule 6).

---

## 5. The study chapter, "00 Atoms and Electrons"

Same pattern as the other six: watch, play, remember, check, harder.

**Watch.** F4 (three bonds, one voltage) and F6 (resistance against temperature), as study scenes, with the portrait
panels at 390 that PR 3 built for the others.

**Play.**

- The band-gap lab (F5), with three challenges (above), which count toward progress through V18's mechanism.
- "Where on the map?", a short game: a textile material is named (stainless steel, PEDOT:PSS, a blue LED, sweat) and
  the learner taps the elements it is made of on a small table. Wrong taps say what that element would add.

**Remember: proposed lines, each with where it breaks on the card's back.** Your ruling, one by one (audit P6 asks for
hooks, not definitions):

| Card | Proposed line | Why it should stick |
|---|---|---|
| valence | "The outer shell does the talking." | names the only electrons that matter |
| bonds | "Metals share the room; covalents hold hands; ionics trade and lock." | one image per bond, in conduction order |
| gap | "No stairs, metal. Short stairs, semiconductor. A cliff, insulator." | the band picture in one line |
| heat | "Heat jams a metal and frees a semiconductor." | the two directions of F6 |
| dope | "Dope a little, change a lot." | a part per million, a millionfold |
| disorder | "A perfect crystal doesn't resist; slubs and shaking do." | alloys and heat in one picture, in textile terms |
| super | "Cold enough, no fight at all." | zero R below the critical temperature |
| ions | "Sweat conducts with ions, not electrons." | why sweat conducts (ruled, R7) |

**Check.** About eight questions, written to PR 1's and PR 2's rules from the start: plausible distractors, the right
answer not the longest, a why-not for every wrong option. Topics: outer electrons by group; why stainless conducts
worse than copper; why a thermistor's R falls; what doping does; why superconductors aren't in garments; why sweat
conducts; what PEDOT's PSS is for; what εᵣ of water does to a capacitive sensor.

**Harder.**

- **Arrow grids** (three rows each, balanced up, down and same), for example: heat a copper wire (free electrons =,
  collisions ↑, R ↑); heat a silicon sensor (carriers ↑, R ↓, gap =); dope silicon with phosphorus (free electrons ↑,
  R ↓, gap =); alloy nickel into copper (ρ ↑, free electrons per atom about =, R ↑); cool a superconductor past its
  critical temperature (R ↓, field inside ↓, free electrons in the wire = — cooling pairs them, it doesn't add any); wet a polyester fabric (surface leakage ↑,
  static it holds ↓, εᵣ ↑).
- **Work it out:** a gap to an LED wavelength (1240 ÷ E); electrons per second in a current (I ÷ 1.6 × 10⁻¹⁹); drift
  speed from current, area and electron density.
- **Put it in order:** materials by resistivity (silver, copper, stainless, carbon fibre, PEDOT:PSS as coated, PET);
  materials by band gap (copper, germanium, silicon, gallium arsenide, diamond).

---

## 6. How this fixes the forward references (audit §1 P7), and the order of PR 4

**P7's two forward references.**

1. **Chapter 02's heater lab asks for a choice between silver-copper, stainless and carbon before chapter 03 says why
   they differ.** Half fixed. Chapter 00 (before 02) explains why their resistivities differ: a pure metal's free
   electrons against an alloy's built-in disorder against graphite's few carriers. The other half (survives sweat,
   flexes, joins) is still chapter 03's. Audit rank 15's one-sentence pointer in the heater lab is still owed. It
   becomes "why they differ in resistance: chapter 00; in everything else: chapter 03".
2. **Chapter 04 teaches resistive sensing but leaves the gauge factor to chapter 06.** Not fixed. The gauge factor is
   geometry and contacts (R = ρL/A, and touching loops), not atoms. The bridge sentence of rank 15 is still needed.
   Chapter 00 does add one piece: why carbon-loaded rubber's gauge factor is far higher than a metal's (its
   resistivity itself changes, because the contacts between particles change).

**What it fixes that P7 didn't list.** No. 09 names several things it never explains, and each gets a one-line "Why?
Shell by Shell §n" pointer (small text edits on No. 09, checked like S9):

- "Warmer atoms vibrate harder and scatter the electrons" (Temperature) → part 04, F6, F9;
- "Carbon fibre goes slightly the other way" → part 04;
- "conjugated polymer film" (PEDOT) → part 03;
- "steel conducts far worse than silver or copper" → part 04 (disorder);
- "p-type and n-type material" (Thermoelectric) → part 04 (doping);
- "triboelectric series" → part 07, F11;
- εᵣ in the capacitive sensor and the antenna → part 07, F12.

**PR 4 (a study chapter for parts 05–07).** The audit queued it next. Most of its "power" half rests on this layer:

- **Thermoelectric and Peltier** need p- and n-type carriers.
- **Triboelectric** needs electrons moving between insulators.
- **Piezoelectric** needs polarisation.
- **The antenna** needs permittivity.
- **EMS** needs ionic conduction (current in tissue is ions).

Its "acting" and "soft meets hard" halves (heating, shape memory, connectors) mostly don't.

**Recommendation:** build this layer before PR 4. Otherwise PR 4 would write its own mini-explanations of doping and
electron transfer, which this layer then makes redundant and which have to be rewritten as pointers. If you want the
coverage gap closed sooner, **split PR 4**: 4a (acting and soft meets hard) can run now, in parallel; 4b (antennas and
power) goes after chapter 00.

---

## 7. Build sequence, gates and cost

| PR | What | Cost |
|---|---|---|
| **A** | Field Note No. 12 (eight parts, F1–F12) with its own gate; a card on `/field-notes`; every note's "/ 11" counter to "/ 12"; No. 09's lede link and its seven "Why?" pointers | L (several days; F1, F5 and F6 are the bulk) |
| **B** | Study chapter 00 with its scenes, cards, checks, arrows, numbers, orders, challenges and the "Where on the map?" game; gate extensions | M–L |
| then | PR 4 as above (whole, or 4b only if 4a went first) | L |

**Gates.**

- **A new `tools/shell-by-shell/verify-page.mjs`,** modelled on `tools/smart-textiles/verify-page.mjs`, with a
  `--negative-control`:
  - every figure mounted and animated;
  - labels inside their frames;
  - no hex outside the `--st-*` owner;
  - reduced motion;
  - tap targets 44 px at 390;
  - no inner horizontal scroll;
  - Enlarge where a label is under 10 px.
- **Its physics clauses,** each restated in the gate rather than imported:
  - every element's shell counts sum to its atomic number;
  - main-group outer electrons follow the group rule;
  - the metalloid set is the declared one;
  - every textile mark has a "where you meet it" line;
  - F5's carriers follow exp(−Eg/2kT) and the doping law;
  - F6's curves follow the linear TCR, the thermistor's B law and zero below the critical temperature;
  - F8's numbers;
  - F12's capacitance.
- **`verify-study.mjs`:**
  - V1's scene count and V5's slider count move;
  - V18 learns the new challenges;
  - V20 restates the band lab's law;
  - V21–V28 cover the new data with no new code (shuffles, longest option, why-nots, balanced arrows).
- **`verify-site-palette.mjs`** covers the new page automatically.

None of these run in CI. Since #335/#340 no workflow names these files, so a PR here runs only `site-palette` and
Netlify; the gates are run by hand, as for No. 09.

**The element data.** 118 records: symbol, name, atomic number, group, period, class, shell counts. They are typed once
from a single named reference (PubChem's periodic table, cross-checked against IUPAC's for names and numbers) and held
by the gate's own checks (sums, group rule). It is the one large table on the page, so it gets the same discipline as
the study page's data.

---

## 8. Rulings (Eva, 14 Dec, on #617)

| # | Question | Ruled |
|---|---|---|
| R1 | Placement | **Yes:** Field Note No. 12 plus a study chapter 00 in the existing study page |
| R2 | Title | **Yes:** "Shell by Shell — Why some materials conduct" |
| R3 | Does No. 09's "nothing is static" rule carry to No. 12? | **Yes** |
| R4 | Conductor classes drawn as petrol on the table | **No, a correctness fix:** shade the table by element class only; show material behaviour on click; petrol stays "free electrons" in drawings of materials (§4) |
| R5 | The band lab's emitted light | **Yes, real colour** |
| R6 | The metalloid list: B, Si, Ge, As, Sb, Te; Po and At "disputed"; past 103 faint as "predicted" | **Yes** |
| R7 | The eight lines to remember (§5) | **Kept**, except ions → "Sweat conducts with ions, not electrons." |
| R8 | Everyone's study progress percent drops a little | **Accepted** |
| R9 | Order | **This layer first, then PR 4 whole** |
| R10 | The analogies | Verdict in `docs/atoms-to-electrons-accuracy.md` |
