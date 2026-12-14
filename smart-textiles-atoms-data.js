// smart-textiles-atoms-data.js — the content of Smart Textiles part 00, "Why Things Conduct" (/smart-textiles-atoms.html): the 118
// elements, their element class, their shells, and for the elements a textile reader meets, the MATERIALS they make
// and what each one does with electrons. Pure data; no DOM. Claims and sources: docs/atoms-to-electrons-accuracy.md.
//
// ELEMENT CLASS IS A PROPERTY OF THE ELEMENT; CONDUCTOR CLASS IS A PROPERTY OF A MATERIAL (Eva's ruling R4 on #617).
// The table is shaded by `cls` (metal / metalloid / nonmetal) and nothing else. What conducts is a material: each
// marked element's `forms` say which materials it makes and what kind each one is (`kind`), and only a drawing of a
// material shows free electrons (petrol dots).

// Names, in atomic-number order (IUPAC).
const NAMES = 'Hydrogen Helium Lithium Beryllium Boron Carbon Nitrogen Oxygen Fluorine Neon Sodium Magnesium Aluminium Silicon Phosphorus Sulfur Chlorine Argon Potassium Calcium Scandium Titanium Vanadium Chromium Manganese Iron Cobalt Nickel Copper Zinc Gallium Germanium Arsenic Selenium Bromine Krypton Rubidium Strontium Yttrium Zirconium Niobium Molybdenum Technetium Ruthenium Rhodium Palladium Silver Cadmium Indium Tin Antimony Tellurium Iodine Xenon Caesium Barium Lanthanum Cerium Praseodymium Neodymium Promethium Samarium Europium Gadolinium Terbium Dysprosium Holmium Erbium Thulium Ytterbium Lutetium Hafnium Tantalum Tungsten Rhenium Osmium Iridium Platinum Gold Mercury Thallium Lead Bismuth Polonium Astatine Radon Francium Radium Actinium Thorium Protactinium Uranium Neptunium Plutonium Americium Curium Berkelium Californium Einsteinium Fermium Mendelevium Nobelium Lawrencium Rutherfordium Dubnium Seaborgium Bohrium Hassium Meitnerium Darmstadtium Roentgenium Copernicium Nihonium Flerovium Moscovium Livermorium Tennessine Oganesson'.split(' ');
const SYMBOLS = 'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(' ');

// Element class (R6): six metalloids; polonium and astatine are argued over and say so; past 103 nothing has been
// made in enough quantity to measure, so the class is left as predicted.
export const NONMETALS = ['H', 'He', 'C', 'N', 'O', 'F', 'Ne', 'P', 'S', 'Cl', 'Ar', 'Se', 'Br', 'Kr', 'I', 'Xe', 'Rn'];
export const METALLOIDS = ['B', 'Si', 'Ge', 'As', 'Sb', 'Te'];
export const DISPUTED = { Po: 'usually counted a metal; some lists call it a metalloid', At: 'too radioactive to study in bulk; counted a metalloid here, predicted to be a metal' };
export const PREDICTED_FROM = 104;

