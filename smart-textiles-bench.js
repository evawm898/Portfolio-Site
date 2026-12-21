// smart-textiles-bench.js — the page controller for The Bench (/smart-textiles-bench.html).
//
// METER PRACTICE (four targets, eleven things to try, each explained only after you've done it), five DESIGN
// MISSIONS that share one loop (pick the materials → measure it → predict → run → read why it passed or failed):
// 01 heated glove panel, 03 stretch sensor, 04 electrodes, 05 thirty washes, 06 an LED in thread; 02 FIND THE BREAK
// (the meter alone, a hidden fault); and OHMS TO MEGOHMS (magnitude rounds between missions).
// Everything learned goes in the bench journal; concepts you got wrong come back later, inside a different mission
// (scheduleConcept, twistFor). Progress lives in localStorage 'st-bench.v1'. Test hook: window.__bench.

import * as P from './smart-textiles-bench-physics.js';
import * as M from './smart-textiles-bench-missions.js';
import { TARGETS, PRACTICE } from './smart-textiles-bench-targets.js';
import { SCENES } from './smart-textiles-bench-scenes.js';
import { createRig } from './smart-textiles-bench-rig.js';
import { C } from './smart-textiles-core.js';

const KEY = 'st-bench.v1';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const fresh = () => ({ tasks: {}, journal: [], concepts: {}, m: {}, runs: 0, breakSeed: 1, scale: { best: {}, played: 0 } });
let store = Object.assign(fresh(), load());
if (store.heater && !store.m.heater) { store.m.heater = store.heater; delete store.heater; }   // phase 1 kept the heater at the top level
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* private mode */ } };
const mrec = id => (store.m[id] ||= { attempts: [], stars: 0, design: null });

// ---------------------------------------------------------------------------------------------
// the journal: one short line per thing learned, written the first time it happens
// ---------------------------------------------------------------------------------------------
export const LINES = {
  leads: 'The leads read about 0.2 Ω on their own. REL subtracts them.',
  rel: 'REL zeroes the leads, so a low reading is the part alone.',
  volts: 'Voltage is measured across a part, in parallel, without breaking anything.',
  negative: 'A minus sign in V: the leads are reversed. Red goes to +.',
  open: 'OL means over the top range: no path, or too faint to measure.',
  beep: 'Continuity beeps under about 30 Ω. It finds breaks; it doesn’t measure.',
  'ohm-length': 'Thread resistance grows with length: Ω/m × metres.',
  pressure: 'On fabric, pressing harder lowers the contact resistance. The contact can be most of the reading.',
  body: 'Dry skin, hand to hand: hundreds of kΩ to MΩ, mostly at the fingertips.',
  'body-sweat': 'Sweat drops skin resistance about tenfold.',
  'powered-ohm': 'Never measure ohms on a powered circuit: its own voltage fakes the reading.',
  'current-series': 'Current is measured through: open the loop and make the meter part of it.',
  'current-parallel': 'On amps the meter is a near-short. Across a part it steals the current.',
  'current-bypass': 'If the loop is still closed beside the meter, the current skips the meter.',
  'fuse-blows': 'The mA jack is fused at 400 mA. Across a source it’s a short: the fuse blows.',
  'jack-10A': 'The 10 A jack is a 0.02 Ω path to COM whatever the dial says.',
  'jack-A': 'Amps above 400 mA go in at the 10 A jack.',
  'bank-off': 'Power banks switch off below about 80 mA: they think nothing is plugged in.',
  'bank-trip': 'Above its 2 A limit a power bank cuts its output.',
  'ohm-panel': 'Lines in parallel: R = Ω/m × length ÷ lines².',
  // heater checks (by concept)
  'joint-solder': 'Stainless and carbon won’t take ordinary solder. Crimp, snap or sew them.',
  'bank-limit': 'I = V/R: too little R and a 5 V bank trips; too much and it switches off.',
  colder: 'At a fixed voltage, longer is colder: P = V²/R.',
  parallel: 'Lines in parallel cut R as 1/N²: the way to cover a big panel at 5 V.',
  square: 'Heat goes with the square: a small drop in R is a big rise in heat.',
  outward: 'Heat flows both ways: insulate outward or the cold air takes it.',
  runtime: 'Hours = watt-hours ÷ watts. Every watt you don’t need is runtime.',
  spacing: 'Too far apart heats in stripes; too close won’t stitch or bend.',
  'sweat-bridge': 'Sweat conducts: it bridges bare turns at different voltages.',
  budget: 'Every material costs. The budget is part of the brief.',
  // 02 find the break
  'loose-contact': 'A reading that only appears while you press is a loose contact, not a break.',
  'crack-reading': 'MΩ across a short stretch of trace is a crack: nearly open, not quite.',
  'break-halve': 'Find a break by halving: test the middle, keep the half that fails.',
  // 03 stretch
  'divider-match': 'A divider swings most when the fixed resistor is near the sensor’s own: √(R₀·R₁).',
  'gauge-factor': 'Gauge factor: how much R changes per unit of stretch. Too low and nothing reads.',
  saturation: 'A sensor that stops changing can’t tell 20 % from 30 %.',
  hysteresis: 'Hysteresis: letting go reads differently from stretching.',
  'sensor-current': 'A low-resistance sensor in a divider draws a lot of current: it’s a heater.',
  'in-circuit': 'Measured in circuit, other paths sit in parallel. Lift one end to read a part alone.',
  'ohm-sensor': 'Measure a sensor at both ends of its range before choosing its resistor.',
  'divider-out': 'A divider turns resistance into a voltage a microcontroller can read.',
  // 04 electrodes
  reference: 'Two electrodes aren’t enough: a third ties the body to the amplifier’s ground.',
  'mains-hum': 'Hum = common-mode voltage × electrode mismatch ÷ input impedance. Lower Z, or drive the right leg.',
  'motion-artefact': 'A dry electrode that slides makes slow swings: press it on.',
  snr: 'The signal has to stand well clear of the noise: 20 dB is ten times.',
  reuse: 'Gel pads are single use: a garment needs a dry electrode.',
  'electrode-ohm': 'Electrode to electrode is mostly the two skin contacts, not the body.',
  // 05 washes
  'strain-relief': 'A stiff point on a soft fabric fatigues: let it flex, or seal it.',
  encapsulate: 'Seal a trace under film and the wash can’t reach it.',
  'wash-ohm': 'Measure before the test, then after: the change is the result.',
  'wash-open': 'OL after a wash: something opened.',
  // 06 LED
  'thread-resistance': 'Conductive thread is a resistor: in a long trace it limits the LED by itself.',
  'led-drop': 'An LED needs its forward voltage before anything flows: blue and white need about 3 V.',
  'current-limit': 'Keep an LED under its rated current: add resistance to the loop.',
  'ohm-thread': 'Thread traces add to the current-limiting resistor.',
  // magnitude rounds
  magnitude: 'Orders of magnitude first: is it ohms, kilohms or megohms?',
};
const MISTAKES = new Set(['fuse-blows', 'jack-10A', 'jack-A', 'current-parallel', 'current-bypass', 'powered-ohm', 'negative', 'bank-trip']);
function learn(id, from) {
  if (!LINES[id] || store.journal.some(j => j.id === id)) return false;
  store.journal.push({ id, text: LINES[id], from, at: Date.now() }); save(); renderJournal(); return true;
}
function concept(id, correct) { store.concepts[id] = P.scheduleConcept(store.concepts[id], correct, store.runs); save(); }

