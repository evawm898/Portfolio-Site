# Atoms to electrons accuracy sheet: claim → source → status

Covers every factual claim in `docs/atoms-to-electrons-primer.md` and the figure specs in
`docs/atoms-to-electrons-plan.md`. Nothing is on a page yet; this is the list a build must hold to.

**How to read the status column** (the same as `docs/textile-101-accuracy.md`)

- **Sourced** — a named source gives the figure or statement.
- **Sourced (weak)** — the only sources found were trade sites, vendor pages, an encyclopedia or a classroom handout.
- **Unsourced** — standard textbook knowledge that this run could not tie to a retrieved source.
- **Eva to verify** — listed again at the end with the specific question.

**A caveat on every source below.** The fact-check ran by web search only. Each "source gives" is the search-result
excerpt, not the page read in full. Figures already checked by the Smart Textiles audit (`docs/smart-textiles-audit.md`
§2, §5) are marked "audit" and were not searched again.

## Part 01 — the periodic table

| Claim | Source and what it gives | Status |
|---|---|---|
| 118 known elements | Wikipedia "Periodic table": "currently 118 known chemical elements"; IUPAC confirms the 2016 naming of 113, 115, 117, 118 — iupac.org/what-we-do/periodic-table-of-elements | Sourced |
| Groups numbered 1–18 | IUPAC recommendation since 1988 (via Wikipedia "Periodic table") | Sourced (weak) |
| Periods 1–7; each new row starts a new outer shell | Textbook convention | Unsourced |
| Elements in a group behave alike because they share an outer-electron count | Textbook convention; UCF *Chemistry Fundamentals* ch. 2 "The periodic table" | Sourced (weak) |
| Metalloids form a staircase between metals and nonmetals | UCF *Chemistry Fundamentals*; Calgary chem textbook: "roughly form a staircase line" | Sourced (weak) |
| The usual metalloids are B, Si, Ge, As, Sb, Te; the edges are argued | Not in the excerpts seen; Wikipedia "Names for sets of chemical elements" was returned but not quoted | **Eva to verify** (a convention; R6) |
| Metals are most of the table | Not confirmed by the excerpts (no count of metals was found) | Unsourced |
| Main-group outer electrons: group 1 → 1, 2 → 2, 13–18 → 3–8; helium 2 | Textbook convention | Unsourced |
| Cu, Ag, Au each have one outer s electron over a full d shell | Textbook electron configurations ([Ar]3d¹⁰4s¹ etc.); HyperPhysics notes copper has "one free electron per atom" | Sourced for the free-electron count; configurations unsourced here |
| Left and down = more metallic; right and up = holds electrons | Textbook periodic trend (electronegativity, ionisation energy) | Unsourced |
| Stainless steel ≈ 43 × copper's resistivity | audit (304 stainless 7.2 × 10⁻⁷ Ω·m; copper 1.68 × 10⁻⁸) | Sourced (audit) |

## Part 02 — atoms and shells

| Claim | Source and what it gives | Status |
|---|---|---|
| The nucleus is about a hundred-thousandth of the atom's width | Textbook order of magnitude (femtometres against ~0.1 nm) | Unsourced |
| Shell capacities 2, 8, 18, 32 (2n²); "2, 8, 8" is a school simplification | Textbook | Unsourced |
| Electrons are probability clouds; the ring drawing is the 1913 Bohr model | Textbook | Unsourced |

## Part 03 — bonding

