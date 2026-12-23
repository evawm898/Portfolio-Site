/* draper/sim/card.js — the fabric card: what is measured on a real cloth, and what the solver first makes of it.
   docs/fabric-card.md defines every field and how to measure it. Pure: no DOM. */

export const CARD_FORMAT = 'em-fabric-card', CARD_VERSION = 1;
export const G = 9.81;                         // m/s²

/* Six invented cards: the two the engine was built on, then four of the light, drapey kind. The numbers are ordinary for their
   kind, written before the tuner first saw them and never changed to suit it. The one cross-check is Cusick's 1965
   regression (quoted at the link in SIM-PLAN.md, limits), DC = 35.6 c − 3.61 c² − 2.59 A + 0.0461 A² + 17, with c the bending
   length in cm and A the angle a cloth shears before it buckles. The drape on each card asks for this A:
     stiff woven 6°   silk satin 10°   chiffon 11°   lace 14°   soft knit 15°   viscose jersey 18°
   firm to loose in the order a hand would put them. */
const card = (name, kind, weight_gsm, [warp_pct, weft_pct], recovery_pct, [warp, weft], coefficient_pct, friction) => ({ format: CARD_FORMAT, version: CARD_VERSION, name, kind, source: 'invented', weight_gsm,
  stretch: { load_N_per_m: 98.1, warp_pct, weft_pct }, recovery_pct, bending_length_cm: { warp, weft }, drape: { coefficient_pct, sample_cm: 30, disc_cm: 18 }, friction });
export const CARDS = [
  card('Stiff woven', 'woven', 270, [0.8, 1.5], 95, [3.4, 2.6], 78, 0.35),
  card('Soft knit', 'knit', 170, [25, 45], 88, [1.5, 1.1], 28, 0.4),
  card('Silk satin', 'woven', 90, [1, 2], 90, [2.2, 1.6], 50, 0.25),
  card('Chiffon', 'woven', 50, [1.5, 2.5], 88, [1.7, 1.4], 40, 0.25),
  card('Viscose jersey', 'knit', 190, [30, 60], 85, [1.2, 0.9], 18, 0.35),
  card('Stretch lace', 'knit', 110, [12, 35], 90, [1.6, 1.2], 32, 0.3),
];

/* THE DIAL. A card leaves three things open: how easily the threads slide into diamonds (shear, N/m), how stiffly the cloth
   bends on the bias (twist) and how much of its bending is only threads rubbing (rub). They go together: where threads move
   freely past each other the first two are low and the third is high. So one number sets all three, from −1, looser than
   cloth gets, through 0, middling for clothing, to 1, tighter than it gets, and the drape coefficient finds it.
     shear   0.14, 0.53 and 2.7 gf/cm·degree on the Kawabata tester, where a usual guide for clothing is 0.6 to 0.9
     twist   a cloth that bends alike in every direction has 1
     rub     half of that tester's bending hysteresis over the whole moment. The ranges published for light knits put it at 30
             to 40 %, the middle here; how far it goes to either side is a guess
   A card with a bias strip sets shear by that, and the dial moves the other two. */
export const DIAL = { shear: [8, 30, 150], twist: [0, 0.5, 2], rub: [0.6, 0.3, 0] };
export function dial(t) {
  const at = ([lo, mid, hi]) => (t < 0 ? mid + (mid - lo) * t : mid + (hi - mid) * t);
  return { shear: Math.exp(at(DIAL.shear.map(Math.log))), twist: at(DIAL.twist), rub: at(DIAL.rub) };
}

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
  if (typeof card.name !== 'string' || !card.name.trim()) bad.push('name is missing');
  if (typeof card.version !== 'number') bad.push('version is missing'); else if (card.version > CARD_VERSION) bad.push(`version ${card.version} is newer than this page reads (${CARD_VERSION})`);
  for (const [name, get, lo, hi, unit] of [...RANGES, ...OPTIONAL.filter((o) => o[5](card))]) { const v = get(card); if (typeof v !== 'number' || !Number.isFinite(v)) bad.push(`${name} is missing`); else if (v < lo || v > hi) bad.push(`${name} is ${v}${unit && ` ${unit}`}, outside ${lo}–${hi}`); }
  const drape = { sample_cm: 30, disc_cm: 18, ...card.drape };
  if (!(drape.sample_cm > drape.disc_cm && drape.disc_cm > 0)) bad.push('drape.sample_cm must be larger than drape.disc_cm');
  if (bad.length) throw new Error(bad.join('; '));
  return { ...card, recovery_pct: pair(card.recovery_pct), bending_length_cm: pair(card.bending_length_cm), drape, friction: card.friction ?? 0.35 };
}

/* The card as one line of text: every number the tuner reads and nothing else, so two cards with the same key drape alike. */
export function cardKey(card) {
  const c = readCard(card); return [c.weight_gsm, c.stretch.load_N_per_m, c.stretch.warp_pct, c.stretch.weft_pct, c.recovery_pct.warp, c.recovery_pct.weft, c.bending_length_cm.warp, c.bending_length_cm.weft, c.drape.coefficient_pct, c.drape.sample_cm, c.drape.disc_cm, c.friction, ...(c.bias ? [c.bias.load_N_per_m, c.bias.stretch_pct] : [])].join(' ');
}

/* Cards in a file, one or many: what Export writes and Import reads. Refuses the lot if one is wrong, and says which. */
export const bundle = (cards) => `${JSON.stringify({ format: 'em-fabric-cards', version: CARD_VERSION, cards }, null, 2)}\n`;
export function unbundle(text) {
  let v; try { v = JSON.parse(text); } catch { throw new Error('this is not a fabric card file: it is not JSON'); } const cards = Array.isArray(v) ? v : Array.isArray(v?.cards) ? v.cards : [v]; if (!cards.length) throw new Error('there are no cards in this file');
  cards.forEach((c, i) => { try { readCard(c); } catch (e) { throw new Error(cards.length > 1 ? `card ${i + 1}${c?.name ? `, “${c.name}”` : ''}: ${e.message}` : e.message); } }); return cards;
}

/* What a card means before any tuning, from textbook formulas. The tuner starts here, and the distance it moves is a
   check on the solver: stretch and bending should hardly move at all.
     stiffness  a cloth that keeps (1 − R) of its stretch follows load = k (e − (1 − R) e), so k = load / (R e)
     bending    B = weight × c³ (Peirce 1930): c is half the overhang that droops to 41.5°
     shear      load / (4 × bias stretch), less what the threads themselves give; or the middle of the dial
     the rest   the middle of the dial */
export function firstGuess(card) {
  const c = readCard(card), W = (c.weight_gsm / 1000) * G, R = { warp: c.recovery_pct.warp / 100, weft: c.recovery_pct.weft / 100 };
  const kWarp = c.stretch.load_N_per_m / (R.warp * (c.stretch.warp_pct / 100)), kWeft = c.stretch.load_N_per_m / (R.weft * (c.stretch.weft_pct / 100));
  const open = dial(0); if (c.bias) { const s = 1 / ((4 * (c.bias.stretch_pct / 100)) / c.bias.load_N_per_m - 1 / kWarp - 1 / kWeft); open.shear = s > 0 && s < 1e4 ? s : 1e4; }
  return { kWarp, kWeft, bWarp: W * (c.bending_length_cm.warp / 100) ** 3, bWeft: W * (c.bending_length_cm.weft / 100) ** 3, ...open,
    gsm: c.weight_gsm, mu: c.friction, setWarp: 1 - R.warp, setWeft: 1 - R.weft };
}