// ---------------------------------------------------------------------------------------------
// meter practice
// ---------------------------------------------------------------------------------------------
const nodesOf = h => new Set([h.red?.node || h.red?.pad || h.red?.surf, h.black?.node || h.black?.pad || h.black?.surf]);
const padsOf = h => new Set([h.red?.pad || h.red?.surf || h.red?.node, h.black?.pad || h.black?.surf || h.black?.node]);
export const TASKS = [
  { id: 'tips', where: 'any', text: 'Dial on Ω. Touch the two probe tips together.', done: x => x.meter.mode === 'ohm' && x.hits.red?.node === 'TIPS' && x.hits.black?.node === 'TIPS' && x.reading.range != null && !x.meter.rel },
  { id: 'rel', where: 'any', text: 'Press REL with the tips still together.', done: x => x.meter.rel && x.hits.red?.node === 'TIPS' && x.hits.black?.node === 'TIPS' && Math.abs(x.reading.ohms ?? 9) < 0.05 },
  { id: 'volts', where: 'bank', text: 'Measure the power bank’s voltage.', done: x => x.meter.mode === 'V' && x.hits.red?.node === 'B+' && x.hits.black?.node === 'B-' && x.reading.value > 4.9 },
  { id: 'swap', where: 'bank', text: 'Now swap the two probes round.', done: x => x.meter.mode === 'V' && x.reading.value < -4.9 },
  { id: 'trace', where: 'garment', text: 'Measure the stitched trace, snap to patch.', done: x => x.meter.mode === 'ohm' && padsOf(x.hits).has('snap') && (padsOf(x.hits).has('patch') || [x.hits.red, x.hits.black].some(h => h?.surf === 'trace' && h.s > 0.9)) && x.reading.ohms > 5 && x.reading.ohms < 25 },
  { id: 'press', where: 'garment', text: 'Both probes on the patch, then press and hold.', done: x => x.explain?.id === 'pressure' },
  { id: 'body', where: 'hands', text: 'Measure yourself: one probe on each fingertip.', done: x => x.meter.mode === 'ohm' && x.ts.moist === 'dry' && nodesOf(x.hits).has('HL') && nodesOf(x.hits).has('HR') && x.reading.ohms > 1e5 },
  { id: 'sweat', where: 'hands', text: 'Go for a run, then measure again.', done: x => x.meter.mode === 'ohm' && x.ts.moist === 'sweaty' && nodesOf(x.hits).has('HL') && nodesOf(x.hits).has('HR') && x.reading.ohms != null },
  { id: 'powered', where: 'led', text: 'With the LED lit, measure the resistor in Ω.', done: x => x.meter.mode === 'ohm' && x.ts.sw && padsOf(x.hits).has('r1') && padsOf(x.hits).has('r2') && x.reading.events.includes('powered-ohm') },
  { id: 'resistor', where: 'led', text: 'Switch off and measure the resistor again.', done: x => x.meter.mode === 'ohm' && !x.ts.sw && padsOf(x.hits).has('r1') && padsOf(x.hits).has('r2') && x.reading.ohms > 60 && x.reading.ohms < 76 },
  { id: 'series', where: 'led', text: 'Measure the current the LED draws.', done: x => x.explain?.id === 'current-series' && Math.abs(x.reading.amps) > 0.005 && Math.abs(x.reading.amps) < 0.02 },
];
const HINTS = {
  bank: 'A USB power bank on a breakout board. What does it push?',
  garment: 'An electrode patch, its stitched trace and the snap it runs to.',
  hands: 'Your two hands. Probes on the fingertips.',
  led: 'A sewn LED circuit: coin cell, switch, resistor, LED.',
  heater: 'Your design, on the bench. Measure it before you power it.',
  break: 'The sleeve, inside out. Continuity (♪) finds where it stops conducting.',
  stretch: 'The strip in its rig. Measure it relaxed and stretched, with the jumper out.',
  ecg: 'Your forearm with the electrodes on. The trace above is what the amplifier sees.',
  wash: 'A test swatch and a washing machine. Measure, wash, measure.',
  ledm: 'Your sewn LED. Thread is a resistor too.',
};

