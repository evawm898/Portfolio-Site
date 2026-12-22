/* draper/sim/card.js — the fabric card: what is measured on a real cloth, and what the solver first makes of it.
   docs/fabric-card.md defines every field and how to measure it. Pure: no DOM. */

export const CARD_FORMAT = 'em-fabric-card', CARD_VERSION = 1;
export const G = 9.81;                         // m/s²

/* The two invented cards. Written before the calibration was ever run and never changed to suit it. The numbers are
   ordinary for their kind; the one cross-check is Cusick's 1965 regression (quoted at the link in SIM-PLAN.md, limits),
   DC = 35.6 c − 3.61 c² − 2.59 A + 0.0461 A² + 17 (c: bending length, cm; A: the angle a cloth shears before it buckles):
   78 % at c = 3.0 needs A ≈ 6°, a firm woven, and 28 % at c = 1.3 needs A ≈ 15°, a loose one. */
export const CARDS = [
  { format: CARD_FORMAT, version: CARD_VERSION, name: 'Stiff woven', kind: 'woven', source: 'invented',
    weight_gsm: 270,
    stretch: { load_N_per_m: 98.1, warp_pct: 0.8, weft_pct: 1.5 },
    recovery_pct: 95,
    bending_length_cm: { warp: 3.4, weft: 2.6 },
    drape: { coefficient_pct: 78, sample_cm: 30, disc_cm: 18 },
    friction: 0.35 },
  { format: CARD_FORMAT, version: CARD_VERSION, name: 'Soft knit', kind: 'knit', source: 'invented',
    weight_gsm: 170,
    stretch: { load_N_per_m: 98.1, warp_pct: 25, weft_pct: 45 },
    recovery_pct: 88,
    bending_length_cm: { warp: 1.5, weft: 1.1 },
    drape: { coefficient_pct: 28, sample_cm: 30, disc_cm: 18 },
    friction: 0.4 },
];

/* Shear stiffness, N/m, when the card does not say. Not guessable from a drape coefficient: moving it from 10 to 200 moves
   the coefficient by three or four points. 42 is 0.75 gf/cm·degree on the Kawabata tester, mid-range for clothing. */
export const SHEAR = 42;

const pair = (v) => (typeof v === 'number' ? { warp: v, weft: v } : v);
const RANGES = [
  ['weight_gsm', (c) => c.weight_gsm, 10, 2000, 'g/m²'],
  ['stretch.load_N_per_m', (c) => c.stretch?.load_N_per_m, 1, 2000, 'N/m'],
  ['stretch.warp_pct', (c) => c.stretch?.warp_pct, 0.05, 300, '%'],
  ['stretch.weft_pct', (c) => c.stretch?.weft_pct, 0.05, 300, '%'],
  ['recovery_pct (warp)', (c) => pair(c.recovery_pct)?.warp, 1, 100, '%'],
  ['recovery_pct (weft)', (c) => pair(c.recovery_pct)?.weft, 1, 100, '%'],
  ['bending_length_cm (warp)', (c) => pair(c.bending_length_cm)?.warp, 0.3, 15, 'cm'],
  ['bending_length_cm (weft)', (c) => pair(c.bending_length_cm)?.weft, 0.3, 15, 'cm'],
  ['drape.coefficient_pct', (c) => c.drape?.coefficient_pct, 5, 100, '%'],
];
const OPTIONAL = [
  ['bias.load_N_per_m', (c) => c.bias?.load_N_per_m, 0.5, 200, 'N/m', (c) => c.bias],
  ['bias.stretch_pct', (c) => c.bias?.stretch_pct, 0.1, 40, '%', (c) => c.bias],
  ['friction', (c) => c.friction, 0, 2, '', (c) => c.friction !== undefined],
];

/* A card in one shape: both directions always present, defaults filled in. Throws, naming every field that is wrong. */
export function readCard(card) {
  const bad = [];
  if (!card || typeof card !== 'object') throw new Error('not a fabric card');
  if (card.format !== CARD_FORMAT) bad.push(`format is "${card.format}", expected "${CARD_FORMAT}"`);
  if (typeof card.version !== 'number') bad.push('version is missing'); else if (card.version > CARD_VERSION) bad.push(`version ${card.version} is newer than this page reads (${CARD_VERSION})`);
  for (const [name, get, lo, hi, unit] of [...RANGES, ...OPTIONAL.filter((o) => o[5](card))]) { const v = get(card); if (typeof v !== 'number' || !Number.isFinite(v)) bad.push(`${name} is missing`); else if (v < lo || v > hi) bad.push(`${name} is ${v} ${unit}, outside ${lo}–${hi}`); }
  const drape = { sample_cm: 30, disc_cm: 18, ...card.drape };
  if (!(drape.sample_cm > drape.disc_cm && drape.disc_cm > 0)) bad.push('drape.sample_cm must be larger than drape.disc_cm');
  if (bad.length) throw new Error(bad.join('; '));
  return { ...card, recovery_pct: pair(card.recovery_pct), bending_length_cm: pair(card.bending_length_cm), drape, friction: card.friction ?? 0.35 };
}

/* What a card means before any tuning, from textbook formulas. The tuner starts here, and the distance it moves is a
   check on the solver: stretch and bending should hardly move at all.
     stiffness  a cloth that keeps (1 − R) of its stretch follows load = k (e − (1 − R) e), so k = load / (R e)
     bending    B = weight × c³ (Peirce 1930): c is half the overhang that droops to 41.5°
     shear      load / (4 × bias stretch), less what the threads themselves give; or the middling value above
     twist      nothing on the card gives it directly; the tuner finds it from the drape coefficient */
export function firstGuess(card) {
  const c = readCard(card), W = (c.weight_gsm / 1000) * G, R = { warp: c.recovery_pct.warp / 100, weft: c.recovery_pct.weft / 100 };
  const kWarp = c.stretch.load_N_per_m / (R.warp * (c.stretch.warp_pct / 100)), kWeft = c.stretch.load_N_per_m / (R.weft * (c.stretch.weft_pct / 100));
  let shear = SHEAR; if (c.bias) { const s = 1 / ((4 * (c.bias.stretch_pct / 100)) / c.bias.load_N_per_m - 1 / kWarp - 1 / kWeft); shear = s > 0 && s < 1e4 ? s : 1e4; }
  return { kWarp, kWeft, shear, bWarp: W * (c.bending_length_cm.warp / 100) ** 3, bWeft: W * (c.bending_length_cm.weft / 100) ** 3, twist: 0.25,
    gsm: c.weight_gsm, mu: c.friction, setWarp: 1 - R.warp, setWeft: 1 - R.weft };
}
