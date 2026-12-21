// smart-textiles-bench-missions.js — the models behind missions 02–06 of The Bench (/smart-textiles-bench.html),
// and the "Ohms to megohms" rounds. PURE: no DOM. tools/smart-textiles/verify-bench.mjs imports it in Node and
// checks every formula against its own restatement (design doc §3.5–§3.10).
//
// Every number lives in a table below and is listed with its source and status in
// docs/smart-textiles-bench-design.md §4. MODEL numbers are the bench's own choices inside a sourced range where one
// exists; they are not measurements.
//
//   02 FIND THE BREAK   a sleeve sensor with two traces and six snaps, one hidden fault (cut, crack, loose snap)
//   03 STRETCH SENSOR   a knitted strip in a divider: R(ε) = R0 (1 + aε + bε²), the divider's swing, hysteresis
//   04 ELECTRODES       skin–electrode impedance, mains hum = Vcm × ΔZ / Zcm, motion artefact, sweat, SNR
//   05 THIRTY WASHES    R(n) = R0 × 10^(rate × n), opens, connectors
//   06 LED IN THREAD    I = (V − Vf) / (R_cell + R_thread + R + R_led), runtime from a derated capacity
//   ·· MAGNITUDE        estimation questions, a ladder to order, unit conversions

import * as P from './smart-textiles-bench-physics.js';

const sig = (v, d = 2) => { if (!Number.isFinite(v)) return '∞'; const a = Math.abs(v); return a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : v.toFixed(d); };
export const fmtOhm = r => !Number.isFinite(r) ? 'open' : r >= 1e6 ? `${sig(r / 1e6)} MΩ` : r >= 1e3 ? `${sig(r / 1e3)} kΩ` : `${sig(r)} Ω`;
const fmtV = v => Math.abs(v) < 1e-3 ? `${sig(v * 1e6)} µV` : Math.abs(v) < 1 ? `${sig(v * 1e3)} mV` : `${sig(v)} V`;
const fmtI = i => Math.abs(i) < 1e-3 ? `${sig(i * 1e6)} µA` : Math.abs(i) < 1 ? `${sig(i * 1e3)} mA` : `${sig(i)} A`;
export { fmtV, fmtI };

// a small seeded random generator (mulberry32), so a fault and a round are reproducible from one number
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------------------------------------
// 02 FIND THE BREAK
// ---------------------------------------------------------------------------------------------
// A sensor sleeve. A controller clips onto two cuff snaps (CA, CB). Trace A (stainless thread) and trace B
// (printed silver ink) run up the sleeve through two panel snaps each (A1, A2; B1, B2) to a resistive sensor
// between pads SA and SB. Each trace is three segments of 15 cm. One fault is hidden somewhere:
//   cut    a thread segment is severed at s (A only): open
//   crack  a printed segment has cracked at s (B only): a few flakes still bridge it, MΩ
//   loose  a snap's spring has given up: open, unless a probe presses on that snap (then it closes)
export const BREAK = {
  segM: 0.15,                 // each trace segment, metres
  threadOhmPerM: 30,          // stainless thread (the garment swatch's own figure)
  printOhmPerM: 25,           // MODEL: printed silver ink, 2 mm wide (≈ 0.05 Ω/sq)
  snapOhm: 0.02,              // a healthy snap
  looseOhm: 0.3,              // a loose snap pressed shut
  looseCloseAt: 0.7,          // the press that closes a loose snap (0.25 resting … 1 firm)
  crackOhm: 2e6,              // MODEL: a cracked printed trace, a few flakes still bridging it
  sensorOhm: 100e3,           // MODEL: the sleeve's resistive sensor, SA to SB
  ctrlV: 3.0, ctrlOhm: 10e3,  // the controller's sense supply (the powered-sensor twist)
  par: 6,                     // measurements for the efficiency star (log₂ 12 sites ≈ 3.6, plus slack)
};
export const BREAK_SNAPS = ['CA', 'A1', 'A2', 'CB', 'B1', 'B2'];
export const BREAK_SEGS = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3'];
export const BREAK_SITES = [...BREAK_SNAPS, ...BREAK_SEGS];
export const BREAK_KINDS = { cut: 'A clean break', crack: 'A crack: high resistance, not open', loose: 'A loose contact' };
// segment ends: upstream node, downstream node (the snap's socket half faces the cuff, its cap faces the sensor)
export const SEG_ENDS = { a1: ['CAc', 'A1s'], a2: ['A1c', 'A2s'], a3: ['A2c', 'SA'], b1: ['CBc', 'B1s'], b2: ['B1c', 'B2s'], b3: ['B2c', 'SB'] };
// each snap's two halves: socket (toward the controller) and cap (toward the sensor). A probe on a snap touches the cap.
export const SNAP_HALVES = { CA: ['KA', 'CAc'], A1: ['A1s', 'A1c'], A2: ['A2s', 'A2c'], CB: ['KB', 'CBc'], B1: ['B1s', 'B1c'], B2: ['B2s', 'B2c'] };
export function newFault(seed) {
  const r = rng(seed), k = r();
  if (k < 1 / 3) return { site: BREAK_SEGS.slice(0, 3)[Math.floor(r() * 3)], kind: 'cut', s: 0.25 + 0.5 * r() };
  if (k < 2 / 3) return { site: BREAK_SEGS.slice(3)[Math.floor(r() * 3)], kind: 'crack', s: 0.25 + 0.5 * r() };
  return { site: BREAK_SNAPS[Math.floor(r() * 6)], kind: 'loose' };
}
// the sleeve's circuit for the meter. probes: { red, black } hits = { pad: snap id or 'SA'/'SB'/'KA'/'KB' } or
// { seg, u (0..1 along it), press }. ctrl: { plugged, on }. Returns { circ, map } (map: probe -> node).
export function breakCircuit(fault, probes, ctrl = {}) {
  const parts = [], nodes = new Set(['KA', 'KB', 'SA', 'SB']), map = {};
  const R = (a, b, ohm) => { nodes.add(a); nodes.add(b); parts.push({ kind: 'R', a, b, ohm }); };
  const pressOn = id => ['red', 'black'].some(k => probes[k]?.pad === id && (probes[k].press ?? 0) >= BREAK.looseCloseAt);
  for (const [id, [s, c]] of Object.entries(SNAP_HALVES)) {
    nodes.add(s); nodes.add(c);
    if (fault.site === id && fault.kind === 'loose') { if (pressOn(id)) R(s, c, BREAK.looseOhm); }
    else R(s, c, BREAK.snapOhm);
  }
  for (const [seg, [a, b]] of Object.entries(SEG_ENDS)) {
    const ohm = (seg[0] === 'a' ? BREAK.threadOhmPerM : BREAK.printOhmPerM) * BREAK.segM;
    const pts = [];
    for (const k of ['red', 'black']) if (probes[k]?.seg === seg) pts.push({ u: probes[k].u, node: `${seg}@${k}`, k });
    if (fault.site === seg) pts.push({ u: fault.s, fault: true });
    pts.sort((x, y) => x.u - y.u);
    let prev = a, prevU = 0;
    for (const p of pts) {
      if (p.fault) {
        const mid = `${seg}@fault`;
        R(prev, mid, Math.max(ohm * (p.u - prevU), 1e-6));
        if (fault.kind === 'cut') { prev = `${seg}@cut`; nodes.add(prev); } else { R(mid, `${seg}@x`, BREAK.crackOhm); prev = `${seg}@x`; }
        prevU = p.u; continue;
      }
      R(prev, p.node, Math.max(ohm * (p.u - prevU), 1e-6)); prev = p.node; prevU = p.u; map[p.k] = p.node;
    }
    R(prev, b, Math.max(ohm * (1 - prevU), 1e-6));
  }
  R('SA', 'SB', BREAK.sensorOhm);
  if (ctrl.plugged && ctrl.on) parts.push({ kind: 'V', p: 'KA', n: 'KB', volts: BREAK.ctrlV, ohm: BREAK.ctrlOhm });
  for (const k of ['red', 'black']) { const h = probes[k]; if (h?.pad) map[k] = SNAP_HALVES[h.pad] ? SNAP_HALVES[h.pad][1] : h.pad; }
  return { circ: { nodes: [...nodes], parts }, map };
}
// what the sleeve looks like from the controller: the resistance KA to KB (pressing nothing)
export function sleeveFromController(fault) {
  const { circ } = breakCircuit(fault, {}, {});
  const th = P.thevenin(circ, 'KA', 'KB');
  return th.rth;
}
// judging a mark: { site, kind } against the fault
export function judgeMark(fault, mark) {
  const siteOK = mark.site === fault.site, kindOK = siteOK && mark.kind === fault.kind;
  let why;
  if (kindOK) why = fault.kind === 'cut' ? 'Found it: OL on one side of the cut, a beep on the other, and pressing changes nothing. A clean break.'
    : fault.kind === 'crack' ? 'Found it: no beep, but not OL either. MΩ across a few centimetres of print: the ink has cracked and a few flakes still bridge it.'
    : 'Found it: OL at rest, a beep when you press the snap. A contact that only works under pressure is a loose contact, not a break.';
  else if (siteOK) why = `Right place, wrong diagnosis. ${fault.kind === 'cut' ? 'It reads OL however hard you press: a clean break.' : fault.kind === 'crack' ? 'It reads MΩ, not OL: a crack that still conducts a little.' : 'It reads OL at rest and connects when pressed: a loose contact.'}`;
  else why = mark.site[0] === 'a' || mark.site[0] === 'b' ? 'That stretch reads a few ohms end to end: it conducts. Split the remaining trace in half and test again.' : 'That snap beeps across both halves: it conducts. Split the remaining trace in half and test again.';
  return { siteOK, kindOK, why };
}