// ---------------------------------------------------------------------------------------------
// the design missions: one shape, five missions
// ---------------------------------------------------------------------------------------------
const fmt = (v, d = 2) => Number.isFinite(v) ? (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(d)) : '∞';
const opts = (o, sub, note) => Object.entries(o).map(([k, v]) => [k, v.name, sub ? sub(v, k) : '', note ? note(v) : '']);
export const DESIGNS = {
  heater: {
    target: 'heater', scene: TARGETS.heater, budget: P.BRIEF.budget,
    brief: 'A heated panel, 9 × 9 cm, on the back of a glove liner. It runs from a 5 V USB power bank (5000 mAh, 2 A port) and has to reach about <b>40 °C</b> (38 to 42) on a windy 0 °C day, run for <b>3 hours</b>, cope with sweat, and cost no more than <b>8 credits</b>.',
    groups: [
      { key: 'yarn', legend: 'Yarn', options: () => opts(P.YARNS, y => `${y.ohmPerM} Ω/m · ${y.cost}/m`), note: d => P.YARNS[d.yarn].note },
      { key: 'lines', legend: 'Layout', num: true, options: () => Object.entries(P.LAYOUTS).map(([k, v]) => [k, v, +k > 1 ? `bus bars +${P.BUS_COST}` : '']) },
      { key: 'len', legend: 'Yarn length, all lines together', slider: { min: P.BRIEF.lenMin, max: P.BRIEF.lenMax, step: P.BRIEF.lenStep, fmt: v => `${fmt(v)} m` }, note: d => `${fmt(d.len / d.lines)} m per line · runs ${fmt(P.heaterRun(d).spacingMM, 1)} mm apart` },
      { key: 'insulation', legend: 'Insulation', options: () => opts(P.INSULATION, v => v.cost ? `+${v.cost}` : 'free') },
      { key: 'joint', legend: 'Joint, yarn to cable', options: () => opts(P.JOINTS, v => `+${v.cost}`) },
    ],
    cost: d => P.heaterRun(d).cost,
    run: d => { const r = P.heaterChecks(d), x = r.run; return { pass: r.pass, checks: r.checks, nums: `${fmt(x.rHeater)} Ω · ${fmt(x.I)} A · ${fmt(x.pHeater)} W · ${fmt(x.tSS, 1)} °C · ${fmt(x.runtimeH, 1)} h`, raw: x, log: `${P.YARNS[d.yarn].name.split(',')[0]}, ${d.lines === 1 ? 'one zig-zag' : d.lines + ' lines'}, ${fmt(d.len)} m, ${P.INSULATION[d.insulation].name.toLowerCase()} → ${fmt(x.tSS, 1)} °C, ${fmt(x.pHeater)} W` }; },
    names: { joint: 'Joint', bank: 'Power bank', temp: 'Temperature', runtime: 'Runtime', spacing: 'Even heat', sweat: 'Sweat', budget: 'Budget' },
    predict: { q: 'Before you run it: about how many watts will the panel make?', lo: 0.1, hi: 30, unit: 'W', value: r => r.raw.pHeater, tol: 0.25 },
    habit: { tip: 'Tip: put the meter across the panel’s two pads on Ω first. P = V²/R.', done: '✓ You measured the panel first.', star: 'measuring R before powering' },
    sim(ts, k, res) { ts.snapped = true; ts.on = true; ts.simT = k * 300; const live = !ts.tripped && !res.raw.open && !res.raw.tripped; ts.temp = live ? P.tempAt(res.raw, ts.simT) : res.raw.t0; return `t = ${Math.round(ts.simT)} s · ${ts.temp.toFixed(1)} °C`; },
    reset(ts) { ts.temp = null; ts.on = false; ts.snapped = false; ts.tripped = false; },
  },
  stretch: {
    target: 'stretch', scene: SCENES.stretch, budget: M.STRETCH.budget,
    brief: 'A knee sleeve that measures how far the knee bends. A knitted strip stretches <b>0 to 30 %</b>; it sits on top of a fixed resistor (a divider) on a <b>3.3 V</b> board. The output has to swing at least <b>0.3 V</b>, keep changing all the way to 30 %, spring back within 10 %, draw no more than <b>5 mA</b>, and cost no more than <b>6 credits</b>.',
    groups: [
      { key: 'yarn', legend: 'Yarn', options: () => opts(M.STRETCH_YARNS, y => `${y.ohmPerCm >= 1000 ? y.ohmPerCm / 1000 + ' kΩ' : y.ohmPerCm + ' Ω'}/cm · ${y.cost}/10 cm`), note: d => M.STRETCH_YARNS[d.yarn].note },
      { key: 'knit', legend: 'Knit', options: () => opts(M.KNITS, v => v.cost ? `+${v.cost}` : 'free'), note: d => M.KNITS[d.knit].note },
      { key: 'len', legend: 'Strip length', slider: { min: M.STRETCH.lenMin, max: M.STRETCH.lenMax, step: M.STRETCH.lenStep, fmt: v => `${v} cm` }, note: d => `about ${M.fmtOhm(M.stretchModel(d).R0)} relaxed` },
      { key: 'divider', legend: 'Fixed resistor', num: true, options: () => M.STRETCH.dividers.map(r => [String(r), M.fmtOhm(r), '']) },
    ],
    cost: d => M.stretchModel(d).cost,
    run: d => { const r = M.stretchChecks(d), m = r.model; return { pass: r.pass, checks: r.checks, nums: `${M.fmtOhm(m.R0)} → ${M.fmtOhm(m.R1)} · swing ${fmt(m.swing, 3)} V · ${M.fmtI(m.iMax)}`, raw: m, chart: stretchChart(m), log: `${M.STRETCH_YARNS[d.yarn].name}, ${M.KNITS[d.knit].name.toLowerCase()}, ${d.len} cm, ${M.fmtOhm(+d.divider)} → swing ${fmt(m.swing, 3)} V` }; },
    names: { swing: 'Swing', range: 'Range', hyst: 'Hysteresis', current: 'Current', budget: 'Budget' },
    predict: { q: 'Before you run it: about how many volts will the output swing over 0–30 %?', lo: 0.005, hi: 3.3, unit: 'V', value: r => r.raw.swing, tol: 0.25 },
    habit: { tip: 'Tip: pull the jumper and measure the strip (S1 to OUT) on Ω, relaxed AND at 30 %.', done: '✓ You measured the strip relaxed and stretched.', star: 'measuring the sensor at both ends of its range' },
    sim(ts, k, res) { ts.on = true; ts.jumper = true; ts.eps = Math.round((k < 0.5 ? k * 2 : 2 - k * 2) * 0.3 * 100) / 100; return `stretch ${Math.round(ts.eps * 100)} % · out ${res.raw.V(ts.eps).toFixed(3)} V`; },
    reset(ts) { ts.on = false; ts.eps = 0; },
  },
  ecg: {
    target: 'ecg', scene: SCENES.ecg, budget: M.ECG.budget,
    brief: 'A training shirt that records your heartbeat from the forearm. The ECG at the arm is about <b>1 mV</b>, buried in <b>50 Hz</b> mains hum. It has to read <b>at the start</b> (dry skin, still) and <b>mid-workout</b> (sweaty, moving): hum under 50 µV, motion under 0.1 mV, the heartbeat at least 10× the noise (<b>20 dB</b>), washable, and no more than <b>10 credits</b>.',
    groups: [
      { key: 'electrode', legend: 'Electrodes', options: () => opts(M.ELECTRODES, v => `${v.cost} each`), note: d => M.ELECTRODES[d.electrode].note },
      { key: 'size', legend: 'Size', num: true, options: () => Object.entries(M.ESIZES).map(([k, v]) => [k, v, `${fmt(M.areaCm2(+k), 1)} cm²`]) },
      { key: 'fit', legend: 'How it’s held on', options: () => opts(M.FITS, v => v.cost ? `+${v.cost}` : 'free'), note: d => M.FITS[d.fit].note },
      { key: 'lead', legend: 'Leads to the amplifier', options: () => opts(M.LEADS, v => v.cost ? `+${v.cost}` : 'free'), note: d => M.LEADS[d.lead].note },
      { key: 'ref', legend: 'Reference', options: () => opts(M.REFS, v => v.cost ? `+${v.cost}` : 'free'), note: d => M.REFS[d.ref].note },
    ],
    cost: d => M.ecgModel(d).cost,
    run: d => { const r = M.ecgChecks(d), w = r.model, s = r.start; return { pass: r.pass, checks: r.checks, nums: `Z ${M.fmtOhm(s.Z)} → ${M.fmtOhm(w.Z)} · start ${Number.isFinite(s.snr) ? fmt(s.snr, 1) : '—'} dB · workout ${Number.isFinite(w.snr) ? fmt(w.snr, 1) : '—'} dB`, raw: r, log: `${M.ELECTRODES[d.electrode].name}, ${d.size} cm, ${M.FITS[d.fit].name.toLowerCase()}, ${M.LEADS[d.lead].name.toLowerCase()}, ${M.REFS[d.ref].name.toLowerCase()} → ${Number.isFinite(w.snr) ? fmt(Math.min(s.snr, w.snr), 1) + ' dB' : 'saturated'}` }; },
    names: { ref: 'Reference', hum: 'Mains hum', motion: 'Motion', sweat: 'Sweat', snr: 'Signal / noise', reuse: 'Washable', budget: 'Budget' },
    predict: { q: 'Before you run it: how many ohms from one electrode to the other on the sweaty arm?', lo: 100, hi: 1e7, unit: 'Ω', value: r => r.raw.model.dcOhm, tol: 0.25 },
    habit: { tip: 'Tip: put the meter on Ω across the two electrodes on the arm first.', done: '✓ You measured the electrodes on the skin first.', star: 'measuring the contact before recording' },
    sim(ts, k) { ts.sweaty = k > 0.5; ts.moving = k > 0.5; return k > 0.5 ? 'mid-workout: sweaty, moving' : 'the start: dry, still'; },
    reset(ts) { ts.sweaty = false; ts.moving = false; },
  },
  wash: {
    target: 'wash', scene: SCENES.wash, budget: M.WASH.budget,
    brief: 'A 30 cm trace from a snap to a sensor pad, on a running top that goes in the machine every week. After <b>30 washes</b> it must still conduct, at no more than <b>3×</b> its starting resistance, for no more than <b>7 credits</b>.',
    groups: [
      { key: 'trace', legend: 'Trace', options: () => opts(M.WASH_TRACES, v => `${v.ohmPerM} Ω/m · ${v.cost}`), note: d => M.WASH_TRACES[d.trace].note },
      { key: 'encap', legend: 'Over it', options: () => opts(M.ENCAPS, v => v.cost ? `+${v.cost}` : 'free') },
      { key: 'stitch', legend: 'Stitch (thread and wire only)', options: () => opts(M.STITCHES, v => v.cost ? `+${v.cost}` : 'free'), note: d => M.WASH_TRACES[d.trace].stitched ? '' : 'Printed: no stitch. This choice does nothing for ink.' },
      { key: 'connector', legend: 'Joint at the snap end', options: () => opts(M.CONNECTORS, v => `+${v.cost}`) },
    ],
    cost: d => M.washModel(d).cost,
    run: d => { const r = M.washChecks(d), m = r.model; return { pass: r.pass, checks: r.checks, nums: `${M.fmtOhm(m.R0)} → ${M.fmtOhm(m.R30)} after 30 washes`, raw: m, chart: washChart(m), log: `${M.WASH_TRACES[d.trace].name}, ${M.ENCAPS[d.encap].name.toLowerCase()}, ${M.CONNECTORS[d.connector].name.toLowerCase()} → ${M.fmtOhm(m.R30)}` }; },
    names: { joint: 'Joint', trace: 'Trace', budget: 'Budget' },
    predict: { q: 'Before you run it: how many ohms will it read after 30 washes?', lo: 1, hi: 1e5, unit: 'Ω', value: r => r.raw.R30, tol: 0.5 },
    habit: { tip: 'Tip: measure the trace end to end (W1 to W2) on Ω before the first wash.', done: '✓ You measured it before washing.', star: 'recording the starting resistance' },
    sim(ts, k) { ts.n = Math.round(k * M.WASH.washes); ts.spin = 0.4; return `${ts.n} washes`; },
    reset(ts) { ts.n = 0; ts.spin = 0; },
  },
  led: {
    target: 'ledm', scene: SCENES.ledm, budget: M.LEDM.budget,
    brief: 'A light sewn into a bag strap. The LED has to be clearly lit (<b>5 mA</b> or more), stay under its <b>20 mA</b> rating, glow for <b>8 hours</b> on one battery, and cost no more than <b>5 credits</b>. The thread is part of the circuit.',
    groups: [
      { key: 'cell', legend: 'Battery', options: () => opts(M.CELLS, v => `${v.v} V · ${v.mAh} mAh · ${v.cost}`), note: d => M.CELLS[d.cell].note },
      { key: 'colour', legend: 'LED colour', options: () => opts(M.LED_COLOURS, v => `needs ${v.vf} V`) },
      { key: 'thread', legend: 'Thread', options: () => opts(M.LED_THREADS, v => `${v.ohmPerM} Ω/m · ${v.cost}/m`) },
      { key: 'len', legend: 'Thread, both traces together', slider: { min: M.LEDM.lenMin, max: M.LEDM.lenMax, step: M.LEDM.lenStep, fmt: v => `${fmt(v)} m` }, note: d => `${M.fmtOhm(M.ledModel(d).rThread)} of thread` },
      { key: 'resistor', legend: 'Resistor', num: true, options: () => M.LEDM.resistors.map(r => [String(r), r ? `${r} Ω` : 'none', '']) },
    ],
    cost: d => M.ledModel(d).cost,
    run: d => { const r = M.ledChecks(d), m = r.model; return { pass: r.pass, checks: r.checks, nums: `${M.fmtOhm(m.rTot)} in the loop · ${M.fmtI(m.I)} · ${Number.isFinite(m.hours) ? fmt(m.hours, 1) + ' h' : '—'}`, raw: m, log: `${M.CELLS[d.cell].name}, ${M.LED_COLOURS[d.colour].name.toLowerCase()}, ${fmt(d.len)} m ${M.LED_THREADS[d.thread].name.split(' ')[0].toLowerCase()}, ${d.resistor} Ω → ${M.fmtI(m.I)}` }; },
    names: { lit: 'Lit', safe: 'LED rating', runtime: 'Runtime', budget: 'Budget' },
    predict: { q: 'Before you run it: how many milliamps will the LED draw?', lo: 0.1, hi: 200, unit: 'mA', value: r => r.raw.I * 1000, tol: 0.25 },
    habit: { tip: 'Tip: open the switch and measure the current through the meter, in series.', done: '✓ You measured the LED’s current in series.', star: 'measuring the current in series' },
    sim(ts) { ts.sw = true; return 'switched on'; },
    reset(ts) { ts.sw = true; },
  },
};
export const ORDER = ['heater', 'break', 'stretch', 'ecg', 'wash', 'led'];
export const MISSIONS = [
  { id: 'practice', n: '00', name: 'Meter practice', sub: 'Eleven things to try with the meter.' },
  { id: 'heater', n: '01', name: 'Heated glove panel', sub: 'About 40 °C from a 5 V bank, for 3 hours.' },
  { id: 'break', n: '02', name: 'Find the break', sub: 'A sensor stopped working. Continuity.' },
  { id: 'stretch', n: '03', name: 'A stretch sensor you can read', sub: 'Make the signal move enough.' },
  { id: 'ecg', n: '04', name: 'Electrodes on a sweaty arm', sub: 'A clean heartbeat, moving.' },
  { id: 'wash', n: '05', name: 'Thirty washes', sub: 'A trace that survives the machine.' },
  { id: 'led', n: '06', name: 'An LED sewn in thread', sub: 'Light it, and keep it lit.' },
  { id: 'scale', n: '··', name: 'Ohms to megohms', sub: 'Magnitude rounds, between missions.' },
];
// a mission opens when the one before it has passed, or after three tries at it (failing teaches; it doesn't block)
export function unlocked(id, st = store) {
  if (id === 'practice' || id === 'heater') return true;
  if (id === 'scale') return (st.m.heater?.attempts.length || 0) > 0;
  const i = ORDER.indexOf(id), prev = st.m[ORDER[i - 1]];
  return !!prev && (prev.stars > 0 || prev.attempts.length >= 3);
}