// Ground-state shells. The Madelung (n + l) filling order, with the known exceptions written out as the
// configurations the reference tables give (NIST). Past 103 the configurations are predictions.
const ORDER = []; // [n, l] in filling order
for (let s = 1; s <= 8; s++) for (let l = Math.floor((s - 1) / 2); l >= 0; l--) { const n = s - l; if (n > l) ORDER.push([n, l]); }
const CAP = l => 2 * (2 * l + 1);
// exceptions: Z -> list of [n, l, change] applied after Madelung filling
const EXCEPT = {
  24: [[3, 2, +1], [4, 0, -1]], 29: [[3, 2, +1], [4, 0, -1]],
  41: [[4, 2, +1], [5, 0, -1]], 42: [[4, 2, +1], [5, 0, -1]], 44: [[4, 2, +1], [5, 0, -1]], 45: [[4, 2, +1], [5, 0, -1]],
  46: [[4, 2, +2], [5, 0, -2]], 47: [[4, 2, +1], [5, 0, -1]],
  57: [[5, 2, +1], [4, 3, -1]], 58: [[5, 2, +1], [4, 3, -1]], 64: [[5, 2, +1], [4, 3, -1]],
  78: [[5, 2, +1], [6, 0, -1]], 79: [[5, 2, +1], [6, 0, -1]],
  89: [[6, 2, +1], [5, 3, -1]], 90: [[6, 2, +2], [5, 3, -2]], 91: [[6, 2, +1], [5, 3, -1]], 92: [[6, 2, +1], [5, 3, -1]],
  93: [[6, 2, +1], [5, 3, -1]], 96: [[6, 2, +1], [5, 3, -1]], 103: [[7, 1, +1], [6, 2, -1]],
};
export function shellsOf(Z) {
  const occ = new Map(); let left = Z;
  for (const [n, l] of ORDER) { if (!left) break; const k = Math.min(CAP(l), left); occ.set(`${n},${l}`, k); left -= k; }
  for (const [n, l, d] of EXCEPT[Z] || []) occ.set(`${n},${l}`, (occ.get(`${n},${l}`) || 0) + d);
  const shells = [];
  for (const [key, k] of occ) { const n = +key.split(',')[0]; while (shells.length < n) shells.push(0); shells[n - 1] += k; }
  while (shells.length && !shells[shells.length - 1]) shells.pop();
  return shells;
}

// Table position: period and group (1-18), or the f-block row for the lanthanides and actinides.
function placeOf(Z) {
  const starts = [1, 3, 11, 19, 37, 55, 87, 119];
  let period = 1; while (Z >= starts[period]) period++;
  const i = Z - starts[period - 1];                     // index within the period
  if (period === 1) return { period, group: Z === 1 ? 1 : 18 };
  if (period <= 3) return { period, group: i < 2 ? i + 1 : i + 11 };
  if (period <= 5) return { period, group: i + 1 };
  // periods 6 and 7: 2 s-block, 15 f-block (La..Lu, Ac..Lr), then groups 4-18
  if (i < 2) return { period, group: i + 1 };
  if (i < 17) return { period, group: null, fRow: period === 6 ? 'lanthanide' : 'actinide', fCol: i - 2 };
  return { period, group: i - 13 };
}

// Outer (valence) electrons for the read-out: the main-group rule where it holds, else the outermost shell's count.
export function valenceOf(e) {
  if (e.group === 1 || e.group === 2) return e.group;
  if (e.group >= 13 && e.group <= 18) return e.Z === 2 ? 2 : e.group - 10;
  return e.shells[e.period - 1] || 0;           // transition metals: the outermost shell (palladium's is empty)
}