// ---------------------------------------------------------------------------------------------
// 03 A STRETCH SENSOR YOU CAN READ
// ---------------------------------------------------------------------------------------------
// A knitted strip of conductive yarn, clamped in a stretch rig, on top of a fixed resistor (a divider) on 3.3 V.
// The shapes follow the knitted-sensor literature (design doc §4): silver-plated and carbon knits on an elastic
// base RISE with strain, near-linearly, with a gauge factor GF (R = R0 (1 + GF·ε)); stainless knits FALL and then
// SATURATE ("nearly dropped to zero after 20 % stretch"): R = R0 (1 − D (1 − e^(−ε/ε0))), GF at rest −D/ε0.
// The more compact the knit, the more linear and the lower the GF (interlock); hysteresis h is % of the span.
export const STRETCH = {
  vs: 3.3, epsMax: 0.3, swingMin: 0.3, tailMin: 0.06, hystMax: 10, iMax: 0.005, adcBits: 10,
  lenMin: 4, lenMax: 20, lenStep: 1, budget: 6,
  dividers: [100, 330, 1e3, 3.3e3, 10e3, 33e3, 100e3, 330e3],
};
export const STRETCH_YARNS = {
  silver: { name: 'Silver-plated nylon', ohmPerCm: 5, cost: 1, note: 'Low resistance that rises gently as the knit stretches.' },
  carbon: { name: 'Carbon-coated yarn', ohmPerCm: 3000, cost: 1.5, note: 'High resistance that rises steeply: carbon’s contacts open as it stretches. Springs back slowly.' },
  steel:  { name: 'Stainless steel knit', ohmPerCm: 0.8, cost: 1, note: 'Falls as the loops press together, then stops changing.' },
};
export const KNITS = {
  jersey:    { name: 'Single jersey', cost: 0, note: 'Stretchy: the loops move a lot.' },
  interlock: { name: 'Interlock', cost: 1, note: 'Double-knit and compact: steadier, less sensitive.' },
  rib:       { name: '1×1 rib', cost: 0.5, note: 'Very stretchy across: its loops open wide.' },
};
// per yarn × knit: GF (or D and ε0 for a saturating knit) and hysteresis, % of span
export const STRETCH_FITS = {
  silver: { jersey: { gf: 2.0, h: 5 }, interlock: { gf: 0.75, h: 3 }, rib: { gf: 2.5, h: 6 } },
  carbon: { jersey: { gf: 6.7, h: 14 }, interlock: { gf: 2.0, h: 9 }, rib: { gf: 10, h: 16 } },
  steel:  { jersey: { D: 0.3, e0: 0.06, h: 8 }, interlock: { D: 0.2, e0: 0.06, h: 6 }, rib: { D: 0.066, e0: 0.06, h: 8 } },
};
export function stretchModel(d) {
  const y = STRETCH_YARNS[d.yarn], k = KNITS[d.knit], f = STRETCH_FITS[d.yarn][d.knit];
  const R0 = y.ohmPerCm * d.len, h = f.h;
  const R = f.D ? (e => R0 * (1 - f.D * (1 - Math.exp(-e / f.e0)))) : (e => R0 * (1 + f.gf * e));
  const gf0 = f.D ? -f.D / f.e0 : f.gf;
  const Rd = +d.divider, E = STRETCH.epsMax;
  const V = e => STRETCH.vs * Rd / (R(e) + Rd);                 // sensor on top, the fixed resistor to ground; read across it
  const R1 = R(E), span = R1 - R0;
  const Ru = e => R(e) + (h / 100) * span * (1 - Math.pow(2 * e / E - 1, 2));   // letting go: off the way up by up to h % of the span
  const swing = Math.abs(V(E) - V(0));
  const tail = Math.abs(V(E) - V(2 * E / 3));                   // what the last third of the stretch still moves
  const iMax = STRETCH.vs / (Math.min(R0, R1) + Rd);
  const rBest = Math.sqrt(R0 * R1);                              // the divider that maximises the swing: √(R0·R1)
  const steps = swing / (STRETCH.vs / 2 ** STRETCH.adcBits);
  const cost = y.cost * d.len / 10 + k.cost + 0.5;               // yarn by the 10 cm, the knit, the resistor
  return { R0, R1, h, gf0, R, Ru, V, swing, tail, iMax, rBest, steps, cost, saturating: !!f.D };
}
export function stretchChecks(d) {
  const m = stretchModel(d), out = [];
  if (m.swing >= STRETCH.swingMin) out.push({ id: 'swing', pass: true, value: `${sig(m.swing, 2)} V`, concept: 'divider-match', link: 'smart-textiles.html#sensing', why: `The output moves ${sig(m.swing, 2)} V over 0–30 % stretch: about ${Math.round(m.steps)} steps of a 10-bit input.` });
  else {
    const off = +d.divider > 3 * m.rBest || +d.divider < m.rBest / 3;
    out.push(off
      ? { id: 'swing', pass: false, value: `${sig(m.swing * 1000, 0)} mV`, concept: 'divider-match', link: 'smart-textiles.html#sensing', why: `A divider only swings well when the fixed resistor is close to the sensor's own resistance. The sensor runs ${fmtOhm(m.R0)}–${fmtOhm(m.R1)}; ${fmtOhm(+d.divider)} is far from √(R₀·R₁) ≈ ${fmtOhm(m.rBest)}.` }
      : { id: 'swing', pass: false, value: `${sig(m.swing * 1000, 0)} mV`, concept: 'gauge-factor', link: 'smart-textiles.html#sensing', why: `Even with the best resistor, R only changes ${sig(Math.abs(m.R1 / m.R0 - 1) * 100, 0)} % over the stretch, and the swing tops out near ${sig(STRETCH.vs * Math.abs(Math.sqrt(m.R1 / m.R0) - 1) / (Math.sqrt(m.R1 / m.R0) + 1) * 1000, 0)} mV. Pick a yarn and knit whose resistance moves more (a higher gauge factor).` });
  }
  out.push(m.tail >= STRETCH.tailMin
    ? { id: 'range', pass: true, value: `${sig(m.tail * 1000, 0)} mV in the last third`, concept: 'saturation', link: 'smart-textiles.html#sensing', why: `It still moves ${sig(m.tail * 1000, 0)} mV between 20 and 30 %: it reads all the way.` }
    : { id: 'range', pass: false, value: `${sig(m.tail * 1000, 0)} mV in the last third`, concept: 'saturation', link: 'smart-textiles.html#sensing', why: m.saturating ? `Stainless knits fall fast at first and then stop changing: by 20 % the loops are already pressed tight, so 20 % and 30 % read the same (${sig(m.tail * 1000, 0)} mV apart).` : `Only ${sig(m.tail * 1000, 0)} mV between 20 and 30 %: too little to tell them apart. A bigger swing overall moves this too.` });
  out.push(m.h <= STRETCH.hystMax
    ? { id: 'hyst', pass: true, value: `${sig(m.h, 1)} %`, concept: 'hysteresis', link: 'smart-textiles.html#sensing', why: `Letting go reads within ${sig(m.h, 1)} % of the way up.` }
    : { id: 'hyst', pass: false, value: `${sig(m.h, 1)} %`, concept: 'hysteresis', link: 'smart-textiles.html#sensing', why: `Letting go reads ${sig(m.h, 1)} % of the span away from stretching: the loops don't spring back to where they were. A double knit (interlock) recovers better.` });
  out.push(m.iMax <= STRETCH.iMax
    ? { id: 'current', pass: true, value: fmtI(m.iMax), concept: 'sensor-current', link: 'smart-textiles.html#sensing', why: `At most ${fmtI(m.iMax)} through the divider: I = V ÷ (R + R_fixed).` }
    : { id: 'current', pass: false, value: fmtI(m.iMax), concept: 'sensor-current', link: 'smart-textiles.html#sensing', why: `I = 3.3 V ÷ (${fmtOhm(m.R0)} + ${fmtOhm(+d.divider)}) = ${fmtI(m.iMax)}, over the 5 mA a small wearable can spare for one sensor. A low-resistance sensor in a divider is a heater.` });
  out.push(m.cost <= STRETCH.budget + 1e-9
    ? { id: 'budget', pass: true, value: `${sig(m.cost, 1)} of ${STRETCH.budget}`, concept: 'budget', link: null, why: 'Inside the budget.' }
    : { id: 'budget', pass: false, value: `${sig(m.cost, 1)} of ${STRETCH.budget}`, concept: 'budget', link: null, why: `Over budget by ${sig(m.cost - STRETCH.budget, 1)}.` });
  return { model: m, checks: out, pass: out.every(c => c.pass) };
}
// the rig's circuit at stretch ε: supply (switchable) → jumper → sensor → OUT → divider → GND
export function stretchCircuit(d, { eps = 0, on = false, jumper = true } = {}) {
  const m = stretchModel(d);
  const parts = [
    { kind: 'V', p: 'VP', n: 'GND', volts: on ? STRETCH.vs : 0, ohm: 0.5 },
    { kind: 'R', a: 'S1', b: 'OUT', ohm: m.R(eps) },
    { kind: 'R', a: 'OUT', b: 'GND', ohm: +d.divider },
  ];
  if (jumper) parts.push({ kind: 'R', a: 'VP', b: 'S1', ohm: 0.01 });
  return { nodes: ['VP', 'S1', 'OUT', 'GND'], parts };
}

