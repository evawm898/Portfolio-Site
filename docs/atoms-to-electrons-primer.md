# Atoms to electrons: a primer for the Smart Textiles notes

Written for Eva. It assumes you know fibres, yarns and fabrics well and have forgotten high-school chemistry. It covers
what the "atoms to electrons" layer of the site would teach, in the order it would teach it. Every number here is in
`docs/atoms-to-electrons-accuracy.md` with its source and status.

Every analogy is followed by **where it breaks**. An analogy that is not marked that way is a picture to hold, not a
claim.

---

## 0. The one idea

Whether a material conducts comes down to one question: **are there electrons that are free to move, and room for them
to move into?**

- A metal has about 10²⁰ free electrons per cubic millimetre (copper: 8.5 × 10¹⁹, a hundred billion billion).
- A plastic has essentially none.
- A semiconductor has a few, and the number changes a great deal with heat, light and a tiny amount of added impurity.

Everything below explains why, starting from the atom.

---

## 1. The periodic table as a map

The periodic table lists the 118 known elements in order of how many protons each has (its atomic number). It is
arranged so that elements in the same column behave alike.

- **Rows are periods (1 to 7).** Each new row starts a new outer shell of electrons.
- **Columns are groups (1 to 18).** Elements in a group have the same number of electrons in their outer shell, and
  that is why they behave alike.

**Three territories.**

- **Metals** fill the left and the middle, and are most of the table.
- **Nonmetals** sit at the top right: carbon, nitrogen, oxygen, sulfur, the halogens, the noble gases. Hydrogen sits at
  the top left but behaves as a nonmetal.
- **Metalloids** form a staircase between the two. The usual list is boron, silicon, germanium, arsenic, antimony and
  tellurium; chemists argue about the edges. The semiconductors live on and around this staircase.

**What the position tells you about the outer (valence) electrons.**

| Where | Valence electrons | What that means |
|---|---|---|
| Group 1 (lithium, sodium…) | 1 | gives it away easily: a metal |
| Group 2 | 2 | gives them away: a metal |
| Groups 3–12 (the transition metals) | usually 1 or 2 in the outermost shell, plus a busy shell underneath | metals; the details are messy |
| Group 11 (copper, silver, gold) | 1 outer electron over a full shell | the best conductors of all |
| Group 14 (carbon, silicon, germanium) | 4 | half full: shares with four neighbours; the semiconductor column |
| Groups 15–17 (nitrogen, oxygen, chlorine…) | 5, 6, 7 | want to gain or share electrons: nonmetals |
| Group 18 (neon, argon…) | 8 (helium 2) | full; does almost nothing |

**The rule of thumb:** the further left and down, the more readily an element gives up its outer electrons, and the
more metallic it is. The further right and up, the more it holds on to them.

> **Textile reading.** Silver, copper and gold are all in group 11: one loosely held outer electron each, which is why
> they head the conductivity ladder. Carbon is in group 14 with silicon, which is why carbon can behave as a conductor
> (graphite, carbon fibre), a semiconductor (some nanotubes) or an insulator (diamond, and the carbon backbone of every
> plastic) depending on how its atoms are bonded. Every textile polymer is made of nonmetals (carbon, hydrogen,
> oxygen, nitrogen) and is an insulator for that reason.

**Where the map breaks.** An element's territory is about the element alone. A material in a garment is usually a
compound, an alloy or a polymer, and its behaviour comes from how its atoms are bonded, not only from where they sit.
Stainless steel is mostly iron, a metal, yet conducts about 43 times worse than copper. PEDOT:PSS is made entirely of
nonmetals, yet conducts. The map tells you what an element tends to do; part 3 tells you what a material does.

---

## 2. Atoms: nucleus, shells, outer electrons

An atom is a tiny, heavy nucleus (protons and neutrons) with electrons around it. Almost all of the atom is empty
space: the nucleus is about a hundred-thousandth of the atom's width.