| Claim | Source and what it gives | Status |
|---|---|---|
| Copper has about 8.5 × 10²⁸ free electrons per m³, about one per atom | HyperPhysics "Fermi energies" table: 8.47 × 10²⁸ m⁻³ (from Ashcroft and Mermin) — hyperphysics.gsu.edu/hbase/Tables/fermi.html | Sourced |
| Covalent polymers (PET, nylon) are insulators | Professional Plastics "Electrical properties of plastics": PET 10¹³ to > 10¹⁴ Ω·cm, PA 6,6 10¹¹–10¹³ Ω·cm; AZoM PET > 10¹⁴ Ω·cm; SpecialChem: 10¹²–10¹⁶ Ω·cm is "excellent insulation" | Sourced (weak) |
| Copper to PET is more than 20 orders of magnitude | Mylar 92 EL/C and Mylar C datasheets: 10¹⁸ Ω·cm at 25 °C (ASTM D257) = 10¹⁶ Ω·m, against copper's 1.68 × 10⁻⁸: 24 orders. Moulding-grade PET reads lower (AZoM > 10¹⁴ Ω·cm), still past 20 | Sourced |
| Nylon's resistivity falls when it absorbs moisture | Professional Plastics note on moisture and test conditions | Sourced (weak) |
| A conjugated chain alternates single and double bonds; doping removes (p) or adds (n) electrons so carriers move along the chain | Nobel Prize in Chemistry 2000, popular information: "removing electrons from (oxidation), or inserting them into (reduction)"; conducting-polymer review (PMC6774040): "p-doping removes electrons from the π-system" | Sourced |
| Iodine doping raised polyacetylene's conductivity "millions of times" | Nobel 2000 illustrated presentation and Physics World: "a factor of 10 million"; Nobel's advanced information gives 10⁹. The page says "millions of times", which both support | Sourced (ruled, 14 Dec) |
| 2000 Nobel Prize in Chemistry to Heeger, MacDiarmid, Shirakawa, "for the discovery and development of conductive polymers" | nobelprize.org | Sourced |
| In PEDOT:PSS, PEDOT carries positive charge (holes) and PSS is the negative partner that dopes, stabilises and disperses it in water | Azman et al., *Materials Advances* 2021, d1ma00290b (abstract): PSS "serves as a dopant and stabilizer … through a charge balance"; PMC7022521 on PEDOT⁺ / PSS⁻ | Sourced |
| PEDOT:PSS conductivity spans roughly 10⁻⁴ to 10³ S/cm with processing; best treated films ~4,400 S/cm | review excerpt (10⁻⁴–10³ S/cm); audit A2 (4,400 S/cm) | Sourced |
| Conductivity depends on chain packing (PSS-rich amorphous vs ordered, extended PEDOT) | review excerpt on morphology | Sourced |
| Salt water conducts by moving ions | Textbook | Unsourced |
| Galvanic corrosion and silver migration need water and ions | audit (the study page's existing cards) | Sourced (audit) |
| Bonds are a spectrum; GaN is covalent with an ionic lean | Textbook | Unsourced |

## Part 04 — bands, temperature, doping

| Claim | Source and what it gives | Status |
|---|---|---|
| Si 1.12 eV, Ge 0.66, GaAs 1.42, diamond ~5.5 eV (300 K) | HyperPhysics "Semiconductor band gaps"; PMC6267421 table 1 (1.12, 0.67, 1.42, 5.47) | Sourced |
| Plastics have gaps of "several eV" | Not searched | Unsourced |
| kT at room temperature ≈ 0.025 eV | Physical constant (k = 8.617 × 10⁻⁵ eV/K × 300 K) | Unsourced (arithmetic) |
| Pure silicon has about 10¹⁰ carriers per cm³ at 300 K | pveducation.org property table (1 × 10¹⁰); Altermatt 9.65 × 10⁹; reassessment 1.08 × 10¹⁰ | Sourced |
| A hole behaves like a mobile positive charge | Textbook | Unsourced |
| Copper's resistance rises ~0.39 %/°C; platinum 0.385 %/°C | audit (IEC 60751 for Pt) | Sourced (audit) |
| NTC thermistors fall about 2–6 %/°C | Panasonic NTC catalogue: −2.8 to −5.1 %/°C; Murata worked example −3.2 %/°C; a maker's "−2 to −6 %" | Sourced |
| Carbon fibre's resistance falls slightly with heat | audit A3 (Toray T300; carbon PTC/NTC review) | Sourced (audit) |
| A perfect, still crystal doesn't resist; resistance is disorder plus vibration | Matthiessen's rule: resistivity = a temperature-dependent part from the pure metal plus a residual part from "lattice defects, impurities" (excerpts from PhysRevB 2, 2961 and others) | Sourced (for the split); "a perfect crystal doesn't resist" is the textbook Bloch result, unsourced here |
| Alloys conduct worse than pure metals because the extra atoms scatter electrons | Same Matthiessen excerpts (impurity term) | Sourced |
| Nichrome's resistance barely changes with heat | audit (Kanthal Nikrothal 80: factor 1.00 at 20 °C, 1.01 at 100 °C) | Sourced (audit) |
| Nichrome holds steady *because* its disorder term dominates | Matthiessen's rule (the residual term is temperature-independent; when it dominates, the temperature slope is a small share of the total) | Sourced (ruled correct, 14 Dec) |
| n-type: an extra outer electron (P in Si); p-type: one fewer (B in Si) | Textbook | Unsourced |
| One dopant per million Si atoms gives ~5 × 10¹⁶ carriers/cm³, about a million times the intrinsic count | Arithmetic from Si's atom density (5 × 10²² cm⁻³, pveducation table) and 10¹⁰ intrinsic | Sourced (arithmetic; ruled correct, 14 Dec; it ignores the small fall in mobility at that doping) |
| Polymer doping is a chemical oxidation at percent levels, not parts per million | Nobel 2000 (oxidation/reduction); the percent level is not in the excerpts | Sourced in part |
| Nearly every semiconductor device is built on a p–n junction | Textbook | Unsourced |

## Part 05 — superconductors

| Claim | Source and what it gives | Status |
|---|---|---|
| 1911, Kamerlingh Onnes, mercury, ~4.2 K | Wikipedia "History of superconductivity": 4.19 K; Physics Today "The discovery of superconductivity"; RSC Education | Sourced |
| 1933, Meissner and Ochsenfeld: a superconductor expels magnetic field | Wiley excerpt ("perfect diamagnetism"); Wikipedia "History of superconductivity" | Sourced |
| Expulsion shows it is a new state, not just zero resistance | Textbook (a perfect conductor would trap, not expel, a field) | Unsourced |
| 1987, YBCO at ~93 K | "Superconductivity at 93 K in a new mixed-phase Y-Ba-Cu-O compound system at ambient pressure" (Wu et al.); EBSCO gives 92 K | Sourced |
| Liquid nitrogen boils at 77 K | Physical constant; not in the excerpts | Unsourced |
| Ambient-pressure record ~133 K (Hg-Ba-Ca-Cu-O, 1993) | Schilling et al., *Nature* 363, 56 (1993), "above 130 K", max ~133 K | Sourced. A 2026 preprint's 151 K is not mentioned (cut, 14 Dec) |
| ~164 K under high pressure | NIST HTS database / review excerpts | Sourced (weak); not on the page as planned |
| A persistent current shows no measurable decay | Not searched | Unsourced |
| Electrons pair and move as one coordinated state (BCS, concept only) | Textbook | Unsourced |
| Practical superconducting wire (NbTi in MRI magnets) needs liquid helium | Not searched | Unsourced |
| Ceramic high-temperature superconductors are brittle; there are critical current and field limits | Textbook | Unsourced |
| Claims of room-temperature superconductors have repeatedly not held up | Dias et al., N-doped lutetium hydride, *Nature* 2023: retracted (Retraction Note, *Nature* 624, 14 Dec 2023, PMID 37935926); his 2020 *Nature* paper retracted Sept 2022 (Science News). LK-99 (2023): the resistance drop matches copper(I) sulfide's phase change near 104 °C (Jain, arXiv 2308.05222); a CAS study in *Matter* found Cu₂S and no zero resistance; pure samples are insulating | Sourced (kept, 14 Dec) |

## Part 06 — electricity as electron movement

| Claim | Source and what it gives | Status |
|---|---|---|
| One electron carries 1.6 × 10⁻¹⁹ C; 1 A = 6.24 × 10¹⁸ electrons a second | Physical constant | Unsourced (constant) |
| Copper's electrons move at about 1.57 × 10⁶ m/s at random (the Fermi velocity) | HyperPhysics Fermi table: 1.57 × 10⁶ m/s; arXiv 2507.11811 quotes the same | Sourced |
| Drift ≈ 0.07 mm/s at 1 A/mm² | audit (0.074 mm/s) | Sourced (audit) |
| A signal travels in a cable at typically 60–90 % of light speed; it is the field in the dielectric that travels | Wikipedia "Velocity factor"; Cablefax; everythingrf: foam ~90 %, solid PTFE ~70 %, some data cable 0.42–0.72 | Sourced (weak); worded "typically" (ruled, 14 Dec) |
| Collisions with vibrating ions turn the electrons' energy into heat (Joule heating) | Textbook; HyperPhysics "Microscopic view of Ohm's law" returned but not quoted | Unsourced |
| P = I²R; V²/R at a fixed voltage | audit A7 | Sourced (audit) |
| Resistivity is a material property; R = ρL/A | audit; the study page's card `longthin` | Sourced (audit) |

## Part 07 — textiles

| Claim | Source and what it gives | Status |
|---|---|---|
| Silver has the lowest resistivity of any element at room temperature; copper 6 % behind | audit (1.59, 1.68 × 10⁻⁸ Ω·m) | Sourced (audit) |
| Gold doesn't tarnish | audit (study page's gold card) | Sourced (audit) |
| Graphite is a semimetal; graphene has no band gap | Castro Neto, Guinea, Peres, Novoselov and Geim, "The electronic properties of graphene", *Rev. Mod. Phys.* 81, 109 (2009), doi 10.1103/RevModPhys.81.109: graphene's bands touch at the Dirac points (no gap); graphite "a semimetal" | Sourced (ruled, 14 Dec) |
| About a third of single-walled nanotubes are metallic, the rest semiconducting | arXiv 2501.14813 (the 2n + m rule); arXiv 2509.00947; arXiv 1810.02928 (only armchair tubes are strictly gapless) | Sourced |
| Carbon black in a polymer conducts by percolation | No. 09 (shipped, audited) | Sourced (audit) |
| EGaIn: 78.6 % Ga / 21.4 % In by weight, melts at 15.5 °C | review of gallium alloys (PMC7312306 table) | Sourced |
| EGaIn resistivity 29.4 µΩ·cm (≈ 3.4 × 10⁶ S/m), about 17 × copper | the same table; the conversion is my arithmetic | Sourced |
| Galinstan melts at about −19 °C | Wikipedia "Galinstan" (−19 °C; one table gives 10.7 °C for another composition) | Sourced (weak) |
| Liquid metal stretches without breaking (several hundred percent in silicone) | audit A12 (Park, Majidi and Wood 2012; Zhu et al. 2013) | Sourced (audit) |
| Nylon, skin and wool sit toward the positive end of the triboelectric series; polyester toward the negative | AlphaLab table (Bill Lee, 2009: "Nylon, dry skin +30"); University of Iowa demo 5A10.15; classroom lists | Sourced (weak); the series varies with humidity and conditions |
| Insulators hold static; dry, low-regain fibres hold it longest | Morton and Hearle, *Physical Properties of Textile Fibres*, 4th ed. (Woodhead, 2008), ch. "Static electricity" (generation and leakage of charge) with ch. "Equilibrium absorption of water"; Sereda and Feldman (charge leaks along surface-water films at high humidity). The chapter text was not read in full | Sourced (kept, 14 Dec) |
| εᵣ: air 1, polyester ~3, water ~80 | audit | Sourced (audit) |
| Water's εᵣ is high because its molecules turn in a field | Textbook | Unsourced |
| LED wavelength (nm) ≈ 1240 ÷ gap (eV) | Toshiba e-learning "LED" ch. 5; Vishay "Physics of optoelectronic devices"; TU Graz PHT.301 | Sourced |
| Red ~1.9 eV (~650 nm); blue InGaN ~2.7 eV (~460 nm) | Toshiba: InGaAlP 1.9–2.3 eV, 539–653 nm; InGaN 2.1–3.2 eV; a patent: blue needs ≥ ~2.6 eV | Sourced; 2.7 eV is a typical value, not fixed |
| Bi₂Te₃ thermoelectric ~200 µV/K; PEDOT tens | audit A9 | Sourced (audit) |
| A photodiode is a p–n junction where light makes a current | Textbook | Unsourced |