// ---------------------------------------------------------------------------------------------
// 04 ELECTRODES ON A SWEATY ARM
// ---------------------------------------------------------------------------------------------
// Two electrodes on the forearm pick up a 1 mV ECG. At 50 Hz each electrode's impedance is z / area, scaled by the
// fit and by sweat. Mains hum reaches the amplifier as Vcm × ΔZ / Zcm: the body's common-mode voltage divided across
// the two electrodes' mismatch and the amplifier's common-mode input impedance. Motion moves the skin under the
// electrode and makes a slow artefact. SNR = 20 log₁₀(signal ÷ √(hum² + pickup² + motion²)).
export const ECG = {
  signalV: 1e-3,             // ECG at the arms, lead I
  zcm: 1e9,                  // amplifier common-mode input impedance, Ω
  mismatch: 0.3,             // MODEL: the two electrodes' impedances differ by 30 %
  vcmRef: 1.0,               // MODEL: body common-mode at 50 Hz with a plain reference electrode, V
  rldCut: 30,                // MODEL: a driven right leg reduces the common mode this many times
  sweatFactor: 0.5,          // sweat about halves a dry metal electrode's impedance within minutes
  bodyOhm: 400,              // MODEL: forearm tissue between the two electrodes
  humMax: 50e-6, motionMax: 100e-6, snrMin: 20, budget: 10,
  bareShuntOhm: 50e3,        // MODEL: a film of sweat between two bare traces along the arm
};
export const ELECTRODES = {
  silver: { name: 'Dry silver-plated knit', zSpec: 1e6, motion: 0.4e-3, dry: true, reusable: true, cost: 1.5, note: 'Soft and washable. Needs moisture to make good contact.' },
  steel:  { name: 'Dry stainless knit',     zSpec: 2e6, motion: 0.6e-3, dry: true, reusable: true, cost: 1, note: 'Tough and washable. A poorer contact than silver.' },
  gel:    { name: 'Hydrogel pad (Ag/AgCl)', zSpec: 100e3, motion: 0.05e-3, dry: false, reusable: false, cost: 0.5, note: 'The hospital electrode: wet gel, great contact. Single use.' },
};
export const ESIZES = { 1: '1 cm across', 2: '2 cm across', 3: '3 cm across', 4: '4 cm across' };
export const FITS = {
  loose:       { name: 'Loose sleeve', z: 3, motion: 4, cost: 0, note: 'The electrode lifts and slides.' },
  snug:        { name: 'Snug sleeve', z: 1, motion: 1, cost: 0.5, note: '' },
  compression: { name: 'Compression sleeve', z: 0.7, motion: 0.4, cost: 2, note: 'Pressed on: less slip.' },
};
export const LEADS = {
  bare:      { name: 'Bare stitched trace', pickup: 50e-6, cost: 0, note: 'Uninsulated thread along the skin.' },
  insulated: { name: 'Insulated trace (TPU)', pickup: 30e-6, cost: 1, note: 'Sealed from sweat, but unshielded.' },
  shielded:  { name: 'Shielded twisted pair', pickup: 2e-6, cost: 2.5, note: 'A shield and a twist cancel pickup along the way.' },
};
export const REFS = {
  none: { name: 'No reference', cost: 0, note: 'Two electrodes only.' },
  ref:  { name: 'Third electrode, to ground', cost: 1, note: 'Holds the body near the amplifier\'s ground.' },
  rld:  { name: 'Driven right leg', cost: 2, note: 'Feeds the common mode back, inverted, to cancel it.' },
};
export const areaCm2 = size => Math.PI * size * size / 4;
export function electrodeZ(d, { sweaty = true } = {}) {
  const e = ELECTRODES[d.electrode], f = FITS[d.fit];
  return e.zSpec * f.z * (sweaty && e.dry ? ECG.sweatFactor : 1) / areaCm2(+d.size);
}
export function ecgModel(d, { sweaty = true, moving = true } = {}) {
  const e = ELECTRODES[d.electrode], f = FITS[d.fit], lead = LEADS[d.lead];
  const Z = electrodeZ(d, { sweaty });
  const floating = d.ref === 'none';
  const vcm = floating ? Infinity : d.ref === 'rld' ? ECG.vcmRef / ECG.rldCut : ECG.vcmRef;
  const hum = floating ? Infinity : vcm * ECG.mismatch * Z / ECG.zcm;
  const pickup = lead.pickup;
  const motion = moving ? e.motion * f.motion * (sweaty && e.dry ? 0.6 : 1) * Math.sqrt(areaCm2(2) / areaCm2(+d.size)) : 0;
  const shunted = d.lead === 'bare' && sweaty;
  const atten = shunted ? ECG.bareShuntOhm / (ECG.bareShuntOhm + 2 * Z) : 1;
  const signal = ECG.signalV * atten;
  const noise = Math.sqrt(hum * hum + pickup * pickup + motion * motion);
  const snr = Number.isFinite(noise) && noise > 0 ? 20 * Math.log10(signal / noise) : -Infinity;
  const cost = e.cost * 2 + f.cost + lead.cost + REFS[d.ref].cost + (d.ref !== 'none' ? e.cost : 0);
  const dcOhm = 2 * Z + ECG.bodyOhm;   // what the meter sees electrode to electrode (MODEL: the 50 Hz impedance as a DC proxy)
  return { Z, vcm, hum, pickup, motion, shunted, atten, signal, noise, snr, cost, floating, dcOhm };
}
// The mission is judged in two conditions: the START of a workout (dry skin, still) and the WORKOUT itself
// (sweaty, moving). A dry electrode is at its worst at the start; motion and sweat bridging only bite later.
export const ECG_CONDS = { start: { sweaty: false, moving: false, name: 'at the start (dry, still)' }, workout: { sweaty: true, moving: true, name: 'mid-workout (sweaty, moving)' } };
export function ecgChecks(d) {
  const s = ecgModel(d, ECG_CONDS.start), w = ecgModel(d, ECG_CONDS.workout), out = [], e = ELECTRODES[d.electrode];
  const worstHum = s.hum >= w.hum ? s : w, humAt = worstHum === s ? ECG_CONDS.start.name : ECG_CONDS.workout.name;
  if (w.floating) out.push({ id: 'ref', pass: false, value: 'floating', concept: 'reference', link: 'smart-textiles-study.html#sense', why: 'With only two electrodes nothing ties your body to the amplifier\'s ground: the body floats at whatever the mains puts on it and the amplifier saturates. Add a third electrode.' });
  else out.push({ id: 'ref', pass: true, value: d.ref === 'rld' ? 'driven' : 'grounded', concept: 'reference', link: 'smart-textiles-study.html#sense', why: d.ref === 'rld' ? `The driven right leg pushes the common mode down to ${fmtV(w.vcm)}.` : `A third electrode holds the body near ground: about ${fmtV(w.vcm)} of common mode left.` });
  if (w.floating) out.push({ id: 'hum', pass: false, value: '—', concept: 'reference', link: 'smart-textiles-study.html#sense', why: 'No reference: the hum is as big as the amplifier\'s whole range.' });
  else { const h = Math.hypot(worstHum.hum, worstHum.pickup); out.push(h <= ECG.humMax
    ? { id: 'hum', pass: true, value: fmtV(h), concept: 'mains-hum', link: 'smart-textiles-study.html#sense', why: `Worst ${humAt}: hum = Vcm × ΔZ ÷ Zcm = ${fmtV(worstHum.vcm)} × ${fmtOhm(ECG.mismatch * worstHum.Z)} ÷ 1 GΩ = ${fmtV(worstHum.hum)}, plus ${fmtV(worstHum.pickup)} along the leads.` }
    : { id: 'hum', pass: false, value: fmtV(h), concept: 'mains-hum', link: 'smart-textiles-study.html#sense', why: worstHum.hum > worstHum.pickup
      ? `${humAt[0].toUpperCase() + humAt.slice(1)} each electrode is ${fmtOhm(worstHum.Z)}. Hum = Vcm × ΔZ ÷ Zcm: a 30 % mismatch turns ${fmtV(worstHum.vcm)} of common mode into ${fmtV(worstHum.hum)} of 50 Hz. Lower Z (bigger, pressed on) or drive the right leg to shrink Vcm.`
      : `The leads themselves pick up ${fmtV(worstHum.pickup)} of mains on the way. Shield and twist them.` }); }
  out.push(w.motion <= ECG.motionMax
    ? { id: 'motion', pass: true, value: fmtV(w.motion), concept: 'motion-artefact', link: 'smart-textiles-study.html#sense', why: `Moving the arm adds ${fmtV(w.motion)}: the electrode stays put on the skin.` }
    : { id: 'motion', pass: false, value: fmtV(w.motion), concept: 'motion-artefact', link: 'smart-textiles-study.html#sense', why: `Every movement slides the ${e.dry ? 'dry ' : ''}electrode over the skin and changes the contact: ${fmtV(w.motion)} of slow swing, ${sig(w.motion / ECG.signalV, 1)}× the heartbeat. Press it on (compression), make it bigger, or use gel.` });
  out.push(w.shunted
    ? { id: 'sweat', pass: false, value: `${Math.round(w.atten * 100)} % of the signal`, concept: 'sweat-bridge', link: 'smart-textiles-study.html#sense', why: `Bare traces along a sweaty arm: the sweat between them is about ${fmtOhm(ECG.bareShuntOhm)} and shorts the signal before it reaches the amplifier (${Math.round(w.atten * 100)} % gets through). Insulate the leads.` }
    : { id: 'sweat', pass: true, value: 'sealed', concept: 'sweat-bridge', link: 'smart-textiles-study.html#sense', why: 'Sweat can\'t reach the leads, so it can\'t bridge them. On the electrodes it helps: it wets the contact.' });
  const worst = (Number.isFinite(s.snr) ? s.snr : -Infinity) <= (Number.isFinite(w.snr) ? w.snr : -Infinity) ? s : w, at = worst === s ? ECG_CONDS.start.name : ECG_CONDS.workout.name;
  out.push(Number.isFinite(worst.snr) && worst.snr >= ECG.snrMin
    ? { id: 'snr', pass: true, value: `${sig(worst.snr, 1)} dB`, concept: 'snr', link: 'smart-textiles-study.html#sense', why: `Worst ${at}: signal ${fmtV(worst.signal)} against ${fmtV(worst.noise)} of noise, ${sig(worst.signal / worst.noise, 1)} times bigger.` }
    : { id: 'snr', pass: false, value: Number.isFinite(worst.snr) ? `${sig(worst.snr, 1)} dB` : '—', concept: 'snr', link: 'smart-textiles-study.html#sense', why: Number.isFinite(worst.snr) ? `Worst ${at}: signal ${fmtV(worst.signal)}, noise ${fmtV(worst.noise)}. The heartbeat must be at least 10× the noise (20 dB) to read.` : 'Nothing readable: the amplifier is saturated.' });
  out.push(e.reusable
    ? { id: 'reuse', pass: true, value: 'washable', concept: 'reuse', link: null, why: 'Knit electrodes go through the wash with the shirt.' }
    : { id: 'reuse', pass: false, value: 'single use', concept: 'reuse', link: null, why: 'Gel pads dry out in a day and can\'t be washed: fine in a clinic, not in a shirt you wear every week.' });
  out.push(w.cost <= ECG.budget + 1e-9
    ? { id: 'budget', pass: true, value: `${sig(w.cost, 1)} of ${ECG.budget}`, concept: 'budget', link: null, why: 'Inside the budget.' }
    : { id: 'budget', pass: false, value: `${sig(w.cost, 1)} of ${ECG.budget}`, concept: 'budget', link: null, why: `Over budget by ${sig(w.cost - ECG.budget, 1)}.` });
  return { model: w, start: s, checks: out, pass: out.every(c => c.pass) };
}
// one sample of what the amplifier sees (for the live trace): heartbeat + hum + motion
export function ecgSample(t, m, moving) {
  const ph = (t * 1.2) % 1;   // 72 beats a minute
  const g = (c, w, a) => a * Math.exp(-Math.pow((ph - c) / w, 2));
  const beat = g(0.18, 0.025, 0.12) + g(0.28, 0.008, -0.15) + g(0.3, 0.007, 1) + g(0.32, 0.008, -0.25) + g(0.55, 0.05, 0.3);
  const hum = Number.isFinite(m.hum) ? (m.hum + m.pickup) * Math.sin(2 * Math.PI * 50 * t) : 0;
  const mot = moving ? m.motion * (Math.sin(2 * Math.PI * 0.7 * t) + 0.6 * Math.sin(2 * Math.PI * 1.9 * t + 1)) : 0;
  return m.signal * beat + hum + mot;
}

