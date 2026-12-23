/* draper/sim/calibrate.js — finds the material numbers that make the simulated lab tests read what the fabric card says.

   Pure and synchronous: runs in Node and in the page's worker. One number is tuned against one card number, in the order in
   which they stop affecting each other:
     stretch %, recovery %  strip        → kWarp, kWeft, setWarp, setWeft     (bias stretch → shear, if the card has it)
     bending length         cantilever   → bWarp, bWeft
     drape coefficient      drape circle → the dial: shear, twist and rub, the three things a card leaves open (card.js)
   Then everything is measured again from scratch with the finished material, the drape on placements the tuner never saw,
   and that second reading is what is reported.

   All of it is done at mesh edge h, the one the cloth will be simulated at. The material hardly depends on it (model.js,
   COARSE), so a result from another mesh is a good place to start from: `start` and `from`. */
import { readCard, firstGuess, dial, cardKey } from './card.js';
import { stripTest, cantileverTest, drapeTest, drapeSpecimen, placements } from './tests.js';
import { applyMaterials } from './model.js';

/* How close is close enough: the bars in tools/draper/SIM-PLAN.md. The tuner aims five to ten times closer. */
export const BARS = { stretch: { within: 2, of: 'card' }, recovery: { within: 1, of: 'points' }, bending: { within: 2, of: 'card' }, drape: { within: 2, of: 'points' } };

/* onStep({ test, number, trial, value, reads, wants })  after every trial;  watch(sim, info)  while one runs.
   start, from: material numbers and a place on the dial to begin from instead of the textbook ones. */
export function calibrate(card, { h = 0.0075, tuneOn = 5, checkOn = 8, start = {}, from = 0, onStep = () => {}, watch = null } = {}) {
  const c = readCard(card), m = { ...firstGuess(c), ...start }, load = c.stretch.load_N_per_m, steps = [];
  const step = (s) => { steps.push(s); onStep(s); };

  for (const along of ['warp', 'weft']) {
    const D = along === 'warp' ? 'Warp' : 'Weft', want = c.stretch[`${along}_pct`], back = c.recovery_pct[along];
    for (let trial = 1; trial <= 8; trial++) {
      const r = stripTest(m, { load, along, h, watch });
      step({ test: 'strip', number: `k${D}`, trial, value: m[`k${D}`], reads: r.stretch_pct, wants: want, recovery: r.recovery_pct, wantsRecovery: back });
      if (Math.abs(r.stretch_pct / want - 1) < 2e-3 && Math.abs(r.recovery_pct - back) < 0.1) break;
      m[`set${D}`] = Math.min(0.99, Math.max(0, m[`set${D}`] + (r.recovery_pct - back) / 100)); m[`k${D}`] *= r.stretch_pct / want;
    }
  }
  if (c.bias) for (let trial = 1; trial <= 8; trial++) {
    const r = stripTest(m, { load: c.bias.load_N_per_m, along: 'bias', h, watch });
    step({ test: 'strip', number: 'shear', trial, value: m.shear, reads: r.stretch_pct, wants: c.bias.stretch_pct });
    if (Math.abs(r.stretch_pct / c.bias.stretch_pct - 1) < 2e-3) break;
    m.shear *= r.stretch_pct / c.bias.stretch_pct;
  }
  for (const along of ['warp', 'weft']) {
    const D = along === 'warp' ? 'Warp' : 'Weft', want = c.bending_length_cm[along];
    for (let trial = 1; trial <= 8; trial++) {
      const r = cantileverTest(m, { expect: bendingLength(m, D), along, h, watch });
      step({ test: 'cantilever', number: `b${D}`, trial, value: m[`b${D}`], reads: r.bending_length_cm, wants: want });
      if (Math.abs(r.bending_length_cm / want - 1) < 2e-3) break;
      m[`b${D}`] *= (want / r.bending_length_cm) ** 3;             // bending length goes with the cube root of stiffness
    }
  }

  const sizes = { sample: c.drape.sample_cm / 100, disc: c.drape.disc_cm / 100 }, want = c.drape.coefficient_pct, sheared = m.shear; let trial = 0;
  const lay = (list) => list.map((place) => ({ place, specimen: drapeSpecimen(m, { ...sizes, h, shift: place.shift }) }));
  const drape = (laid) => { const runs = laid.map(({ place, specimen }) => { applyMaterials(specimen.cloth, [m]); const { sim, ...r } = drapeTest(m, { ...sizes, specimen, place, watch }); return { seed: place.seed, ...r }; }); return { runs, mean: mean(runs.map((r) => r.drape_coefficient_pct)) }; };
  const set = (t) => { Object.assign(m, dial(t)); if (c.bias) m.shear = sheared; }, laid = lay(placements(tuneOn));
  const reach = turn((t) => { set(t); const r = drape(laid); step({ test: 'drape', number: 'dial', trial: ++trial, value: t, reads: r.mean, wants: want, nodes: r.runs.map((q) => q.nodes) }); return r.mean - want; }, from, want); set(reach.dial);

  // the second reading
  const residuals = [], check = (name, reads, wants, unit, bar) => { const off = bar.of === 'card' ? (reads / wants - 1) * 100 : reads - wants; residuals.push({ name, wants, reads, unit, off, offUnit: bar.of === 'card' ? '%' : 'points', within: bar.within, ok: Math.abs(off) <= bar.within }); };
  for (const along of ['warp', 'weft']) { const r = stripTest(m, { load, along, h, watch }); check(`Stretch, ${along}`, r.stretch_pct, c.stretch[`${along}_pct`], '%', BARS.stretch); check(`Recovery, ${along}`, r.recovery_pct, c.recovery_pct[along], '%', BARS.recovery); }
  if (c.bias) check('Stretch, bias', stripTest(m, { load: c.bias.load_N_per_m, along: 'bias', h, watch }).stretch_pct, c.bias.stretch_pct, '%', BARS.stretch);
  for (const along of ['warp', 'weft']) check(`Bending length, ${along}`, cantileverTest(m, { expect: bendingLength(m, along === 'warp' ? 'Warp' : 'Weft'), along, h, watch }).bending_length_cm, c.bending_length_cm[along], 'cm', BARS.bending);
  const last = drape(lay(placements(checkOn, 10))), off = last.mean - want; check('Drape coefficient', last.mean, want, '%', BARS.drape);
  const outOfReach = reach.edge * off > 0 ? off : null;             // at the end of the range and still off that way: as near as this model gets
  return { card: c, material: m, dial: reach.dial, h, steps, residuals, converged: residuals.every((r) => r.ok), outOfReach, drape: { runs: last.runs, mean: last.mean, spread: spread(last.runs.map((r) => r.drape_coefficient_pct)), nodes: mean(last.runs.map((r) => r.nodes)) } };
}