// ---------------------------------------------------------------------------------------------
// page state
// ---------------------------------------------------------------------------------------------
const $ = s => document.querySelector(s);
const state = { mission: 'practice', target: 'bank', ts: {}, run: null, habit: {}, prediction: null, twist: null, breakReads: new Set(), seen: {} };
for (const id of PRACTICE) state.ts[id] = TARGETS[id].init();
state.ts.heater = TARGETS.heater.init();
for (const id of Object.keys(SCENES)) state.ts[id] = SCENES[id].init();
for (const [id, D] of Object.entries(DESIGNS)) if (mrec(id).design) Object.assign(state.ts[D.target].design, mrec(id).design);
state.ts.break.fault = M.newFault(store.breakSeed);
const targetOf = id => TARGETS[id] || SCENES[id];

const rig = createRig($('[data-rig]'), {
  hintFor: id => HINTS[id],
  onRead: (x, evs) => onRead(x, evs),
  onAct: () => {},
  onTargetControl: id => { if (state.mission === 'heater' && (id === 'snap' || id === 'bankpow')) stopRun(false); },
});

function onRead(x) {
  if (!x?.reading) return;
  const ex = x.explain, from = MISSIONS.find(m => m.id === state.mission)?.name || 'Bench';
  if (ex) {
    if (learn(ex.id, from)) flash(`New in your journal: ${LINES[ex.id]}`);
    if (MISTAKES.has(ex.id) && !state.seen[ex.id]) { state.seen[ex.id] = 1; concept(ex.id, false); }
    if (ex.id === 'current-series' && !state.seen.series) { state.seen.series = 1; concept('current-parallel', true); if (state.twist?.id?.startsWith('current') || state.twist?.id === 'fuse-blows') concept(state.twist.id, true); }
  }
  const ctx = { ...x, meter: rig.S.meter, ts: state.ts[state.target] };
  const hs = new Set([x.hits.red?.node, x.hits.black?.node]), mode = rig.S.meter.mode, ts = ctx.ts;
  const ohms = mode === 'ohm' && x.reading.ohms != null; // a reading counts once the probes are put down: a sample taken mid-drag is not one
  if (state.mission === 'practice') {
    let changed = false;
    for (const t of TASKS) if (!store.tasks[t.id] && (t.where === 'any' || t.where === state.target) && t.done(ctx)) { store.tasks[t.id] = Date.now(); changed = true; }
    if (changed) { save(); renderTasks(); renderMap(); }
    return;
  }
  const h = state.habit, before = JSON.stringify(h);
  if (state.mission === 'heater' && ohms && hs.has('P+') && hs.has('P-') && !ts.on) h.done = true;
  if (state.mission === 'stretch' && ohms && hs.has('S1') && hs.has('OUT') && !ts.jumper) { if (ts.eps === 0) h.r0 = true; if (ts.eps >= 0.299) h.r30 = true; h.done = !!(h.r0 && h.r30); }
  if (state.mission === 'ecg' && ohms && hs.has('E1') && hs.has('E2')) h.done = true;
  if (state.mission === 'wash' && ohms && hs.has('W1') && hs.has('W2') && ts.n === 0) h.done = true;
  if (state.mission === 'led' && ex?.id === 'current-series' && Math.abs(x.reading.amps || 0) > 1e-4) h.done = true;
  if (state.mission === 'break') {
    if ((mode === 'beep' || mode === 'ohm') && x.hits.red && x.hits.black && x.hits.red.node !== 'TIPS' && !rig.S.probes.red.drag && !rig.S.probes.black.drag) {
      const k = q => q.pad || `${q.surf}@${Math.round(q.s * 20)}`;
      const key = [k(x.hits.red), k(x.hits.black)].sort().join('|');
      if (!state.breakReads.has(key)) { state.breakReads.add(key); renderBreakCount(); }
    }
    if (state.twist?.id === 'powered-ohm' && !state.seen.twistDone && (mode === 'ohm' || mode === 'beep') && x.hits.red && x.hits.black) {
      state.seen.twistDone = 1; concept('powered-ohm', !ts.ctrlOn);
    }
  }
  if (JSON.stringify(h) !== before) renderRunPanel(true);
}