// ---------------------------------------------------------------------------------------------
// 05 THIRTY WASHES
// ---------------------------------------------------------------------------------------------
// A 30 cm trace from a snap to a sensor pad, washed 30 times. R(n) = R0 × 10^(rate × n): rate is the trace's own
// (decades per wash) × what the encapsulation and the stitch do to it. Some things simply open: unsealed print
// cracks, a stiff joint fatigues, a glued joint lets go.
export const WASH = { lenM: 0.3, washes: 30, growthMax: 3, budget: 7 };
export const WASH_TRACES = {
  silver: { name: 'Silver-plated nylon thread', ohmPerM: 150, rate: Math.log10(19.3) / 30, cost: 1, stitched: true, solder: 'poor', note: 'The plating wears and tarnishes in detergent: about 20× after 30 washes, unprotected.' },
  steel:  { name: 'Stainless steel thread', ohmPerM: 30, rate: 0.004, cost: 1, stitched: true, solder: false, note: 'Its oxide heals itself: barely changes in the wash.' },
  print:  { name: 'Printed silver ink', ohmPerM: 25, rate: 0.05, cost: 1.5, stitched: false, solder: false, crackAt: 20, note: 'Flat and fine, but the ink cracks when the knit flexes.' },
  agcu:   { name: 'Enamelled Ag–Cu wire', ohmPerM: 10, rate: 0.003, cost: 2, stitched: true, solder: true, fatigueAt: 20, note: 'Insulated metal filament. A thin wire fatigues where it bends sharply.' },
};
export const ENCAPS = {
  none:     { name: 'Nothing over it', k: 1, cost: 0, sealed: false },
  tpu:      { name: 'TPU film laminated over', k: 0.15, cost: 2, sealed: true },
  silicone: { name: 'Silicone printed over', k: 0.25, cost: 1.5, sealed: true },
};
export const STITCHES = {
  straight: { name: 'Straight running stitch', k: 1, len: 1, cost: 0, relief: false },
  meander:  { name: 'Zig-zag (a meander)', k: 0.8, len: 1.3, cost: 0.5, relief: true },
  couched:  { name: 'Couched (laid, tacked down)', k: 0.7, len: 1, cost: 1, relief: true },
};
export const CONNECTORS = {
  snap:   { name: 'Sewn to a snap', cost: 1 },
  crimp:  { name: 'Crimped tab', cost: 1 },
  epoxy:  { name: 'Conductive epoxy', cost: 0.5, failAt: 10 },
  solder: { name: 'Soldered wire', cost: 0.5, failAt: 15 },
};
export function washModel(d) {
  const t = WASH_TRACES[d.trace], e = ENCAPS[d.encap], s = t.stitched ? STITCHES[d.stitch] : STITCHES.straight, c = CONNECTORS[d.connector];
  const R0 = t.ohmPerM * WASH.lenM * s.len;
  const rate = t.rate * e.k * s.k;
  // the trace's own failure and the joint's are separate: either opens the circuit, and each has its own check
  let traceOpenAt = Infinity, traceWhy = null;
  if (t.crackAt && !e.sealed) { traceOpenAt = t.crackAt; traceWhy = 'crack'; }
  if (t.fatigueAt && !s.relief && t.fatigueAt < traceOpenAt) { traceOpenAt = t.fatigueAt; traceWhy = 'fatigue'; }
  let jointOpenAt = Infinity, jointWhy = null, jointOpen = false;
  if (d.connector === 'solder' && t.solder !== true) { jointOpenAt = 0; jointWhy = 'solder'; jointOpen = true; }
  else if (c.failAt && !e.sealed) { jointOpenAt = c.failAt; jointWhy = d.connector; }
  const openAt = Math.min(traceOpenAt, jointOpenAt), openWhy = traceOpenAt <= jointOpenAt ? traceWhy : jointWhy;
  const R = n => (n >= openAt ? Infinity : R0 * Math.pow(10, rate * n));
  const cost = t.cost + e.cost + (t.stitched ? s.cost : 0) + c.cost;
  const traceGrowth = Math.pow(10, rate * WASH.washes);          // the trace on its own, whatever happens at the joint
  return { R0, rate, openAt, openWhy, traceOpenAt, traceWhy, jointOpenAt, jointWhy, jointOpen, R, R30: R(WASH.washes), growth: R(WASH.washes) / R0, traceGrowth, cost };
}
export function washChecks(d) {
  const m = washModel(d), out = [], t = WASH_TRACES[d.trace];
  if (m.jointOpen) out.push({ id: 'joint', pass: false, value: 'open (OL)', concept: 'joint-solder', link: 'smart-textiles.html#connecting', why: `${t.name.split(' ').slice(0, 2).join(' ')} won't take solder: the joint is open before the first wash. Sew it to a snap or crimp it.` });
  else if (Number.isFinite(m.jointOpenAt)) out.push({ id: 'joint', pass: false, value: `opens at wash ${m.jointOpenAt}`, concept: 'strain-relief', link: 'smart-textiles.html#connecting', why: m.jointWhy === 'epoxy' ? `Conductive glue is stiff and porous: the wash flexes it off the fabric by wash ${m.jointOpenAt}. Seal it under film, or join mechanically.` : `A solder joint is a stiff point on a soft fabric: it fatigues and snaps by wash ${m.jointOpenAt}. Seal it, or join mechanically.` });
  else out.push({ id: 'joint', pass: true, value: 'holds', concept: 'strain-relief', link: 'smart-textiles.html#connecting', why: d.connector === 'snap' || d.connector === 'crimp' ? 'A snap or crimp grips mechanically, and survives the drum.' : 'Sealed under the encapsulation, the joint never flexes on its own.' });
  if (m.traceWhy === 'crack') out.push({ id: 'trace', pass: false, value: `open at wash ${m.traceOpenAt}`, concept: 'encapsulate', link: 'smart-textiles.html#into-fabric', why: `Printed ink is a thin brittle film on a knit that stretches: unsealed it cracks across by wash ${m.traceOpenAt}. Laminate it.` });
  else if (m.traceWhy === 'fatigue') out.push({ id: 'trace', pass: false, value: `open at wash ${m.traceOpenAt}`, concept: 'strain-relief', link: 'smart-textiles.html#into-fabric', why: `A straight stitch bends the thin wire sharply at every needle hole; by wash ${m.traceOpenAt} it fatigues through. A meander or couching lets it flex.` });
  else if (m.traceGrowth > WASH.growthMax) out.push({ id: 'trace', pass: false, value: `×${sig(m.traceGrowth, 1)}`, concept: 'encapsulate', link: 'smart-textiles.html#into-fabric', why: `${fmtOhm(m.R0)} became ${fmtOhm(m.R0 * m.traceGrowth)}: R = R₀ × 10^(${sig(m.rate, 3)} × 30). The drum and detergent wear the ${t.name.split(' ')[0].toLowerCase()} away; seal it.` });
  else out.push({ id: 'trace', pass: true, value: `×${sig(m.traceGrowth, 2)}`, concept: 'encapsulate', link: 'smart-textiles.html#into-fabric', why: `${fmtOhm(m.R0)} to ${fmtOhm(m.R0 * m.traceGrowth)} after 30 washes: R = R₀ × 10^(${sig(m.rate, 4)} × n).` });
  out.push(m.cost <= WASH.budget + 1e-9
    ? { id: 'budget', pass: true, value: `${sig(m.cost, 1)} of ${WASH.budget}`, concept: 'budget', link: null, why: 'Inside the budget.' }
    : { id: 'budget', pass: false, value: `${sig(m.cost, 1)} of ${WASH.budget}`, concept: 'budget', link: null, why: `Over budget by ${sig(m.cost - WASH.budget, 1)}.` });
  return { model: m, checks: out, pass: out.every(c => c.pass) };
}