// ---------------------------------------------------------------------------------------------
// MATERIALS. kind decides the drawing (petrol dots only where electrons are free):
//   metal         a grid of ions in a sea of free electrons
//   alloy         the same, with off-size atoms in the grid (more scattering)
//   liquid        ions with no grid, free electrons between them
//   semimetal     sheets with a few free electrons moving along them (graphite)
//   semiconductor a bonded lattice with a very few free electrons at room temperature
//   polymer       a conjugated chain, doped: holes passed along it
//   insulator     a bonded network with every electron held in a pair
//   ionic         a lattice of + and - ions, every electron held
// ---------------------------------------------------------------------------------------------
const F = (name, kind, does, meet) => ({ name, kind, does, meet });
export const TEXTILE = {
  Ag: { tie: 'Plated nylon yarn, skin electrodes, conductive inks', forms: [
    F('Silver metal', 'metal', 'The lowest resistivity of any element at room temperature: 1.59 × 10⁻⁸ Ω·m. Group 11: one outer electron per atom, set free.', 'Plated yarns and printed traces'),
    F('Silver sulfide (tarnish)', 'semiconductor', 'The black film sulfur in the air grows on silver. It conducts far worse than the metal, so it raises the resistance where two surfaces touch.', 'Why tarnished contacts read high') ] },
  Cu: { tie: 'Enamelled wire, silver–copper alloy filaments, flex circuits', forms: [
    F('Copper metal', 'metal', '1.68 × 10⁻⁸ Ω·m, 6% behind silver. Group 11, one free electron per atom.', 'Wire inside yarns and flex circuits'),
    F('Copper(I) oxide', 'semiconductor', 'The film copper grows in air and sweat: a p-type semiconductor with a gap of about 2 eV.', 'Why bare copper contacts degrade') ] },
  Au: { tie: 'Plating on connector faces and pogo pins', forms: [
    F('Gold metal', 'metal', '2.44 × 10⁻⁸ Ω·m. It doesn’t tarnish, so a gold contact stays clean and its resistance stays low.', 'Contact faces') ] },
  Al: { tie: 'Fourth on the conductivity ladder', forms: [
    F('Aluminium metal', 'metal', '2.65 × 10⁻⁸ Ω·m, the fourth-best metal conductor.', 'Foil and wire'),
    F('Aluminium oxide skin', 'insulator', 'The thin film that forms on aluminium in air: an insulator, which is why aluminium is hard to join.', 'Why aluminium needs special joints') ] },
  Fe: { tie: 'Stainless-steel fibre and thread', forms: [
    F('Stainless steel', 'alloy', 'Iron with chromium and nickel. Still a metal, but the mixed atoms scatter electrons: about 7 × 10⁻⁷ Ω·m, roughly 43 times copper.', 'Durable traces, heaters, electrodes'),
    F('Rust (iron oxide)', 'insulator', 'Iron that has reacted with oxygen and water: it conducts very poorly.', 'What stainless steel’s chromium prevents') ] },
  Cr: { tie: 'In stainless steel and nichrome', forms: [
    F('Nichrome', 'alloy', 'Nickel with chromium: 1.1 × 10⁻⁶ Ω·m, and its resistance barely changes as it heats, because its built-in disorder already dominates.', 'Heater wire'),
    F('Chromium oxide skin', 'insulator', 'The self-healing film that lets stainless steel survive sweat and washing.', 'Stainless steel’s surface') ] },
  Ni: { tie: 'Snap plating, barrier under gold, nichrome, NiTi', forms: [
    F('Nickel metal', 'metal', '6.99 × 10⁻⁸ Ω·m. The most common contact allergen, so it is kept off skin.', 'Plating on snaps and magnets'),
    F('Nickel–titanium (NiTi)', 'alloy', 'A shape-memory alloy: heated past its transition it changes crystal structure and shortens by a few percent.', 'Shape-memory wire') ] },
  Ti: { tie: 'NiTi wire; the delustrant in polyester', forms: [
    F('Nickel–titanium (NiTi)', 'alloy', 'Shape-memory wire, heated by its own current.', 'Actuators'),
    F('Titanium dioxide', 'semiconductor', 'A white pigment with a wide gap (about 3.0–3.2 eV). Milled into polyester at up to a few percent as the delustrant that makes it semi-dull or dull.', 'Semi-dull and full-dull polyester') ] },
  C: { tie: 'Carbon fibre, carbon black, every polymer backbone, PEDOT', forms: [
    F('Graphite, carbon fibre', 'semimetal', 'Flat sheets of carbon with electrons free to move along each sheet, but few of them: about 1.5 × 10⁻⁵ Ω·m in fibre, and its resistance falls slightly as it warms.', 'Heaters, sensors'),
    F('Diamond', 'insulator', 'The same atoms, each bonded to four neighbours: every electron held, a gap of about 5.5 eV.', 'Not in textiles; the contrast'),
    F('Carbon nanotubes', 'semimetal', 'A graphite sheet rolled into a tube. Depending on how it is rolled, about a third are metallic and the rest semiconducting.', 'Conductive yarns and coatings'),
    F('Carbon black in a polymer', 'semiconductor', 'Islands of conducting carbon in an insulator: it conducts only where particles touch, so pressure and stretch move it.', 'Strain and pressure sensors'),
    F('A polymer backbone', 'insulator', 'Carbon chains in polyester, nylon, cotton and wool: every electron held in a shared pair.', 'Every carrier yarn'),
    F('PEDOT:PSS', 'polymer', 'A conjugated chain, doped by taking electrons away: the gaps (holes) are passed along the chain.', 'Soft electrodes and coatings') ] },
  H: { tie: 'In every polymer, and in water', forms: [
    F('In a polymer', 'insulator', 'Bonded in pairs along the chain.', 'Every textile polymer'),
    F('In water', 'insulator', 'Pure water barely conducts, but its molecules turn in a field (εᵣ about 80), and salt in it conducts by ions.', 'Sweat, humidity, capacitive sensors') ] },
  O: { tie: 'In polyester and nylon, and in every oxide skin', forms: [
    F('In polyester (PET)', 'insulator', 'Covalent, a wide gap: PET film reaches about 10¹⁶ Ω·m, more than 20 orders of magnitude above copper.', 'Carrier yarns, insulation'),
    F('In metal oxides', 'semiconductor', 'Oxygen takes electrons from metals: copper oxide, titanium dioxide, aluminium oxide.', 'Tarnish, delustrant, oxide skins') ] },
  N: { tie: 'In nylon; in blue LEDs', forms: [
    F('In nylon', 'insulator', 'The amide link in nylon: an insulator, whose resistance falls as the fibre takes up water.', 'Carrier yarns'),
    F('Indium gallium nitride', 'semiconductor', 'A semiconductor whose gap (about 2.1–3.2 eV, set by the indium) makes blue and green LEDs.', 'E-textile lighting') ] },
  S: { tie: 'The PSS in PEDOT:PSS; silver tarnish', forms: [
    F('In PEDOT:PSS', 'polymer', 'PSS is the negatively charged partner that holds PEDOT’s doping in place and lets it disperse in water.', 'Conductive coatings'),
    F('Silver sulfide', 'semiconductor', 'Sulfur in the air reacting with silver: the tarnish.', 'Silver contacts') ] },
  Si: { tie: 'Chips, sensors, photodiodes; glass fibre', forms: [
    F('Crystalline silicon', 'semiconductor', 'Four outer electrons, each shared with a neighbour; a gap of 1.12 eV. About 10¹⁰ free carriers per cm³ when pure, and a part per million of dopant multiplies that about a millionfold.', 'Every chip and sensor'),
    F('Silica (glass)', 'insulator', 'Silicon bonded to oxygen: a wide-gap insulator.', 'Glass fibre') ] },
  B: { tie: 'The p-type dopant in silicon', forms: [
    F('Boron in silicon', 'semiconductor', 'One outer electron fewer than silicon: each boron atom leaves a bond short, a hole. p-type.', 'Every p–n junction') ] },
  P: { tie: 'The n-type dopant in silicon', forms: [
    F('Phosphorus in silicon', 'semiconductor', 'One outer electron more than silicon: the extra one is free. n-type.', 'Every p–n junction') ] },
  As: { tie: 'Gallium arsenide LEDs and sensors', forms: [
    F('Gallium arsenide', 'semiconductor', 'A semiconductor with a gap of 1.42 eV, used for infrared LEDs and sensors.', 'Infrared LEDs') ] },
  Ga: { tie: 'Liquid-metal wiring; LEDs', forms: [
    F('EGaIn (with indium)', 'liquid', 'Gallium with indium: a metal that is liquid above 15.5 °C. 29.4 × 10⁻⁸ Ω·m, about 17 times copper, but it stretches without breaking.', 'Stretchable wiring'),
    F('Gallium arsenide', 'semiconductor', 'A 1.42 eV semiconductor.', 'Infrared LEDs'),
    F('Indium gallium nitride', 'semiconductor', 'The blue and green LED semiconductor.', 'E-textile lighting') ] },
  In: { tie: 'Liquid-metal wiring; LEDs', forms: [
    F('EGaIn (with gallium)', 'liquid', 'Liquid at room temperature; stretches in silicone channels.', 'Stretchable wiring'),
    F('Indium gallium nitride', 'semiconductor', 'More indium narrows the gap, moving the light from blue toward green.', 'LEDs') ] },
  Sn: { tie: 'Galinstan liquid metal', forms: [
    F('Galinstan (with gallium and indium)', 'liquid', 'A liquid metal down to about −19 °C.', 'Stretchable wiring') ] },
  Bi: { tie: 'Thermoelectric legs', forms: [
    F('Bismuth telluride', 'semiconductor', 'Made p-type or n-type; about 200 µV per degree. Legs of each, in series, turn body heat into a voltage.', 'Body-heat harvesting') ] },
  Te: { tie: 'Thermoelectric legs', forms: [
    F('Bismuth telluride', 'semiconductor', 'The thermoelectric semiconductor; a narrow gap.', 'Body-heat harvesting') ] },
  F: { tie: 'PVDF, the piezoelectric polymer', forms: [
    F('In PVDF', 'insulator', 'An insulating polymer whose molecules carry built-in dipoles; poled, bending it pushes charge to its surfaces.', 'Piezoelectric sensors') ] },
  Cl: { tie: 'Salt in sweat', forms: [
    F('Salt crystal (NaCl)', 'ionic', 'Sodium hands an electron to chlorine; the ions lock in a crystal. Solid salt is an insulator.', 'Dried sweat'),
    F('Salt in water (sweat)', 'ionic', 'Dissolved, the ions are free to move: sweat conducts with ions, not electrons.', 'Shorts, corrosion, silver migration') ] },
  Na: { tie: 'Salt in sweat', forms: [
    F('Salt in water (sweat)', 'ionic', 'Na⁺ and Cl⁻ moving in water carry the current.', 'Sweat between traces') ] },
  K: { tie: 'Salts in sweat', forms: [
    F('Potassium salts in sweat', 'ionic', 'More ions for sweat to carry charge with.', 'Sweat between traces') ] },
};