// ---------------------------------------------------------------------------------------------
// the mission map and the practice panel
// ---------------------------------------------------------------------------------------------
function mapState(m) {
  if (m.id === 'practice') return `${Object.keys(store.tasks).length} of ${TASKS.length}`;
  if (m.id === 'scale') return store.scale.played ? `${store.scale.played} rounds` : 'open';
  const r = store.m[m.id];
  if (r?.stars) return '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars);
  return r?.attempts.length ? `${r.attempts.length} tried` : 'open';
}
function renderMap() {
  $('[data-map]').innerHTML = MISSIONS.map(m => {
    const open = unlocked(m.id) || state.mission === m.id;
    return `<li><button type="button" class="sb-mission${state.mission === m.id ? ' is-on' : ''}" data-go="${m.id}" ${open ? '' : 'disabled'} aria-pressed="${state.mission === m.id}"><span class="sb-mission__n">${m.n}</span><span class="sb-mission__name">${m.name}</span><span class="sb-mission__sub">${m.sub}</span><span class="sb-mission__state">${open ? mapState(m) : '🔒<span class="sr"> locked: pass the mission before it</span>'}</span></button></li>`;
  }).join('');
  $('[data-map]').querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
}
function renderTasks() {
  const el = $('[data-tasks]');
  const mine = TASKS.filter(t => t.where === 'any' || t.where === state.target);
  const next = mine.find(t => !store.tasks[t.id]);
  el.innerHTML = `<ol class="sb-tasks">${mine.map(t => `<li class="${store.tasks[t.id] ? 'is-done' : t === next ? 'is-next' : ''}" data-task="${t.id}"><span class="sb-tick" aria-hidden="true">${store.tasks[t.id] ? '✓' : t === next ? '→' : '·'}</span>${t.text}${store.tasks[t.id] ? '<span class="sr"> (done)</span>' : ''}</li>`).join('')}</ol>`;
}
function renderTargetTabs() {
  $('[data-ttabs]').innerHTML = PRACTICE.map(id => `<button type="button" class="sb-chip" role="tab" data-target="${id}" aria-selected="${state.target === id}">${TARGETS[id].name}</button>`).join('');
  $('[data-ttabs]').querySelectorAll('[data-target]').forEach(b => b.addEventListener('click', () => { state.target = b.dataset.target; rig.setTarget(TARGETS[state.target], state.ts[state.target]); renderTargetTabs(); renderTasks(); }));
}

// ---------------------------------------------------------------------------------------------
// design missions: the panel, the run, the result
// ---------------------------------------------------------------------------------------------
const Dm = () => DESIGNS[state.mission];
const D = () => state.ts[Dm().target].design;
function renderBrief() {
  const tw = state.twist;
  $('[data-brief]').innerHTML = `<span class="sx-eyebrow">The brief</span><p>${state.mission === 'break' ? BREAK_BRIEF() : Dm().brief}</p>${tw ? `<p class="sb-twist" data-twist="${tw.id}"><b>Comes back:</b> ${tw.text}</p>` : ''}`;
}
function renderDesign() {
  const d = D(), dm = Dm();
  $('[data-design]').innerHTML = dm.groups.map(g => {
    const note = g.note ? `<p class="sb-group__note" data-note="${g.key}">${g.note(d)}</p>` : '';
    if (g.slider) return `<fieldset class="sb-group"><legend>${g.legend}</legend><div class="sb-slider"><input type="range" min="${g.slider.min}" max="${g.slider.max}" step="${g.slider.step}" value="${d[g.key]}" data-slider="${g.key}" aria-label="${g.legend}"><output data-out="${g.key}">${g.slider.fmt(d[g.key])}</output></div>${note}</fieldset>`;
    return `<fieldset class="sb-group"><legend>${g.legend}</legend><div class="sb-opts">${g.options().map(([v, label, sub]) => `<button type="button" class="sb-opt" data-key="${g.key}" data-val="${v}" aria-pressed="${String(d[g.key]) === String(v)}"><span class="sb-opt__name">${label}</span>${sub ? `<span class="sb-opt__sub">${sub}</span>` : ''}</button>`).join('')}</div>${note}</fieldset>`;
  }).join('') + `<p class="sb-cost" data-cost>Cost so far: ${fmt(dm.cost(d), 1)} of ${dm.budget} credits</p>`;
  $('[data-design]').querySelectorAll('[data-key]').forEach(b => b.addEventListener('click', () => { const g = dm.groups.find(q => q.key === b.dataset.key); setDesign(b.dataset.key, g.num ? +b.dataset.val : b.dataset.val); }));
  $('[data-design]').querySelectorAll('[data-slider]').forEach(inp => inp.addEventListener('input', () => setDesign(inp.dataset.slider, +inp.value, true)));
}
function setDesign(key, val, soft) {
  const dm = Dm(); D()[key] = val; mrec(state.mission).design = { ...D() }; save();
  stopRun(true); state.habit = {}; state.prediction = null;
  if (soft) {
    const g = dm.groups.find(q => q.key === key); $(`[data-out="${key}"]`).textContent = g.slider.fmt(val);
    for (const q of dm.groups) if (q.note) { const n = $(`[data-note="${q.key}"]`); if (n) n.textContent = q.note(D()); }
    $('[data-cost]').textContent = `Cost so far: ${fmt(dm.cost(D()), 1)} of ${dm.budget} credits`;
  } else renderDesign();
  renderRunPanel(); rig.refreshControls(); rig.kick(true);
}
const predOf = (p, v) => Math.pow(10, Math.log10(p.lo) + (Math.log10(p.hi) - Math.log10(p.lo)) * v);
const predPos = (p, x) => (Math.log10(x) - Math.log10(p.lo)) / (Math.log10(p.hi) - Math.log10(p.lo));
const fmtPred = (p, x) => p.unit === 'Ω' ? M.fmtOhm(x) : `${fmt(x)} ${p.unit}`;
function renderRunPanel(habitOnly) {
  const el = $('[data-runpanel]'), dm = Dm(), p = dm.predict;
  const note = state.habit.done ? dm.habit.done : dm.habit.tip;
  if (habitOnly) { const n = el.querySelector('[data-habit]'); if (n) n.textContent = note; return; }
  const pv = state.prediction == null ? 0.5 : predPos(p, state.prediction);
  el.innerHTML = `
    <div class="sb-predict"><label for="sb-pred">${p.q}</label>
      <div class="sb-slider"><input id="sb-pred" type="range" min="0" max="1" step="0.005" value="${pv.toFixed(3)}" data-pred><output data-predout>${state.prediction == null ? 'not yet' : fmtPred(p, state.prediction)}</output></div>
      <p class="sb-group__note" data-habit>${note}</p></div>
    <div class="sb-row"><button type="button" class="sb-btn sb-btn--go" data-run>Run the bench test</button><span class="sb-row__note" data-runnote></span></div>
    <div class="sb-result" data-result aria-live="polite"></div>
    <div class="sb-attempts" data-attempts></div>`;
  const pred = el.querySelector('[data-pred]');
  pred.addEventListener('input', () => { state.prediction = predOf(p, +pred.value); el.querySelector('[data-predout]').textContent = fmtPred(p, state.prediction); });
  el.querySelector('[data-run]').addEventListener('click', startRun);
  renderAttempts();
}
function renderAttempts() {
  const a = mrec(state.mission).attempts.slice(-6).reverse(), el = $('[data-attempts]'); if (!el) return;
  el.innerHTML = a.length ? `<h4>Your runs</h4><ol class="sb-log">${a.map(x => `<li class="${x.pass ? 'is-pass' : ''}"><span>${x.pass ? '✓' : '✕'}</span> ${x.log}${x.fail ? ` · ${x.fail}` : ''}</li>`).join('')}</ol>` : '';
}