// ---------------------------------------------------------------------------------------------
// 06 AN LED SEWN IN THREAD
// ---------------------------------------------------------------------------------------------
// cell (+, internal R) → thread → switch → resistor → LED → thread → cell (−). The thread's own resistance is part
// of the current-limiting resistance. I = (V − Vf) ÷ (R_cell + R_thread + R + R_led), 0 if V ≤ Vf.
// Runtime = derated capacity ÷ I; a coin cell gives much less of its capacity at higher currents.
export const LEDM = { iLit: 0.005, iMax: 0.02, hours: 8, budget: 5, lenMin: 0.1, lenMax: 1.5, lenStep: 0.05, ledOhm: 10, resistors: [0, 22, 47, 100, 220, 470] };
export const CELLS = {
  coin: { name: 'CR2032 coin cell', v: 3.0, ohm: 15, mAh: 225, iRef: 0.02, cost: 0.5, note: 'Flat enough to sew in. Small, and weak at high current.' },
  aaa:  { name: 'Two AAA cells', v: 3.0, ohm: 0.5, mAh: 1000, iRef: 0.5, cost: 1.5, note: 'Lots of energy, but a bulky box on a garment.' },
  lipo: { name: 'Small LiPo, 3.7 V', v: 3.7, ohm: 0.1, mAh: 110, iRef: 0.3, cost: 2, note: 'Rechargeable and flat. 3.7 V pushes hard.' },
};
export const LED_COLOURS = {
  red:    { name: 'Red', vf: 1.9 },
  yellow: { name: 'Yellow', vf: 2.0 },
  green:  { name: 'Green', vf: 2.0 },
  blue:   { name: 'Blue', vf: 3.3 },
  white:  { name: 'White', vf: 3.1 },
};
export const LED_THREADS = {
  steel:  { name: 'Stainless steel thread', ohmPerM: 30, cost: 1 },
  silver: { name: 'Silver-plated nylon thread', ohmPerM: 150, cost: 0.8 },
};
export function ledModel(d) {
  const c = CELLS[d.cell], led = LED_COLOURS[d.colour], th = LED_THREADS[d.thread];
  const rThread = th.ohmPerM * d.len, rTot = c.ohm + rThread + +d.resistor + LEDM.ledOhm;
  const I = Math.max(0, (c.v - led.vf) / rTot);
  const capEff = c.mAh / (1 + I / c.iRef);                     // mAh actually delivered at this current
  const hours = I > 0 ? capEff / 1000 / I : Infinity;
  const vLed = led.vf + I * LEDM.ledOhm;
  const pThread = I * I * rThread;
  const cost = c.cost + th.cost * d.len + (+d.resistor ? 0.2 : 0) + 0.3;
  return { rThread, rTot, I, capEff, hours, vLed, pThread, cost };
}
export function ledChecks(d) {
  const m = ledModel(d), out = [], c = CELLS[d.cell], led = LED_COLOURS[d.colour];
  if (m.I <= 0) out.push({ id: 'lit', pass: false, value: 'dark', concept: 'led-drop', link: 'smart-textiles.html#acting', why: `A ${led.name.toLowerCase()} LED needs about ${led.vf} V before any current flows, and the ${c.name.split(' ')[0]} gives ${c.v} V: nothing is left to push current. Use a red LED or a higher voltage.` });
  else if (m.I < LEDM.iLit) out.push({ id: 'lit', pass: false, value: fmtI(m.I), concept: 'thread-resistance', link: 'smart-textiles.html#acting', why: `I = (${c.v} − ${led.vf}) V ÷ ${fmtOhm(m.rTot)} = ${fmtI(m.I)}: barely a glow. ${fmtOhm(m.rThread)} of it is the thread itself: shorter traces, or a lower-Ω thread, or a smaller resistor.` });
  else out.push({ id: 'lit', pass: true, value: fmtI(m.I), concept: 'thread-resistance', link: 'smart-textiles.html#acting', why: `I = (${c.v} − ${led.vf}) V ÷ (${fmtOhm(c.ohm)} cell + ${fmtOhm(m.rThread)} thread + ${fmtOhm(+d.resistor)} + ${LEDM.ledOhm} Ω) = ${fmtI(m.I)}.` });
  out.push(m.I <= LEDM.iMax
    ? { id: 'safe', pass: true, value: `${fmtI(m.I)} ≤ 20 mA`, concept: 'current-limit', link: 'smart-textiles.html#acting', why: 'Inside the LED\'s 20 mA rating.' }
    : { id: 'safe', pass: false, value: fmtI(m.I), concept: 'current-limit', link: 'smart-textiles.html#acting', why: `${fmtI(m.I)} is over the LED's 20 mA: it runs hot and dims for good. ${c.v} V − ${led.vf} V across only ${fmtOhm(m.rTot)} needs more resistance in the loop.` });
  if (m.I <= 0) out.push({ id: 'runtime', pass: false, value: '—', concept: 'led-drop', link: 'smart-textiles.html#acting', why: 'Nothing flows, so nothing lights.' });
  else out.push(m.hours >= LEDM.hours
    ? { id: 'runtime', pass: true, value: `${sig(m.hours, 1)} h`, concept: 'runtime', link: 'smart-textiles.html#acting', why: `${sig(m.capEff, 0)} mAh at ${fmtI(m.I)} lasts ${sig(m.hours, 1)} h.` }
    : { id: 'runtime', pass: false, value: `${sig(m.hours, 1)} h`, concept: 'runtime', link: 'smart-textiles.html#acting', why: `Hours = mAh ÷ mA. At ${fmtI(m.I)} the ${c.name.split(' ')[0]} gives only about ${sig(m.capEff, 0)} of its ${c.mAh} mAh (a small cell loses capacity at high current): ${sig(m.hours, 1)} h. Less current, or a bigger cell.` });
  out.push(m.cost <= LEDM.budget + 1e-9
    ? { id: 'budget', pass: true, value: `${sig(m.cost, 1)} of ${LEDM.budget}`, concept: 'budget', link: null, why: 'Inside the budget.' }
    : { id: 'budget', pass: false, value: `${sig(m.cost, 1)} of ${LEDM.budget}`, concept: 'budget', link: null, why: `Over budget by ${sig(m.cost - LEDM.budget, 1)}.` });
  return { model: m, checks: out, pass: out.every(c2 => c2.pass) };
}
// the sewn circuit for the meter: cell+ (n1) —thread A— switch left (n1b) | switch | n2 — resistor — n3 — LED — n4 —thread B— cell− (n5)
export function ledCircuit(d, { sw = true } = {}) {
  const c = CELLS[d.cell], led = LED_COLOURS[d.colour], m = ledModel(d);
  const parts = [
    { kind: 'V', p: 'n1', n: 'n5', volts: c.v, ohm: c.ohm },
    { kind: 'R', a: 'n1', b: 'n1b', ohm: Math.max(m.rThread / 2, 1e-6) },
    { kind: 'R', a: 'n2', b: 'n3', ohm: Math.max(+d.resistor, 1e-6) },
    { kind: 'LED', a: 'n3', b: 'n4', vf: led.vf, ohm: LEDM.ledOhm },
    { kind: 'R', a: 'n4', b: 'n5', ohm: Math.max(m.rThread / 2, 1e-6) },
  ];
  if (sw) parts.push({ kind: 'R', a: 'n1b', b: 'n2', ohm: 0.05 });
  return { nodes: ['n1', 'n1b', 'n2', 'n3', 'n4', 'n5'], parts };
}