Electrons sit in **shells**: energy levels at increasing distance from the nucleus. Each shell holds a fixed number:
2, then 8, then 18, then 32 (the rule is 2n²). School teaches "2, 8, 8" because after argon the filling order gets
complicated; it is a simplification, not the rule.

**The outer electrons decide everything here.** The inner shells are full and tightly held; they take no part in
conduction or bonding. The outer (valence) electrons are the ones that are shared, traded or set loose, and so they
decide whether a material is a metal, a plastic or a semiconductor.

**Analogy: a theatre.** The nucleus is the stage. Shells are tiers of seats, each tier further back and with more
seats. The front tiers are full and nobody moves. Only the people in the back row, with empty seats around them, can
get up and walk about.

**Where it breaks.**

- Electrons are not little balls sitting in seats or circling in orbits. Each one is a cloud of probability, and a
  "shell" is an energy, not a place.
- The usual drawing (rings round a dot, as on the site) is the 1913 Bohr picture. It is right about energy levels and
  counting, wrong about shape. The site would use it and say so.

---

## 3. Bonding decides conduction

Atoms bond by doing something with their outer electrons. There are three main ways, and each gives a different
answer to the one question in §0.

### Metallic bonding: a shared sea

Metal atoms each give up their one or two outer electrons to the whole piece of metal. What is left is a regular
grid of positive ions sitting in a "sea" of electrons that belong to no atom in particular. Those electrons are free to
move, so a metal conducts.

In copper that is about one free electron per atom: 8.5 × 10²⁸ per cubic metre, roughly 85 billion billion per cubic
millimetre.

**Analogy: a crowded station concourse.** The ions are the pillars, the electrons are the crowd milling between them.
Everyone is moving all the time, in every direction. Open the gates at one end (a voltage) and the whole crowd drifts
slowly that way while still milling.