let clock = 0;
const REAL_SECONDS = 5;
function startRun() {
  const dm = Dm(), ts = state.ts[dm.target];
  stopRun(true);
  const res = dm.run(D());
  state.run = { res, t0: performance.now(), predicted: state.prediction, measured: !!state.habit.done, live: true };
  ts.running = true;
  $('[data-result]').innerHTML = `<p class="sb-running">Running it on the bench…</p>`;
  const tick = now => {
    const k = Math.min(1, (now - state.run.t0) / 1000 / REAL_SECONDS);
    $('[data-runnote]').textContent = dm.sim(ts, k, res);
    rig.refreshControls(); rig.kick(k >= 1); // the last frame samples at once, so the meter shows the end state
    if (k < 1) clock = requestAnimationFrame(tick); else finishRun();
  };
  clock = requestAnimationFrame(tick);
}
function stopRun(reset) {
  cancelAnimationFrame(clock); clock = 0;
  if (state.run) state.run.live = false;
  const dm = Dm(); if (!dm) return;
  const ts = state.ts[dm.target]; ts.running = false;
  if (reset) { dm.reset(ts); rig.refreshControls?.(); }
}
export function stars({ pass, measured, predicted, value, tol }) {
  if (!pass) return 0;
  let s = 1; if (measured) s++; if (predicted != null && Number.isFinite(value) && value > 0 && Math.abs(predicted - value) / value <= tol) s++;
  return s;
}
function finishRun() {
  const dm = Dm(), { res, predicted, measured } = state.run, rec = mrec(state.mission);
  state.run.live = false; clock = 0; state.ts[dm.target].running = false;
  store.runs += 1;
  for (const c of res.checks) { if (!c.pass) { concept(c.concept, false); learn(c.concept, MISSIONS.find(m => m.id === state.mission).name); } else if (store.concepts[c.concept]?.wrong) concept(c.concept, true); }
  const value = dm.predict.value(res);
  const st = stars({ pass: res.pass, measured, predicted, value, tol: dm.predict.tol });
  const firstFail = res.checks.find(c => !c.pass);
  rec.attempts.push({ d: { ...D() }, pass: res.pass, stars: st, fail: firstFail ? firstFail.id : null, log: res.log, at: Date.now() });
  if (st > rec.stars) rec.stars = st;
  save(); renderMap(); renderAttempts(); renderJournal();
  const near = predicted != null && Number.isFinite(value) && value > 0 && Math.abs(predicted - value) / value <= dm.predict.tol;
  const predLine = predicted == null ? 'No prediction this time.' : `You predicted ${fmtPred(dm.predict, predicted)}; it was ${Number.isFinite(value) ? fmtPred(dm.predict, value) : 'open'}${near ? ` (within ${Math.round(dm.predict.tol * 100)} %: ★)` : ''}.`;
  $('[data-result]').innerHTML = `
    <div class="sb-verdict ${res.pass ? 'is-pass' : 'is-fail'}"><span class="sb-verdict__mark">${res.pass ? '✓ Passed' : '✕ Not yet'}</span><span class="sb-verdict__nums">${res.nums}</span></div>
    ${res.chart || ''}
    <ul class="sb-checks">${res.checks.map(c => `<li class="${c.pass ? 'is-pass' : 'is-fail'}" data-check="${c.id}"><span class="sb-checks__mark">${c.pass ? '✓' : '✕'}</span><span class="sb-checks__name">${dm.names[c.id] || c.id}</span><span class="sb-checks__val">${c.value}</span><span class="sb-checks__why">${c.why}${c.link ? ` <a href="${c.link}">More →</a>` : ''}</span></li>`).join('')}</ul>
    <p class="sb-group__note">${predLine} ${res.pass ? `${'★'.repeat(st)}${'☆'.repeat(3 - st)}: ★ for passing${measured ? `, ★ for ${dm.habit.star}` : `, another for ${dm.habit.star}`}${near ? ', ★ for the prediction' : `, another for predicting within ${Math.round(dm.predict.tol * 100)} %`}.` : 'Change one thing and run it again. Nothing is lost by failing.'}</p>`;
  if (res.pass) maybeUnlockFlash();
}
function maybeUnlockFlash() { const i = ORDER.indexOf(state.mission), next = ORDER[i + 1]; if (next) flash(`Mission ${MISSIONS.find(m => m.id === next).n} is open: ${MISSIONS.find(m => m.id === next).name}.`); }

// small result charts, drawn from the model (no external library)
function chartSVG({ xs, series, xLabel, yLabel, yLog, xFmt, yFmt }) {
  const W = 560, H = 210, L = 64, R = 14, T = 14, B = 40;
  const all = series.flatMap(s => s.ys.filter(Number.isFinite));
  let lo = Math.min(...all), hi = Math.max(...all);
  if (yLog) { lo = Math.pow(10, Math.floor(Math.log10(lo))); hi = Math.pow(10, Math.ceil(Math.log10(hi))); } else { const pad = (hi - lo) * 0.1 || 0.1; lo -= pad; hi += pad; }
  const fx = x => L + (W - L - R) * (x - xs[0]) / (xs[xs.length - 1] - xs[0]);
  const fy = y => yLog ? H - B - (H - T - B) * (Math.log10(y) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)) : H - B - (H - T - B) * (y - lo) / (hi - lo);
  let s = `<line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" stroke="${C.line}"/><line x1="${L}" y1="${T}" x2="${L}" y2="${H - B}" stroke="${C.line}"/>`;
  s += `<text x="${(L + W - R) / 2}" y="${H - 6}" fill="${C.dim}" font-size="15" text-anchor="middle" font-family="var(--type-mono, monospace)">${xLabel}</text>`;
  s += `<text x="${L - 6}" y="${T + 12}" fill="${C.dim}" font-size="15" text-anchor="end" font-family="var(--type-mono, monospace)">${yFmt(hi)}</text><text x="${L - 6}" y="${H - B}" fill="${C.dim}" font-size="15" text-anchor="end" font-family="var(--type-mono, monospace)">${yFmt(lo)}</text>`;
  s += `<text x="${L}" y="${H - B + 18}" fill="${C.dim}" font-size="15" text-anchor="middle" font-family="var(--type-mono, monospace)">${xFmt(xs[0])}</text><text x="${W - R}" y="${H - B + 18}" fill="${C.dim}" font-size="15" text-anchor="end" font-family="var(--type-mono, monospace)">${xFmt(xs[xs.length - 1])}</text>`;
  for (const se of series) {
    const pts = xs.map((x, i) => [x, se.ys[i]]).filter(([, y]) => Number.isFinite(y));
    if (pts.length) s += `<path d="M${pts.map(([x, y]) => `${fx(x).toFixed(1)},${fy(y).toFixed(1)}`).join('L')}" fill="none" stroke="${se.color}" stroke-width="2"${se.dash ? ` stroke-dasharray="${se.dash}"` : ''}/>`;
    if (se.label && pts.length) { const [x, y] = pts[Math.floor(pts.length * 0.6)]; s += `<text x="${fx(x) + 6}" y="${fy(y) - 8}" fill="${C.ink2}" font-size="15" font-family="var(--type-mono, monospace)">${se.label}</text>`; }
  }
  return `<figure class="sb-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${yLabel} against ${xLabel}">${s}</svg><figcaption>${yLabel}</figcaption></figure>`;
}
function stretchChart(m) {
  const xs = Array.from({ length: 31 }, (_, i) => i / 100);
  const vOf = R => { const rd = m.V(0) * m.R0 / (M.STRETCH.vs - m.V(0)); return M.STRETCH.vs * rd / (R + rd); };
  return chartSVG({ xs, xLabel: 'stretch', yLabel: 'Divider output (V): stretching (solid) and letting go (dashed)', xFmt: x => `${Math.round(x * 100)} %`, yFmt: y => `${y.toFixed(2)} V`,
    series: [{ ys: xs.map(e => m.V(e)), color: C.petrol, label: 'stretching' }, { ys: xs.map(e => vOf(m.Ru(e))), color: C.plum, dash: '6 4', label: '' }] });
}
function washChart(m) {
  const xs = Array.from({ length: 31 }, (_, i) => i);
  return chartSVG({ xs, xLabel: 'washes', yLabel: `End-to-end resistance (log scale)${Number.isFinite(m.openAt) ? `: opens at wash ${m.openAt}` : ''}`, yLog: true, xFmt: x => `${x}`, yFmt: y => M.fmtOhm(y),
    series: [{ ys: xs.map(n => m.R(n)), color: C.petrol }, { ys: xs.map(() => m.R0 * M.WASH.growthMax), color: C.dim, dash: '3 4', label: '3× the start' }] });
}