// ---------------------------------------------------------------------------------------------
// COMING BACK — which missed concepts each mission can bring back, and how
// ---------------------------------------------------------------------------------------------
// A mission takes the first due concept it has a twist for. The twist changes the mission, never repeats a question.
export const TWISTS = {
  break:   { 'powered-ohm': 'The controller is still plugged in and switched on.' },
  stretch: { 'current-parallel': 'Before the run, measure the current the sensor draws.', 'current-bypass': 'Before the run, measure the current the sensor draws.', 'current-series': 'Before the run, measure the current the sensor draws.' },
  ecg:     { 'sweat-bridge': 'The kit came with bare stitched leads.' },
  wash:    { 'joint-solder': 'The sample came with a soldered wire on it.' },
  led:     { 'current-parallel': 'Measure the LED\'s current with the meter before you go.', 'fuse-blows': 'Measure the LED\'s current with the meter before you go.', runtime: 'It has to last a whole night out: 8 hours.' },
};
export function twistFor(mission, due) { const t = TWISTS[mission] || {}; const id = (due || []).find(c => t[c]); return id ? { id, text: t[id] } : null; }

// ---------------------------------------------------------------------------------------------
// ·· OHMS TO MEGOHMS — magnitude rounds
// ---------------------------------------------------------------------------------------------
// ESTIMATE: answer on a log slider; within ×2 counts, within ×1.25 is spot on.
export const ESTIMATES = [
  { id: 'steel50', q: 'How many ohms is 50 cm of stainless steel thread (30 Ω per metre)?', a: 15, unit: 'Ω', why: '30 Ω/m × 0.5 m = 15 Ω.' },
  { id: 'silver2', q: 'And 2 m of silver-plated nylon thread at 150 Ω per metre?', a: 300, unit: 'Ω', why: '150 Ω/m × 2 m = 300 Ω.' },
  { id: 'par4', q: 'Four 40 Ω lines in parallel: how many ohms?', a: 10, unit: 'Ω', why: 'Equal lines in parallel divide: 40 ÷ 4 = 10 Ω.' },
  { id: 'dry', q: 'Your two dry hands, fingertip to fingertip: how many ohms?', a: 2e6, unit: 'Ω', why: 'Dry skin is a poor conductor: a few MΩ, mostly at the fingertips.' },
  { id: 'wet', q: 'The same hands after a run?', a: 3e5, unit: 'Ω', why: 'Sweat drops it about tenfold: a few hundred kΩ.' },
  { id: 'heat', q: 'A 5 V heater that makes 4 W: how many ohms? (P = V²/R)', a: 6.25, unit: 'Ω', why: 'R = V²/P = 25 ÷ 4 = 6.25 Ω.' },
  { id: 'ledi', q: 'A red LED (1.9 V) on 3 V through 100 Ω in total: how many milliamps?', a: 11, unit: 'mA', why: 'I = (3 − 1.9) V ÷ 100 Ω = 11 mA.' },
  { id: 'gel', q: 'A 2 cm hydrogel electrode at 100 kΩ·cm²: how many ohms at 50 Hz?', a: 100e3 / Math.PI, unit: 'Ω', why: 'Area π × 1² ≈ 3.14 cm², so 100 kΩ·cm² ÷ 3.14 ≈ 32 kΩ.' },
];
export function scoreEstimate(answer, guess) { const r = Math.max(answer / guess, guess / answer); return r <= 1.25 ? 2 : r <= 2 ? 1 : 0; }
// LADDER: put these in order, smallest first (values in ohms)
export const LADDER = [
  ['A snap fastener, closed', 0.005], ['1 m of thin copper wire', 0.084], ['The meter\'s leads', 0.2], ['30 cm of stainless thread', 9],
  ['The LED\'s resistor', 68], ['A carbon stretch sensor', 20e3], ['Sweaty hands', 2e5], ['Dry hands', 2e6], ['A polyester thread', 1e13],
];
export function ladderRound(seed, n = 5) {
  const r = rng(seed), pool = LADDER.slice();
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.slice(0, n);
}
export const ladderCorrect = (items, order) => order.every((name, i) => i === 0 || LADDER.find(x => x[0] === order[i - 1])[1] <= LADDER.find(x => x[0] === name)[1]) && order.length === items.length;
// CONVERT: unit conversions, four options each
const CONV = [
  [0.47, 'A', 1e3, 'mA'], [12, 'mA', 1e-3, 'A'], [2.2, 'kΩ', 1e3, 'Ω'], [3300, 'Ω', 1e-3, 'kΩ'], [0.5, 'MΩ', 1e3, 'kΩ'], [470, 'kΩ', 1e-3, 'MΩ'],
  [250, 'mA', 1e-3, 'A'], [1.8, 'V', 1e3, 'mV'], [50, 'µV', 1e-3, 'mV'], [0.02, 'A', 1e3, 'mA'], [15, 'Ω', 1e-3, 'kΩ'], [40, 'MΩ', 1e3, 'kΩ'],
];
const tidy = x => +x.toPrecision(4);
export function convertRound(seed, n = 6) {
  const r = rng(seed), out = [], pool = CONV.slice();
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  for (const [v, u, k, u2] of pool.slice(0, n)) {
    const right = tidy(v * k), opts = new Set([right]);
    for (const f of [10, 0.1, 100, 0.01, 1000]) { if (opts.size >= 4) break; opts.add(tidy(right * f)); }
    const list = [...opts]; for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    out.push({ q: `${v} ${u} = ? ${u2}`, right, unit: u2, opts: list });
  }
  return out;
}