**Where it breaks.** The electrons are not a classical crowd. Most of them cannot change what they are doing at all,
because every nearby energy state is already taken (part 4's "band" picture). Only the ones at the top of the energy
ladder carry current. The analogy gets the free movement right and the numbers wrong.

### Covalent bonding: shared and held

Nonmetal atoms share pairs of electrons between neighbours, and each pair stays between its two atoms. No electron is
free, so a covalent material is an insulator. This is every textile polymer: polyester, nylon, polypropylene, cotton
and wool all have backbones of carbon, oxygen and nitrogen held by shared pairs.

**The exception that matters for textiles: conjugated polymers.** If a carbon chain alternates single and double
bonds, the extra electrons of the double bonds spread along the chain instead of staying put. That alone is not
enough; the chain must also be **doped** (part 4) by taking electrons away, which leaves gaps that can move along it.
PEDOT:PSS is this: PEDOT is the conjugated, doped chain; PSS is the negatively charged partner that holds the doping in
place and lets it disperse in water. The polyacetylene version (iodine raised its conductivity millions of times) earned the 2000 Nobel Prize in Chemistry.

**Analogy: people in fixed pairs.** Each pair holds hands and won't let go. A conjugated chain is a queue passing
parcels hand to hand; doping takes one parcel away, so there is an empty hand for the next parcel to move into.

**Where it breaks.** The queue passes parcels well along one chain and badly from chain to chain. Real PEDOT:PSS is a
tangle of short chains, so how well it conducts depends mostly on how the chains are packed. That is why processing
changes its conductivity ten-thousandfold or more, which an analogy about one chain cannot show.

### Ionic bonding: traded, then locked

One atom hands electrons to another outright (sodium gives one to chlorine), and the two charged ions stick together
in a crystal. In the solid, the ions are locked in place and the electrons are held tight, so salt is an insulator.

Dissolve it in water and the ions come apart and can move. **Salt water conducts by moving ions, not electrons.** That
is why sweat matters so much on the note: it carries charge between traces, corrodes metals (galvanic corrosion is
ions at work) and makes silver migrate.

**Where the three-way split breaks.** Real bonds are a spectrum. Most materials are partly one and partly another, and
semiconductors such as gallium nitride are covalent with an ionic lean. The three boxes are the ends of the spectrum,
which is where the teaching value is.

---

## 4. Conductors, semiconductors, insulators: the band picture

When billions of atoms bond into a solid, their outer electrons' energy levels smear into **bands**.

- The **valence band** is the electrons doing the bonding.
- The **conduction band** is the energies where an electron is free to move through the material.
- Between them there may be a **band gap**: energies no electron can have. It is measured in electron-volts (eV).

| Kind | Band picture | Result |
|---|---|---|
| **Metal** | The bands overlap, or a band is only part full. No gap. | Free electrons always. Conducts. |
| **Semiconductor** | A small gap (silicon 1.12 eV, germanium 0.66, gallium arsenide 1.42). | A few electrons are knocked across it by heat or light. Conducts a little, and the amount is controllable. |
| **Insulator** | A wide gap (diamond about 5.5 eV; plastics several eV). | Essentially no electron ever makes the jump. Doesn't conduct. |

**How big is "small"?** The energy of random heat at room temperature is about 0.025 eV. Silicon's gap is more than 40
times that. Only a tiny fraction of electrons get across: in pure silicon about 10¹⁰ per cubic centimetre, against
about 10²³ free electrons in the same volume of copper.

**When an electron crosses the gap it leaves a hole** in the valence band. A hole behaves like a positive charge that
can also move. So a semiconductor carries current two ways: electrons in the conduction band, holes in the valence band.

**Analogy: a packed balcony and an empty dance floor.** The valence band is a balcony where every seat is taken:
nobody can move, because there is nowhere to move to. The conduction band is the dance floor above it, nearly empty.
The band gap is the staircase between them. In a metal there is no staircase. In an insulator it is too tall to climb.
A semiconductor's is short enough that a few people get up it. Each one who does leaves an empty seat, and the people on
the balcony can shuffle along into it (the hole moving).

**Where it breaks.** Bands are energies, not places: the electrons on the "dance floor" are in the same physical space
as the ones on the "balcony". And a hole is not just an empty seat; it moves and responds to a voltage as if it were a
positive particle in its own right.

### Temperature: the opposite directions

- **Metals: hotter, more resistance.** The number of free electrons doesn't change. The ions vibrate harder and the
  electrons bump into them more. Copper rises about 0.39% per degree; platinum 0.385% (the standard thermometer
  metal).
- **Semiconductors: hotter, less resistance.** More electrons get kicked across the gap, and that outweighs the extra
  bumping. A thermistor falls by about 2 to 6% per degree.
- **Carbon fibre** sits in between: it is graphite-like, has few carriers, and its resistance falls slightly as it
  warms, like a semiconductor's.

> **Key insight, worth carrying everywhere:** a perfect, perfectly still crystal would not resist at all. Resistance
> comes from **disorder** (impurities, alloying atoms, grain boundaries, defects) and from **vibration** (heat).
> That one sentence explains why pure silver and copper beat alloys, why stainless steel and nichrome conduct badly (an
> alloy is built-in disorder), why heat raises a metal's resistance, and why nichrome's barely changes (its disorder
> already dominates, so the extra vibration adds little).

**Analogy for disorder: a yarn with slubs.** A smooth filament yarn runs through a guide; a slubby one snags. Alloying
atoms are slubs for electrons.

**Where it breaks.** An electron is a wave. A perfectly regular lattice of ions, however dense, doesn't snag it at all;
only irregularity does. A yarn guide would snag on a dense, regular yarn too.

### Doping: a little impurity, a lot of change

Add a tiny amount of a neighbouring element to a semiconductor and you change how many carriers it has.

- **n-type:** add an atom with one more outer electron (phosphorus in silicon). The extra electron has no bond to make,
  so it wanders: extra free electrons, carrying negative charge.
- **p-type:** add an atom with one fewer (boron in silicon). It leaves a bond one electron short: an extra hole,
  carrying positive charge.

How much? One dopant atom per million silicon atoms gives about 5 × 10¹⁶ carriers per cubic centimetre, around a
million times what pure silicon has. A part per million, and the conductivity goes up roughly a millionfold.

Where an n-type region meets a p-type one is a **p–n junction**, and nearly every semiconductor device is built on
one: diodes, LEDs, solar cells, thermoelectric legs, transistors.

**Where the polymer meaning differs.** "Doping" a conjugated polymer such as PEDOT is the same idea (change the carrier
count) by a different route: it is a chemical oxidation, at a level of whole percent, not parts per million. Same
word, different scale.

---

## 5. Superconductors

Cool certain materials below a **critical temperature** and their resistance does not merely fall; it vanishes. A
current set going in a superconducting loop keeps going with no measurable loss.

- **1911:** Heike Kamerlingh Onnes saw mercury's resistance disappear at about 4.2 K (−269 °C).
- **1933:** Meissner and Ochsenfeld found the second signature: a superconductor pushes magnetic field out of itself
  (the **Meissner effect**). That is what makes a magnet float above one. Zero resistance alone wouldn't do that, which
  is how you know superconductivity is a new state of matter and not just "a very good conductor".
- **1987:** a copper-oxide ceramic (YBCO) was found to superconduct at about 93 K, above the 77 K at which liquid
  nitrogen boils. The record at normal pressure since 1993 is about 133 K (−140 °C), in a mercury-based copper oxide.

**Why the electrons stop being scattered (concept only).** Below the critical temperature, electrons pair up and the
pairs move as one coordinated state. A single bump can no longer knock one electron off course, because it would have
to disturb the whole state.

**Analogy: a marching band.** A crowd of individuals gets jostled; a marching band in lockstep walks through the same
crowd untouched.

**Where it breaks.** The pairing is quantum-mechanical and has no everyday equivalent. The analogy explains only "why
there is nothing to scatter"; it cannot explain why it happens at a particular temperature, or why the field is expelled.

**Why they don't show up in wearables (the honest line).** Every superconductor known at normal pressure needs cooling
to at least −140 °C, and the practical ones (the niobium–titanium in MRI magnets) need liquid helium. A garment can't
carry a cryostat. The ceramic high-temperature ones are also brittle. They also stop superconducting above a critical
current and a critical magnetic field. Claims of room-temperature superconductors have repeatedly not held up: two of Ranga Dias's Nature papers were
retracted (2022, 2023), and 2023's LK-99 turned out to owe its resistance drop to a copper sulfide impurity. A smart
textile's resistance problems are solved by better conductors and shorter paths, not by superconductors.

---

## 6. Electricity as electron movement

| Quantity | What it is | Unit | Study-page word |
|---|---|---|---|
| Charge | an amount of electricity; one electron is 1.6 × 10⁻¹⁹ coulomb | coulomb (C) | — |
| Current | charge passing a point per second; 1 A is 6.2 × 10¹⁸ electrons a second | amp (A) | the flow |
| Voltage | the push: energy given to each unit of charge | volt (V) | the push |
| Resistance | how hard a particular object fights the flow; R = V / I | ohm (Ω) | the fight |
| Resistivity | how hard a *material* fights, independent of shape; R = ρL/A | ohm-metre (Ω·m) | — |

**Resistivity vs resistance.** Resistivity (ρ) belongs to the material, like a fibre's density. Resistance (R) belongs
to a particular object, and also depends on its length and cross-section, like a yarn's tex. The study page already
uses this: "Ω/m is the tex of conductivity".

**Slow electrons, fast signal.** In a copper wire the electrons are already moving very fast at random, around 1.6
million metres a second, in every direction, so on average they go nowhere. Apply a voltage and the whole crowd picks
up a tiny net drift, about 0.07 mm a second at 1 A per square millimetre: slower than a snail. Yet a light comes on
instantly, because the electric field that pushes them travels along the wire at a large fraction of the speed of light
(typically 60–90% in a cable). The wire was already full of electrons; the push reaches them all almost at once.

**Why resistance makes heat.** On the way, drifting electrons collide with the vibrating ions and hand over the energy
the voltage gave them. That energy becomes vibration, which is heat. That is P = I²R (or V²/R at a fixed battery
voltage), and it is the heater part of the note.

**Analogy: water in a hose.** Voltage is pressure, current is flow rate, resistance is a narrow or clogged section.

**Where it breaks.** Water moves where the pressure pushes it at the speed it flows. In a wire the push travels as a
field, almost at light speed, while the electrons crawl. The marbles-in-a-tube picture on the study page is better, if
it says the push is the field, not marbles shoving each other (audit A16).

---

## 7. Back to textiles

| Material | How it conducts (or doesn't) | Ties to |
|---|---|---|
| **Silver** | Metallic sea; group 11, one free electron per atom; the lowest resistivity of any element at room temperature | plated yarns, skin electrodes |
| **Copper** | The same mechanism, 6% behind silver; reacts with sweat and oxygen | enamelled and alloy wire |
| **Gold** | The same mechanism; noble (doesn't react), so its surface stays clean | contacts |
| **Stainless steel** | Metallic, but an alloy of iron, chromium and nickel: built-in disorder scatters electrons, so about 43× copper | durable traces, heaters |
| **Nichrome** | Alloy disorder dominates, so resistance is high and barely changes with heat | heater wire |
| **Carbon fibre, graphite** | Sheets of carbon with delocalised electrons along each sheet; few carriers (graphite is a semimetal), resistance falls slightly with heat | heaters, sensors |
| **Carbon black in a polymer** | Islands of conducting carbon in an insulator; conducts only where particles touch (percolation), so stretch and pressure move it | strain and pressure sensors |
| **Graphene** | One sheet of graphite: no band gap, very mobile electrons | research coatings |
| **Carbon nanotubes** | A rolled-up sheet; about a third of the possible rollings are metallic, the rest semiconducting | conductive yarns and coatings |
| **PEDOT:PSS** | A conjugated polymer, p-doped (holes are the carriers); conductivity set by chain packing | soft electrodes, coatings |
| **Liquid metal (EGaIn)** | Metallic sea in a liquid: gallium–indium melts at 15.5 °C; about 17× copper's resistivity but stretches without breaking | stretchable wiring |
| **Polyester, nylon** | Covalent, wide gap: insulators, more than 20 orders of magnitude above copper (PET film about 10¹⁶ Ω·m) | every carrier yarn, insulation |
| **Static** | Rubbing two different insulators moves electrons from one surface to the other (nylon and skin tend to give, polyester to take); in an insulator the charge can't flow away, and a dry, low-regain fibre holds it longest | the note's triboelectric harvester, anti-static yarns |
| **Dielectrics** | An insulator in an electric field doesn't conduct, but its charges shift or its molecules turn (polarise). εᵣ measures how much: air 1, polyester about 3, water about 80 | capacitive sensors, the textile antenna |
| **LEDs** | A p–n junction: an electron falls across the gap and gives off light of that energy. Wavelength (nm) ≈ 1240 ÷ gap (eV); red about 1.9 eV, blue about 2.7 | e-textile lighting |
| **Thermistors, temperature sensors** | Semiconductors: resistance falls with heat | temperature sensing |
| **Thermoelectric legs** | p-type and n-type semiconductor legs (bismuth telluride, or PEDOT for a soft one) in series; heat drives carriers from the hot end to the cold end | body-heat harvesting |
| **Photodiodes, pulse sensors** | A p–n junction run backwards: light knocks electrons across the gap and makes a current | optical heart-rate |

---

## 8. What to carry away

1. Conduction needs electrons that are free to move and room for them to move into.
2. The outer electrons decide that, and the periodic table tells you roughly how many an element has.
3. Bonding decides whether they are shared freely (metal), held in pairs (covalent) or traded and locked (ionic).
4. The band gap sorts conductors, semiconductors and insulators; heat and doping move semiconductors and not metals.
5. Resistance is disorder plus vibration. Alloys and heat raise it; superconductivity removes it, but only far below
   any temperature a garment sees.
6. Electrons crawl; the push is fast; collisions make heat.