## Material forms on click (F2, added after R4)

| Claim | Source and what it gives | Status |
|---|---|---|
| Copper(I) oxide is a p-type semiconductor, gap about 2 eV | reviews: 1.8–2.2 eV direct; DFT 2.17 eV; "p-type oxide semiconductor" (PMC8153950; arXiv 1407.0101) | Sourced |
| Titanium dioxide gap ~3.0 eV (rutile), ~3.2 eV (anatase) | photocatalysis review (PMC7860103 table) | Sourced |
| TiO₂ (mostly anatase) is the usual delustrant in polyester, up to ~2–3 % for full dull | Wikipedia "Delustrant"; Venator Hombitan datasheets; US4283452 | Sourced (weak) |
| Zinc oxide gap ~3.2–3.4 eV (UV-blocking finishes) | film studies, sample-dependent | Sourced (weak); the page gives "about 3.3 eV" |
| Diamond is an insulator, graphite a conductor, nanotubes metallic or semiconducting | as above (Parts 04, 07) | Sourced |

## R10 — the analogies

Ruled: built as written, with the dance-floor fix; Eva judges them from the contact sheet. The notes below are this
session's reading of each, for that review.

| Analogy | Where | Verdict |
|---|---|---|
| Theatre tiers for shells | §2 | Keep. It counts right and its "breaks" line names the orbit problem. |
| A station concourse for the electron sea | §3 (replaces the first dance floor) | Keep. Fast milling plus slow net drift is exactly the physics in part 06. |
| People holding hands; a queue passing parcels for a conjugated chain | §3 | Keep. The empty hand is the hole; its "breaks" line names chain-to-chain hopping. |
| A packed balcony, stairs and an empty dance floor for bands | §4 | Keep. Now the only dance floor on the page. |
| Slubs in a yarn for disorder | §4 | Keep, with its "breaks" line: an electron is a wave and a regular lattice doesn't snag it. The textile reader's strongest hook. |
| A marching band for a superconductor | §5 | Keep, but the weakest: it explains "nothing to scatter", not why. The "breaks" line says so. |
| Water in a hose for V, I, R | §6 | Keep only beside its "breaks" line; the marbles and field picture carries the speed point. |

## Eva to verify

Ruled on 14 Dec: polyacetylene ("millions of times"); nichrome and the doping arithmetic (kept, correct); the 151 K
preprint (cut); the room-temperature claims line (kept, cited); signal speed ("typically 60–90 %"); graphene (cited);
static (kept, cited); the metalloid list (R6). What remains:

1. **The material forms behind each marked element** (the table above). They are new since #617; the list on the page
   is in `smart-textiles-atoms-data.js` and each entry's claim is in this sheet.
2. **Morton and Hearle's static chapter** was cited from its table of contents; if you have the book, the page number
   for "low regain holds charge" would make it a full citation.