/* Drape coefficient rises along the dial. Close in on the card's value from both sides; stop at the end of the dial if it is
   never met. edge: 1 where the cloth cannot be made to hang any lower, −1 where it cannot hang any higher, else 0. */
function turn(f, start, want) {
  let lo = -1, hi = 1, flo = null, fhi = null, t = Math.min(hi, Math.max(lo, start)), best = { dial: t, off: Infinity };
  for (let n = 0; n < 8; n++) {
    const e = f(t); if (Math.abs(e) < Math.abs(best.off)) best = { dial: t, off: e };
    if (Math.abs(e) < 0.3) break;
    if (e < 0) { lo = t; flo = e; } else { hi = t; fhi = e; }
    if ((e < 0 && t >= 1) || (e > 0 && t <= -1) || hi - lo < 0.01) break;
    if (flo !== null && fhi !== null) { const s = lo + ((hi - lo) * -flo) / (fhi - flo), pad = 0.1 * (hi - lo); t = Math.min(hi - pad, Math.max(lo + pad, s)); }
    else t = Math.min(1, Math.max(-1, t - 1.2 * (e / (0.33 * want)) - 0.03 * Math.sign(e)));        // the whole dial is worth about two thirds of the coefficient; a little over, to have it between two readings
  }
  return { ...best, edge: best.off > 0.3 && best.dial <= -1 ? 1 : best.off < -0.3 && best.dial >= 1 ? -1 : 0 };
}

/* A result small enough to store or send: what was found, and how far each simulated test is from the card. */
export const summary = ({ card, material, dial: at, h, steps, residuals, converged, outOfReach, drape }) => ({ name: card.name, key: cardKey(card), h, material: Object.fromEntries(Object.entries(material).map(([k, v]) => [k, +v.toPrecision(7)])), dial: +at.toFixed(5), converged, outOfReach, trials: steps.length,
  residuals: residuals.map((r) => ({ ...r, reads: +r.reads.toFixed(4), off: +r.off.toFixed(3) })), drape: { placements: drape.runs.map((r) => +r.drape_coefficient_pct.toFixed(2)), spread: +drape.spread.toFixed(2), nodes: +drape.nodes.toFixed(1) } });

/* The lowest and highest drape coefficient a cloth of this weight, stretch and bending can be given: the dial's two ends. */
export function reachOf(card, material, { h = 0.0075, count = 5 } = {}) {
  const c = readCard(card), sizes = { sample: c.drape.sample_cm / 100, disc: c.drape.disc_cm / 100 };
  return [-1, 1].map((t) => { const m = { ...material, ...dial(t) }; if (c.bias) m.shear = material.shear; return mean(placements(count).map((place) => drapeTest(m, { ...sizes, h, place }).drape_coefficient_pct)); });
}

/* What the finished numbers mean in the terms textiles are usually described in. */
export const bendingLength = (m, D) => Math.cbrt(m[`b${D}`] / ((m.gsm / 1000) * 9.81));      // metres
const mean = (v) => v.reduce((s, x) => s + x, 0) / v.length;
const spread = (v) => { const a = mean(v); return Math.sqrt(v.reduce((s, x) => s + (x - a) ** 2, 0) / Math.max(1, v.length - 1)); };