export const KIND_LABEL = {
  metal: 'conducts: a metal', alloy: 'conducts: an alloy (more scattering)', liquid: 'conducts: a liquid metal',
  semimetal: 'conducts: a semimetal (few carriers)', semiconductor: 'a semiconductor', polymer: 'conducts: a doped polymer',
  insulator: 'an insulator', ionic: 'ions; conducts only when dissolved',
};

export const ELEMENTS = SYMBOLS.map((sym, i) => {
  const Z = i + 1, place = placeOf(Z), shells = shellsOf(Z);
  const cls = Z >= PREDICTED_FROM ? 'predicted' : NONMETALS.includes(sym) ? 'nonmetal' : METALLOIDS.includes(sym) || sym === 'At' ? 'metalloid' : 'metal';
  const e = { Z, sym, name: NAMES[i], ...place, shells, cls, disputed: DISPUTED[sym] || null, textile: TEXTILE[sym] || null };
  e.valence = valenceOf(e);
  return e;
});
export const bySym = Object.fromEntries(ELEMENTS.map(e => [e.sym, e]));

// The group lines read on a header tap.
export const GROUP_NOTES = {
  1: 'One outer electron, given up easily: soft, reactive metals (hydrogen aside).',
  2: 'Two outer electrons, given up: metals.',
  11: 'One outer electron over a full shell: copper, silver and gold, the best conductors of all.',
  14: 'Four outer electrons, shared with four neighbours: carbon, silicon, germanium — the semiconductor column.',
  15: 'Five outer electrons: one more than silicon, so phosphorus and arsenic make silicon n-type.',
  16: 'Six outer electrons: they take electrons from metals (oxides, sulfides).',
  17: 'Seven outer electrons: one short of full, so they take one (chloride in salt).',
  18: 'A full outer shell: they do almost nothing.',
};