// ---------------------------------------------------------------------------------------------
// 02 find the break
// ---------------------------------------------------------------------------------------------
const BREAK_BRIEF = () => `A sensor sleeve stopped working: ${Number.isFinite(M.sleeveFromController(state.ts.break.fault)) ? 'the controller reads its sensor as far too high' : 'the controller reads nothing at all (OL)'}. Somewhere between the controller and the sensor, one thing has failed: a <b>clean break</b>, a <b>crack</b> or a <b>loose contact</b>. Find it with the meter, then mark it. Fewer readings is better: about <b>${M.BREAK.par}</b> is good.`;
const SITE_LABEL = id => M.SNAP_HALVES[id] ? `Snap ${id}` : `Trace ${id[0].toUpperCase()}, stretch ${id[1]} (${id[1] === '1' ? 'cuff side' : id[1] === '2' ? 'middle' : 'sensor side'})`;
function renderBreakPanel() {
  $('[data-break]').innerHTML = `
    <p class="sb-group__note" data-breakcount></p>
    <div class="sb-row sb-row--mark"><label>Where <select data-mark-site>${M.BREAK_SITES.map(s => `<option value="${s}">${SITE_LABEL(s)}</option>`).join('')}</select></label>
      <label>What <select data-mark-kind>${Object.entries(M.BREAK_KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <button type="button" class="sb-btn sb-btn--go" data-mark>Mark the fault</button></div>
    <div class="sb-result" data-breakresult aria-live="polite"></div>
    <div class="sb-attempts" data-attempts></div>`;
  $('[data-mark]').addEventListener('click', markFault);
  renderBreakCount(); renderAttempts();
}
function renderBreakCount() { const el = $('[data-breakcount]'); if (el) el.textContent = `Readings so far: ${state.breakReads.size} (on ♪ or Ω, both probes on the sleeve).`; }
function markFault() {
  const ts = state.ts.break, mark = { site: $('[data-mark-site]').value, kind: $('[data-mark-kind]').value };
  const j = M.judgeMark(ts.fault, mark), rec = mrec('break');
  const firstMark = !state.seen.marked; state.seen.marked = 1;
  const kindConcept = { cut: 'open', crack: 'crack-reading', loose: 'loose-contact' }[ts.fault.kind];
  if (!j.siteOK) { concept('break-halve', false); learn('break-halve', 'Find the break'); }
  if (j.siteOK) concept(kindConcept, j.kindOK); else if (mark.kind !== ts.fault.kind) concept(kindConcept, false);
  const reads = state.breakReads.size;
  let st = 0;
  if (j.siteOK) { st = 1 + (j.kindOK && firstMark ? 1 : j.kindOK && !state.seen.wrongKind ? 1 : 0) + (reads <= M.BREAK.par ? 1 : 0); if (!j.kindOK) state.seen.wrongKind = 1; }
  if (j.siteOK) { store.runs += 1; ts.reveal = true; rig.kick(true); }
  rec.attempts.push({ pass: j.siteOK, stars: st, log: `${SITE_LABEL(mark.site)}, ${M.BREAK_KINDS[mark.kind].toLowerCase()} after ${reads} readings`, fail: j.siteOK ? (j.kindOK ? null : 'kind') : 'place', at: Date.now() });
  if (st > rec.stars) rec.stars = st;
  save(); renderMap(); renderAttempts(); renderJournal();
  $('[data-breakresult]').innerHTML = `<div class="sb-verdict ${j.kindOK ? 'is-pass' : 'is-fail'}"><span class="sb-verdict__mark">${j.kindOK ? '✓ Found it' : j.siteOK ? '½ Right place' : '✕ Not there'}</span><span class="sb-verdict__nums">${reads} readings · par ${M.BREAK.par}</span></div>
    <p class="sb-checks__why">${j.why}</p>
    ${j.siteOK ? `<p class="sb-group__note">${'★'.repeat(st)}${'☆'.repeat(3 - st)}: ★ for finding it, ★ for the right diagnosis first time, ★ for ${M.BREAK.par} readings or fewer.</p><button type="button" class="sb-btn" data-newsleeve>Try another sleeve</button>` : ''}`;
  if (j.siteOK) { $('[data-newsleeve]').addEventListener('click', () => newSleeve()); if (j.kindOK) maybeUnlockFlash(); }
}
function newSleeve() {
  store.breakSeed = (store.breakSeed || 1) + 1; save();
  const ts = state.ts.break; ts.fault = M.newFault(store.breakSeed); ts.reveal = false;
  state.breakReads = new Set(); state.seen.marked = 0; state.seen.wrongKind = 0; state.seen.twistDone = 0;
  enterTwist('break'); renderBrief(); renderBreakPanel(); rig.setTarget(SCENES.break, ts);
}

// ---------------------------------------------------------------------------------------------
// ·· ohms to megohms
// ---------------------------------------------------------------------------------------------
const scale = { round: null, i: 0, score: 0, picked: [] };
function renderScale() {
  const el = $('[data-scalegame]'), best = store.scale.best;
  el.innerHTML = `<p class="sb-group__note">Three quick rounds. Get a feel for how big things are before you build with them.</p>
    <div class="sb-row" role="tablist" aria-label="Rounds">${[['estimate', 'Estimate'], ['ladder', 'Put in order'], ['convert', 'Convert units']].map(([k, n]) => `<button type="button" class="sb-chip" role="tab" data-round="${k}" aria-selected="${scale.round === k}">${n}${best[k] != null ? ` · best ${best[k]}` : ''}</button>`).join('')}</div>
    <div class="sb-scale" data-scalebody></div>`;
  el.querySelectorAll('[data-round]').forEach(b => b.addEventListener('click', () => startRound(b.dataset.round)));
  if (scale.round) renderRound();
}
function startRound(k) { scale.round = k; scale.i = 0; scale.score = 0; scale.picked = []; scale.seed = Date.now() % 100000; scale.items = k === 'ladder' ? M.ladderRound(scale.seed) : k === 'convert' ? M.convertRound(scale.seed) : M.ESTIMATES.slice(); renderScale(); }
function endRound(text) {
  const k = scale.round, max = k === 'estimate' ? scale.items.length * 2 : k === 'convert' ? scale.items.length : 1;
  store.scale.played += 1; store.scale.best[k] = Math.max(store.scale.best[k] ?? 0, scale.score); store.runs += 1;
  if (scale.score < max * 0.6) { concept('magnitude', false); learn('magnitude', 'Ohms to megohms'); } else if (store.concepts.magnitude?.wrong) concept('magnitude', true);
  save(); renderMap(); renderJournal();
  $('[data-scalebody]').innerHTML = `<div class="sb-verdict ${scale.score >= max * 0.6 ? 'is-pass' : 'is-fail'}"><span class="sb-verdict__mark">${scale.score} of ${max}</span><span class="sb-verdict__nums">${text}</span></div><button type="button" class="sb-btn" data-again>Play again</button>`;
  $('[data-again]').addEventListener('click', () => startRound(k));
}
function renderRound() {
  const body = $('[data-scalebody]'), k = scale.round;
  if (k === 'estimate') {
    const q = scale.items[scale.i]; if (!q) return endRound('2 points spot on (within 25 %), 1 within a factor of 2.');
    // the answer sits 15–35 % or 65–85 % along the four-decade track, never near the middle, so the slider as it opens
    // is always at least ×4 off (an untouched slider would otherwise score)
    const f = ((scale.seed + scale.i * 7) % 10) / 9, pos = (scale.seed + scale.i) % 2 ? 0.15 + 0.2 * f : 0.65 + 0.2 * f;
    const lo = q.a / Math.pow(10, 4 * pos), hi = lo * 1e4;
    const val = v => Math.pow(10, Math.log10(lo) + 4 * v), show = x => q.unit === 'Ω' ? M.fmtOhm(x) : `${fmt(x)} ${q.unit}`;
    body.innerHTML = `<p class="sb-q">${scale.i + 1} of ${scale.items.length}. ${q.q}</p><div class="sb-slider"><input type="range" min="0" max="1" step="0.002" value="0.5" data-est aria-label="Your estimate"><output data-estout>${show(val(0.5))}</output></div><button type="button" class="sb-btn sb-btn--go" data-estgo>That’s my answer</button><p class="sb-group__note" data-estwhy></p>`;
    const inp = body.querySelector('[data-est]'); inp.addEventListener('input', () => { body.querySelector('[data-estout]').textContent = show(val(+inp.value)); });
    body.querySelector('[data-estgo]').addEventListener('click', e => {
      const g = val(+inp.value), sc = M.scoreEstimate(q.a, g); scale.score += sc;
      body.querySelector('[data-estwhy]').textContent = `${sc === 2 ? 'Spot on.' : sc === 1 ? 'The right order.' : 'Off by more than a factor of 2.'} ${q.why}`;
      e.target.textContent = 'Next'; e.target.replaceWith(e.target.cloneNode(true)); body.querySelector('[data-estgo]').addEventListener('click', () => { scale.i++; renderRound(); });
    });
  } else if (k === 'ladder') {
    const left = scale.items.filter(([n]) => !scale.picked.includes(n));
    body.innerHTML = `<p class="sb-q">Tap them from the smallest resistance to the largest.</p><ol class="sb-ladder">${scale.picked.map(n => `<li>${n}</li>`).join('')}</ol><div class="sb-opts">${left.map(([n]) => `<button type="button" class="sb-opt" data-rung="${n}"><span class="sb-opt__name">${n}</span></button>`).join('')}</div>`;
    body.querySelectorAll('[data-rung]').forEach(b => b.addEventListener('click', () => { scale.picked.push(b.dataset.rung); if (scale.picked.length === scale.items.length) { const ok = M.ladderCorrect(scale.items, scale.picked); scale.score = ok ? 1 : 0; endRound(`The order: ${scale.items.slice().sort((a, b) => a[1] - b[1]).map(([n, v]) => `${n} (${M.fmtOhm(v)})`).join(' < ')}.`); } else renderRound(); }));
  } else {
    const q = scale.items[scale.i]; if (!q) return endRound('Milli is a thousandth, kilo a thousand, mega a million.');
    body.innerHTML = `<p class="sb-q">${scale.i + 1} of ${scale.items.length}. ${q.q}</p><div class="sb-opts">${q.opts.map(o => `<button type="button" class="sb-opt" data-conv="${o}"><span class="sb-opt__name">${o} ${q.unit}</span></button>`).join('')}</div><p class="sb-group__note" data-convwhy></p>`;
    body.querySelectorAll('[data-conv]').forEach(b => b.addEventListener('click', () => { const ok = +b.dataset.conv === q.right; if (ok) scale.score++; body.querySelector('[data-convwhy]').textContent = ok ? 'Right.' : `It’s ${q.right} ${q.unit}.`; body.querySelectorAll('[data-conv]').forEach(x => { x.disabled = true; }); setTimeout(() => { scale.i++; renderRound(); }, 900); }));
  }
}

// ---------------------------------------------------------------------------------------------
// the journal
// ---------------------------------------------------------------------------------------------
function renderJournal() {
  const el = $('[data-journal]'); if (!el) return;
  const due = Object.entries(store.concepts).filter(([, r]) => r.wrong > 0).sort((a, b) => a[1].due - b[1].due);
  el.innerHTML = `${store.journal.length ? `<ol class="sb-journal">${store.journal.map(j => `<li><span class="sb-journal__from">${j.from}</span>${j.text}</li>`).join('')}</ol>` : '<p class="sb-group__note">Empty so far. It fills as you find things out on the bench.</p>'}
    ${due.length ? `<h4>Coming back in later missions</h4><ul class="sb-due">${due.map(([id, r]) => `<li>${LINES[id] || id} <span class="sb-due__when">${r.due <= store.runs ? 'next mission' : `in ${r.due - store.runs} mission${r.due - store.runs === 1 ? '' : 's'}`}</span></li>`).join('')}</ul>` : ''}`;
}
let flashT = 0;
function flash(text) { const el = $('[data-flash]'); el.textContent = text; el.hidden = false; clearTimeout(flashT); flashT = setTimeout(() => { el.hidden = true; }, 4200); }

// ---------------------------------------------------------------------------------------------
// switching missions; a concept that's due comes back as a twist
// ---------------------------------------------------------------------------------------------
function enterTwist(id) {
  const due = P.dueConcepts(store.concepts, store.runs);
  state.twist = M.twistFor(id, due);
  const tw = state.twist; if (!tw) return;
  if (id === 'break' && tw.id === 'powered-ohm') state.ts.break.ctrlOn = true;
  if (id === 'ecg' && tw.id === 'sweat-bridge') { state.ts.ecg.design.lead = 'bare'; }
  if (id === 'wash' && tw.id === 'joint-solder') { state.ts.wash.design.connector = 'solder'; }
}
function go(id) {
  stopRun(true);
  state.mission = id; state.habit = {}; state.prediction = null; state.seen = {};
  const design = !!DESIGNS[id], br = id === 'break', sc = id === 'scale';
  $('[data-practice]').hidden = id !== 'practice'; $('[data-mission]').hidden = !(design || br); $('[data-designwrap]').hidden = !design;
  $('[data-runwrap]').hidden = !design; $('[data-break]').hidden = !br; $('[data-scalegame]').hidden = !sc; $('[data-rig]').hidden = sc;
  $('[data-title]').textContent = MISSIONS.find(m => m.id === id).name;
  if (design) {
    state.target = DESIGNS[id].target; enterTwist(id);
    rig.setTarget(targetOf(state.target), state.ts[state.target]); renderBrief(); renderDesign(); renderRunPanel();
  } else if (br) {
    state.target = 'break'; state.breakReads = new Set(); state.ts.break.ctrlOn = false; enterTwist('break');
    rig.setTarget(SCENES.break, state.ts.break); renderBrief(); renderBreakPanel();
  } else if (sc) { renderScale(); }
  else { if (!PRACTICE.includes(state.target)) state.target = 'bank'; rig.setTarget(TARGETS[state.target], state.ts[state.target]); renderTargetTabs(); renderTasks(); }
  renderMap();
}
$('[data-reset]').addEventListener('click', () => { if (!confirm('Clear your bench progress and journal?')) return; store = fresh(); save(); renderJournal(); go('practice'); });

const want = new URLSearchParams(location.search).get('m');
go(MISSIONS.some(m => m.id === want) ? want : 'practice');
renderJournal();

window.__bench = { rig, state, scale, store: () => store, P, M, TARGETS, SCENES, DESIGNS, go, startRun, stars, unlocked, heaterChecks: P.heaterChecks, newSleeve };
