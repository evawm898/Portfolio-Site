// smart-textiles-bench-physics.js — the physics behind The Bench (/smart-textiles-bench.html), a game for
// Field Notes No. 09. PURE: no DOM, so tools/smart-textiles/verify-bench.mjs imports it in Node and checks every
// formula here against its own restatement (the study page's V20 discipline).
//
// Every number lives in one table below and is listed, with its source and status, in
// docs/smart-textiles-bench-design.md §4 (the "Eva to verify" list is §8). Numbers marked MODEL are the
// bench's own choices, chosen to sit inside the sourced range; they are not measurements.
//
// THREE PARTS
//   1. a nodal circuit solver (resistors, sources with internal resistance, an LED as a two-state drop)
//   2. a 6000-count autoranging multimeter: modes, jacks, ranges, leads, contact pressure, fuse, OL
//   3. the heated glove panel: yarn, layout, length, insulation, joint -> R, I, P, T, runtime, pass / fail

// ---------------------------------------------------------------------------------------------
// 1. CIRCUITS
// ---------------------------------------------------------------------------------------------
// A circuit is { nodes: [id...], parts: [...] }. Parts:
//   { kind: 'R', a, b, ohm }                      a resistor
//   { kind: 'V', p, n, volts, ohm }               a source with internal resistance (Norton-converted)
//   { kind: 'LED', a, b, vf, ohm }                anode a, cathode b; conducts only forward, past vf
// Every connected piece of the circuit gets its own reference node at 0 V. Two nodes in different pieces have no
// path between them: thevenin() says so (rth = Infinity) and the meter reads OL. (An earlier version leaked every
// node to ground through 1e-12 S instead, which skewed a 2.2 MΩ reading by 5 Ω.)
function solveLinear(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c]; if (Math.abs(d) < 1e-300) continue;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / d; if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}

// Node voltages. inject: [{ node, amps }] extra current sources (into the node). zeroSources: kill every V
// (keep its resistance), for a Thevenin resistance. ledOn: a Set of LED indices assumed conducting.
function nodal(circ, { inject = [], zeroSources = false, ledOn = new Set() } = {}) {
  const ids = circ.nodes, ix = new Map(ids.map((id, i) => [id, i])), n = ids.length;
  const G = Array.from({ length: n }, () => new Array(n).fill(0)), I = new Array(n).fill(0);
  const root = ids.map((_, i) => i), find = i => root[i] === i ? i : (root[i] = find(root[i]));
  const stamp = (a, b, g) => { const i = ix.get(a), j = ix.get(b); G[i][i] += g; G[j][j] += g; G[i][j] -= g; G[j][i] -= g; root[find(i)] = find(j); };
  const src = (a, amps) => { I[ix.get(a)] += amps; };
  circ.parts.forEach((p, k) => {
    if (p.kind === 'R') stamp(p.a, p.b, 1 / Math.max(p.ohm, 1e-9));
    else if (p.kind === 'V') { const g = 1 / Math.max(p.ohm, 1e-9); stamp(p.p, p.n, g); if (!zeroSources) { src(p.p, p.volts * g); src(p.n, -p.volts * g); } }
    else if (p.kind === 'LED' && ledOn.has(k)) { const g = 1 / p.ohm; stamp(p.a, p.b, g); if (!zeroSources) { src(p.a, p.vf * g); src(p.b, -p.vf * g); } }
  });
  for (const { node, amps } of inject) src(node, amps);
  // the first node of each piece is its reference: its row becomes V = 0
  const seen = new Set();
  for (let i = 0; i < n; i++) { const r = find(i); if (!seen.has(r)) { seen.add(r); G[i].fill(0); G[i][i] = 1; I[i] = 0; } }
  const v = solveLinear(G, I);
  return { v: Object.fromEntries(ids.map((id, i) => [id, v[i]])), comp: Object.fromEntries(ids.map((id, i) => [id, find(i)])) };
}

// The LED's state is found by iteration: assume it on, drop it if its current would run backwards. With at
// most a couple of LEDs this converges in a few passes. Returns { v, ledOn }.
export function solve(circ, opts = {}) {
  const leds = circ.parts.map((p, k) => p.kind === 'LED' ? k : -1).filter(k => k >= 0);
  let on = new Set(leds);
  for (let pass = 0; pass < 8; pass++) {
    const { v, comp } = nodal(circ, { ...opts, ledOn: on });
    // an LED off whose two ends lie in different pieces has no voltage across it at all: it stays off
    const next = new Set(leds.filter(k => { const p = circ.parts[k]; return comp[p.a] === comp[p.b] && (v[p.a] - v[p.b]) > p.vf + 1e-9; }));
    if (next.size === on.size && [...next].every(k => on.has(k))) return { v, comp, ledOn: on };
    on = next;
  }
  const last = nodal(circ, { ...opts, ledOn: on });
  return { v: last.v, comp: last.comp, ledOn: on };
}

// current through a part (a -> b for R and LED, p -> n inside the source for V means out of p)
export function partCurrent(circ, sol, k) {
  const p = circ.parts[k], v = sol.v;
  if (p.kind === 'R') return (v[p.a] - v[p.b]) / p.ohm;
  if (p.kind === 'LED') return sol.ledOn.has(k) ? (v[p.a] - v[p.b] - p.vf) / p.ohm : 0;
  return (p.volts - (v[p.p] - v[p.n])) / p.ohm;   // the current the source pushes out of its + terminal
}

// Thevenin equivalent seen between nodes a (red) and b (black). LEDs are held at the state the live circuit
// puts them in; for the meter's small test voltages that is "off" unless the circuit is driving them.
export function thevenin(circ, a, b) {
  if (a === b) return { vth: 0, rth: 0 };
  const live = solve(circ);
  if (live.comp[a] !== live.comp[b]) return { vth: 0, rth: Infinity };
  const vth = live.v[a] - live.v[b];
  const dead = nodal(circ, { zeroSources: true, ledOn: live.ledOn, inject: [{ node: a, amps: 1 }, { node: b, amps: -1 }] }).v;
  return { vth, rth: dead[a] - dead[b] };
}

export const withPart = (circ, part, extraNodes = []) => ({ nodes: [...circ.nodes, ...extraNodes.filter(n => !circ.nodes.includes(n))], parts: [...circ.parts, part] });

// ---------------------------------------------------------------------------------------------
// 2. THE MULTIMETER — a 6000-count autoranging handheld, three jacks (10A, COM, VΩmA)
// ---------------------------------------------------------------------------------------------
export const METER = {
  counts: 6000,
  leadsOhm: 0.2,            // the two test leads, tip to tip (Fluke 87 manual: 0.1–0.2 Ω for a standard pair, use REL)
  beepOhm: 30,              // continuity beeps below this (sourced: 10–40 Ω across common meters)
  ohmRanges: [600, 6e3, 60e3, 600e3, 6e6, 40e6],   // a 6000-count meter's ranges (Fluke 117: top range 40.00 MΩ)
  ohmFullScaleV: 0.5,       // MODEL: the test current on each range puts 0.5 V across a full-scale reading
  vInputOhm: 10e6,          // V DC input impedance
  vRanges: [0.6, 6, 60, 600],
  mAShuntOhm: 1.8,          // the mA shunt + fuse on the mA position (Fluke 87: 1.8 mV/mA burden, 1.8 Ω between the inputs)
  mARanges: [0.06, 0.6],    // amps (shown as 60.00 mA, 600.0 mA)
  mAFuseA: 0.4,             // MODEL: the mA input gives up past its 400 mA range (fast fuses: 440 mA Fluke 87, 500 mA UT61E)
  aShuntOhm: 0.02,          // MODEL: the 10 A jack's shunt, always in circuit between 10A and COM
  aRanges: [6, 10],
  aFuseA: 10,
};
export const MODES = ['off', 'V', 'ohm', 'beep', 'mA', 'A'];

// Contact between a probe tip and a surface: R = k × p^-n, p the normalised press (0.25 light .. 1 firm).
// A Holm-type power law; the exponent and the k values are MODEL (docs §4, "contact").
export const CONTACT = {
  metal:  { k: 0.005, n: 0.5 },     // a snap, a pad, a bus bar, a battery terminal
  thread: { k: 0.8,   n: 1 },       // stitched conductive thread
  fabric: { k: 1.5,   n: 1 },       // silver-plated ripstop
  print:  { k: 0.3,   n: 1 },       // MODEL: printed silver ink on fabric (mission 02's trace B)
  skin:   { dry: { k: 600e3, n: 1 }, sweaty: { k: 40e3, n: 1 } },
};
export const PRESS = { light: 0.25, firm: 1 };
export function contactOhm(surface, press, moist = 'dry') {
  const c = surface === 'skin' ? CONTACT.skin[moist] : CONTACT[surface];
  return c.k * Math.pow(Math.max(press, 0.05), -c.n);
}
export const BODY_INTERNAL_OHM = 1000;   // hand to hand, inside the body (IEC 60479-1 puts the body's internal part near 500–1000 Ω)

// Which range auto-range lands on: the lowest whose full scale holds |x|; null = over the top (OL).
export function autoRange(x, ranges) {
  for (const r of ranges) if (Math.abs(x) < r * 0.99999) return r;
  return null;
}

// 6000 counts: a range's full scale written with the decimals that leave four digits (600.0, 6.000, 60.00).
export function fmtReading(x, range, unit) {
  if (range == null || !Number.isFinite(x)) return { text: 'OL', unit: unit === 'ohm' ? 'MΩ' : unit, value: null };
  const pre = [[1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm']];
  let [scale, p] = pre.find(([s]) => range >= s * 0.999) || pre[pre.length - 1];
  if (unit === 'A' && range < 1) { scale = 1e-3; p = 'm'; }
  if (unit === 'V' && range < 1) { scale = 1e-3; p = 'm'; }
  const fs = range / scale, dec = fs >= 100 ? 1 : fs >= 10 ? 2 : 3;
  const v = x / scale, text = (v < 0 ? '−' : '') + Math.abs(v).toFixed(dec);
  return { text, unit: p + (unit === 'ohm' ? 'Ω' : unit), value: x, dec, scale };
}

// The meter's model in one function. `probes` = { red: {node, surface, press} | null, black: {...} | null }.
// `meter` = { mode, redJack: 'VΩmA' | '10A', rel (ohms subtracted), fuseOK }. Returns the reading and what it
// did to the circuit (`circ2`, with the meter in it, for the bench to run), and `events` the game explains.
export function measure(circ, meter, probes, ctx = {}) {
  const out = { display: '', unit: '', value: null, range: null, beep: false, events: [], circ2: circ, fuseOK: meter.fuseOK };
  const { mode, redJack } = meter;
  const red = probes.red, black = probes.black, touching = !!(red && black);
  // probe contacts: each probe tip is its own node (PR, PB) joined to the surface by its contact resistance
  let c = withPart(circ, { kind: 'R', a: 'PR', b: red ? red.node : 'PR', ohm: red ? contactOhm(red.surface, red.press, ctx.moist) : 1 }, ['PR']);
  c = withPart(c, { kind: 'R', a: 'PB', b: black ? black.node : 'PB', ohm: black ? contactOhm(black.surface, black.press, ctx.moist) : 1 }, ['PB']);
  out.circ2 = c;
  if (mode === 'off') return out;
  // the circuit's own voltage between the tips, meter absent (what the explanations talk about)
  // (a voltage that can't push current through the tips, a floating node's leak voltage, doesn't count)
  const th = touching ? thevenin(c, 'PR', 'PB') : { vth: 0, rth: Infinity }, vth = th.rth < 1e11 ? th.vth : 0;
  out.th = { vth, rth: th.rth };
  const leads = METER.leadsOhm;
  // a current-measuring element in the loop: R_shunt + leads from PR to PB, solved with the circuit
  const ammeter = shunt => { const c2 = withPart(c, { kind: 'R', a: 'PR', b: 'PB', ohm: shunt + leads }); const sol = solve(c2); return { c2, I: partCurrent(c2, sol, c2.parts.length - 1) }; };

  // The 10 A jack is a shunt to COM whatever the dial says.
  if (redJack === '10A') {
    let I = 0;
    if (touching) { const a = ammeter(METER.aShuntOhm); I = a.I; out.circ2 = a.c2; }
    if (Math.abs(I) > 0.001) out.events.push('shunt-10A');
    if (mode !== 'A') { out.events.push('jack-mismatch'); const f = fmtReading(0, mode === 'V' ? 6 : 600, mode === 'V' ? 'V' : 'ohm'); return { ...out, display: f.text, unit: f.unit, value: 0 }; }
    const r = autoRange(I, METER.aRanges), f = fmtReading(I, r, 'A');
    return { ...out, display: f.text, unit: f.unit, value: r == null ? null : I, range: r, amps: I };
  }
  // red in VΩmA
  if (mode === 'A') { out.events.push('jack-mismatch'); const f = fmtReading(0, 6, 'A'); return { ...out, display: f.text, unit: f.unit, value: 0 }; }
  if (mode === 'mA') {
    if (!meter.fuseOK) { out.events.push('fuse-out'); const f = fmtReading(0, 0.06, 'A'); return { ...out, display: f.text, unit: f.unit, value: 0 }; }
    let I = 0;
    if (touching) { const a = ammeter(METER.mAShuntOhm); I = a.I; out.circ2 = a.c2; }
    if (Math.abs(I) > METER.mAFuseA) { out.events.push('fuse-blows'); out.fuseOK = false; out.circ2 = c; const f = fmtReading(0, 0.06, 'A'); return { ...out, display: f.text, unit: f.unit, value: 0, amps: I }; }
    const r = autoRange(I, METER.mARanges), f = fmtReading(I, r, 'A');
    return { ...out, display: f.text, unit: f.unit, value: r == null ? null : I, range: r, amps: I };
  }
  if (mode === 'V') {
    let V = 0;
    if (touching) { const c2 = withPart(c, { kind: 'R', a: 'PR', b: 'PB', ohm: METER.vInputOhm }); const sol = solve(c2); V = sol.v.PR - sol.v.PB; }
    if (V < -0.005) out.events.push('negative');
    const r = autoRange(V, METER.vRanges), f = fmtReading(V, r, 'V');
    return { ...out, display: f.text, unit: f.unit, value: V, range: r, volts: V };
  }
  // ohm / beep: a constant test current per range pushed in at red and out at black; the meter reads the voltage
  // it makes and divides. An outside voltage adds to that voltage, which is why a powered circuit reads wrong.
  if (Math.abs(vth) > 0.01) out.events.push('powered-ohm');
  const ohmsOn = range => {
    if (!touching) return Infinity;
    const iTest = METER.ohmFullScaleV / range, sol = solve(c, { inject: [{ node: 'PR', amps: iTest }, { node: 'PB', amps: -iTest }] });
    if (sol.comp.PR !== sol.comp.PB) return Infinity;
    const x = (sol.v.PR - sol.v.PB) / iTest + leads - (meter.rel || 0);
    return x > 1e11 ? Infinity : x;
  };
  if (mode === 'beep') {
    const x = ohmsOn(600), r = Number.isFinite(x) && Math.abs(x) < 600 ? 600 : null, f = fmtReading(x, r, 'ohm');
    out.beep = r != null && x < METER.beepOhm;
    if (r == null && touching) out.events.push('open');
    return { ...out, display: f.text, unit: f.unit, value: r == null ? null : x, range: r, ohms: r == null ? null : x };
  }
  let read = null, range = null;
  for (const r of METER.ohmRanges) { const x = ohmsOn(r); if (Number.isFinite(x) && Math.abs(x) < r * 0.99999) { read = x; range = r; break; } }
  const f = fmtReading(read, range, 'ohm');
  if (range == null && touching) out.events.push('open');
  return { ...out, display: f.text, unit: f.unit, value: read, range, ohms: read };
}

// ---------------------------------------------------------------------------------------------
// 3. THE HEATED GLOVE PANEL
// ---------------------------------------------------------------------------------------------
// The brief: a 9 × 9 cm panel on the back of a glove liner, a 5 V USB power bank, about 40 °C on a cold day.
export const BRIEF = {
  panelM: 0.09,             // a square panel this many metres a side
  tLow: 38, tHigh: 42,      // the target band, °C at the panel (brief: "about 40 °C")
  tBurn: 43,                // ISO 13732-1: about 43 °C is the threshold for burns on contact over 8 h
  runtimeH: 3,              // the brief asks for 3 hours on one charge
  budget: 8,                // credits (game money; not prices)
  spacingMin: 4, spacingMax: 15,   // mm between neighbouring runs of yarn: under 4 you can't stitch or flex it, over 15 it heats in stripes
  lenMin: 0.2, lenMax: 3.0, lenStep: 0.05,
};
export const BANK = {
  vOpen: 5.1,               // a USB port's open-circuit voltage (USB allows 4.75–5.25 V)
  rOhm: 0.15,               // MODEL: the bank's output resistance
  cableOhm: 0.47,           // a 1 m USB cable, both power conductors (28 AWG: 237 Ω/km each)
  iTrip: 2.0,               // the port's limit: above it the bank's protection cuts the output
  iAutoOff: 0.08,           // below this many banks decide nothing is plugged in and switch off (sourced: 30–90 mA)
  mAh: 5000, cellV: 3.7, eff: 0.85,   // usable energy at the port = mAh × 3.7 V × 85 %
};
export const usableWh = () => BANK.mAh / 1000 * BANK.cellV * BANK.eff;
export const THERMAL = {
  tSkin: 30,                // °C, a cold hand under the liner (MODEL, the bench's skin simulant)
  tAir: 0,                  // °C, a windy 0 °C day outside the glove
  gSkin: 0.25,              // W/K from the panel into the hand through the lining (MODEL)
  cJ: 18,                   // J/K, the panel, lining and the skin it warms (MODEL: sets the warm-up time)
};
// heat leaving outward, W/K, by build, IN WIND (still air alone would cap the bare panel near 0.074 W/K). Fleece outward is what sends the heat to the hand (study card "Heat flows both ways").
export const INSULATION = {
  bare:  { name: 'Bare yarn on the lining', gOut: 0.12, cost: 0, sealed: false },
  tpu:   { name: 'Sealed in TPU film',      gOut: 0.10, cost: 2, sealed: true },
  fleece:{ name: 'TPU film, fleece outward', gOut: 0.03, cost: 3, sealed: true },
};
// yarns: Ω per metre (study page's lab, smart-textiles-study-scenes.js HEATER_YARNS, plus two more), cost per metre
export const YARNS = {
  copper: { name: 'Copper magnet wire', ohmPerM: 0.3, cost: 0.5, enamel: true, solder: true, note: 'Lowest resistance there is: metres of it make under an ohm.' },
  agcu:   { name: 'Ag–Cu wire wrapped on polyester', ohmPerM: 10, cost: 2.5, enamel: true, solder: true, note: 'Enamelled silver–copper filament. Insulated; solders once the enamel burns off.' },
  steel:  { name: 'Stainless steel thread, 3-ply', ohmPerM: 30, cost: 1, enamel: false, solder: false, note: 'Survives sweat and washing. Won’t take ordinary solder.' },
  carbon: { name: 'Carbon fibre tow', ohmPerM: 100, cost: 1.5, enamel: false, solder: false, note: 'Inert and stable as it heats. Stiff, and solder won’t wet bare carbon.' },
  silver: { name: 'Silver-plated nylon thread', ohmPerM: 150, cost: 0.8, enamel: false, solder: 'poor', note: 'Soft to sew. Tarnishes and migrates in sweat; its nylon core melts under a soldering iron.' },
};
export const LAYOUTS = { 1: 'One line, zig-zagging', 2: '2 lines in parallel', 3: '3 lines in parallel', 4: '4 lines in parallel', 6: '6 lines in parallel' };
export const BUS_COST = 1;   // the two silver bus bars a parallel layout needs
export const JOINTS = {
  solder: { name: 'Solder a wire on', cost: 0.5, ohm: 0.01 },
  crimp:  { name: 'Crimp a tab',      cost: 1,   ohm: 0.02 },
  snap:   { name: 'Sew it to a snap', cost: 1,   ohm: 0.05 },
  pogo:   { name: 'Magnetic pogo pads', cost: 3, ohm: 0.1 },
};
// what a joint does to a given yarn: ohms per joint, or Infinity when it doesn't join at all
export function jointOhm(joint, yarn) {
  const y = YARNS[yarn];
  if (joint === 'solder') { if (y.solder === true) return JOINTS.solder.ohm; if (y.solder === 'poor') return 2; return Infinity; }
  return JOINTS[joint].ohm;
}

// The whole bench run for a design { yarn, lines, len, insulation, joint }. Steady state plus the warm-up curve.
export function heaterRun(d) {
  const y = YARNS[d.yarn], N = +d.lines, L = +d.len, ins = INSULATION[d.insulation];
  const perLine = L / N;
  const rLine = y.ohmPerM * perLine;
  const rHeater = rLine / N;                                // = ohmPerM × L / N²
  const rJoint = 2 * jointOhm(d.joint, d.yarn);
  const rLoss = BANK.rOhm + BANK.cableOhm + rJoint;
  const rTotal = rHeater + rLoss;
  let I = Number.isFinite(rTotal) ? BANK.vOpen / rTotal : 0;
  const tripped = I > BANK.iTrip, autoOff = I > 0 && I < BANK.iAutoOff;
  const open = !Number.isFinite(rJoint);
  const Ilive = tripped || open ? 0 : I;                    // a tripped bank delivers nothing; auto-off waits ~30 s
  const pHeater = Ilive * Ilive * rHeater;
  const vPort = BANK.vOpen - Ilive * BANK.rOhm;
  const pPort = vPort * Ilive;
  const runtimeH = pPort > 0 ? usableWh() / pPort : Infinity;
  const gTot = THERMAL.gSkin + ins.gOut;
  const tSS = (pHeater + THERMAL.gSkin * THERMAL.tSkin + ins.gOut * THERMAL.tAir) / gTot;
  const t0 = (THERMAL.gSkin * THERMAL.tSkin + ins.gOut * THERMAL.tAir) / gTot;   // unheated
  const tau = THERMAL.cJ / gTot;                             // seconds
  const spacingMM = (BRIEF.panelM * BRIEF.panelM) / Math.max(L, 1e-9) * 1000;
  const cost = y.cost * L + (N > 1 ? BUS_COST : 0) + ins.cost + JOINTS[d.joint].cost;
  return { rLine, rHeater, rJoint, rLoss, rTotal, I, Ilive, tripped, autoOff, open, pHeater, vPort, pPort, runtimeH, tSS, t0, tau, spacingMM, cost, gOut: ins.gOut, gTot };
}
// panel temperature t seconds after switch-on
export const tempAt = (run, t) => run.tSS - (run.tSS - run.t0) * Math.exp(-t / run.tau);
// what power the brief needs at the panel for a target temperature with a given build
export const powerFor = (tTarget, gOut) => (THERMAL.gSkin + gOut) * tTarget - THERMAL.gSkin * THERMAL.tSkin - gOut * THERMAL.tAir;

const sig = (v, d = 2) => { if (!Number.isFinite(v)) return '∞'; const a = Math.abs(v); return a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : v.toFixed(d); };

// The checks, in the order the result card shows them. Each: { id, pass, value, why, link, concept }.
// `why` is ONE line of physics, written for the case it failed in (or why it passed).
export function heaterChecks(d) {
  const r = heaterRun(d), y = YARNS[d.yarn], N = +d.lines, out = [];
  const L = +d.len, ins = INSULATION[d.insulation];
  // 1 the joint
  if (r.open) out.push({ id: 'joint', pass: false, value: 'open (OL)', concept: 'joint-solder', link: 'smart-textiles.html#connecting',
    why: `${y.name.split(',')[0]} won’t take ordinary solder: the joint is open, the meter reads OL, and no current flows.` });
  else if (d.joint === 'solder' && y.solder === 'poor') out.push({ id: 'joint', pass: false, value: `${sig(r.rJoint)} Ω, flaky`, concept: 'joint-solder', link: 'smart-textiles.html#connecting',
    why: 'The iron melts the nylon core under the silver plating: the joint works for a while, then opens. Crimp or sew it instead.' });
  else out.push({ id: 'joint', pass: true, value: `${sig(r.rJoint, 3)} Ω for both joints`, concept: 'joint-solder', link: 'smart-textiles.html#connecting',
    why: d.joint === 'solder' ? 'Enamelled Ag–Cu solders once the heat burns the enamel off.' : 'A crimp, a snap or a pogo pad grips the yarn mechanically, so it needn’t take solder.' });
  // 2 the bank
  const need = powerFor(40, ins.gOut);
  if (r.open) out.push({ id: 'bank', pass: false, value: '0 A', concept: 'joint-solder', link: 'smart-textiles.html#connecting', why: 'Nothing flows through an open joint.' });
  else if (r.tripped) out.push({ id: 'bank', pass: false, value: `${sig(r.I)} A asked, 2 A max`, concept: 'bank-limit', link: 'smart-textiles.html#acting',
    why: `I = V/R = 5.1 V ÷ ${sig(r.rTotal)} Ω = ${sig(r.I)} A, over the port’s 2 A: the bank cuts out. More resistance: a longer line, fewer lines, or a higher Ω/m yarn.` });
  else if (r.autoOff) out.push({ id: 'bank', pass: false, value: `${sig(r.I * 1000, 0)} mA`, concept: 'bank-limit', link: 'smart-textiles.html#acting',
    why: `${sig(r.I * 1000, 0)} mA is so little the bank thinks nothing is plugged in and switches off after half a minute.` });
  else out.push({ id: 'bank', pass: true, value: `${sig(r.I)} A of 2 A`, concept: 'bank-limit', link: 'smart-textiles.html#acting', why: `I = 5.1 V ÷ ${sig(r.rTotal)} Ω = ${sig(r.I)} A, inside the port’s limit.` });
  // 3 temperature
  const T = r.tSS, Ttxt = `${sig(T, 1)} °C`;
  if (r.open || r.tripped) out.push({ id: 'temp', pass: false, value: `${sig(r.t0, 1)} °C`, concept: r.open ? 'joint-solder' : 'bank-limit', link: 'smart-textiles.html#acting', why: 'No power reaches the panel, so it sits at the temperature of the hand under it.' });
  else if (T < BRIEF.tLow) {
    // without fleece outward the build needs more power than a 3-hour bank can give, whatever the yarn: say that first
    const leaky = ins.gOut > INSULATION.fleece.gOut;
    out.push(leaky
      ? { id: 'temp', pass: false, value: Ttxt, concept: 'outward', link: 'smart-textiles-study.html#stack',
          why: `Heat flows both ways: with nothing outward ${Math.round(ins.gOut / r.gTot * 100)} % of the ${sig(r.pHeater)} W leaves into the cold air, so 40 °C needs ${sig(need)} W, more than the bank can give for 3 h. With fleece outward it needs ${sig(powerFor(40, INSULATION.fleece.gOut))} W.` }
      : { id: 'temp', pass: false, value: Ttxt, concept: N === 1 ? 'colder' : 'parallel', link: 'smart-textiles.html#acting',
          why: `P = V²/R: ${sig(r.rHeater)} Ω makes ${sig(r.pHeater)} W, and this build needs about ${sig(need)} W. At a fixed 5 V, more resistance is LESS heat: shorten the yarn or add lines in parallel (R falls as 1/N²).` });
  } else if (T > BRIEF.tHigh) out.push({ id: 'temp', pass: false, value: Ttxt, concept: 'square', link: 'smart-textiles.html#acting',
    why: `${sig(r.pHeater)} W is more than the ${sig(need)} W this build needs${T >= BRIEF.tBurn ? `, and at ${sig(T, 1)} °C a glove worn for hours can burn (ISO 13732-1: 43 °C over 8 h)` : ''}. Raise R a little: a longer line or one fewer in parallel.` });
  else out.push({ id: 'temp', pass: true, value: Ttxt, concept: 'colder', link: 'smart-textiles.html#acting', why: `${sig(r.pHeater)} W into the hand, ${sig(r.gOut, 2)} W/K out to the air: it settles at ${Ttxt}.` });
  // 4 runtime
  if (r.Ilive === 0) out.push({ id: 'runtime', pass: false, value: '—', concept: 'runtime', link: 'smart-textiles.html#acting', why: 'Nothing is drawn, so nothing is warmed either.' });
  else if (r.runtimeH < BRIEF.runtimeH) out.push({ id: 'runtime', pass: false, value: `${sig(r.runtimeH, 1)} h`, concept: 'runtime', link: 'smart-textiles.html#acting',
    why: `The bank holds about ${sig(usableWh(), 1)} Wh at its port. ${sig(r.pPort)} W empties it in ${sig(r.runtimeH, 1)} h: hours = Wh ÷ W. Insulate outward so less power does the job.` });
  else out.push({ id: 'runtime', pass: true, value: `${sig(r.runtimeH, 1)} h`, concept: 'runtime', link: 'smart-textiles.html#acting', why: `${sig(usableWh(), 1)} Wh ÷ ${sig(r.pPort)} W = ${sig(r.runtimeH, 1)} h.` });
  // 5 even heat
  const s = r.spacingMM;
  if (s > BRIEF.spacingMax) out.push({ id: 'spacing', pass: false, value: `${sig(s, 1)} mm apart`, concept: 'spacing', link: 'smart-textiles.html#acting',
    why: `${sig(L)} m of yarn over 81 cm² leaves ${sig(s, 0)} mm between runs: warm stripes with cold gaps between. Use more yarn (and more lines to keep R right).` });
  else if (s < BRIEF.spacingMin) out.push({ id: 'spacing', pass: false, value: `${sig(s, 1)} mm apart`, concept: 'spacing', link: 'smart-textiles.html#into-fabric',
    why: `${sig(L)} m crammed into 81 cm² is ${sig(s, 1)} mm apart: too close to stitch, and the panel turns stiff. Less yarn, fewer lines.` });
  else out.push({ id: 'spacing', pass: true, value: `${sig(s, 1)} mm apart`, concept: 'spacing', link: 'smart-textiles.html#acting', why: `${sig(s, 0)} mm between runs heats evenly and still bends.` });
  // 6 sweat
  if (!ins.sealed && !y.enamel && N === 1) out.push({ id: 'sweat', pass: false, value: 'bare zig-zag', concept: 'sweat-bridge', link: 'smart-textiles-study.html#sense',
    why: 'Neighbouring turns of one zig-zag sit at different voltages. Sweat conducts, bridges them, and shorts part of the line: more current, a hot spot.' });
  else if (!ins.sealed && d.yarn === 'silver') out.push({ id: 'sweat', pass: false, value: 'bare silver', concept: 'sweat-bridge', link: 'smart-textiles-study.html#metals',
    why: 'Bare silver plating tarnishes in sweat and migrates in the wet: the panel drifts, then shorts.' });
  else out.push({ id: 'sweat', pass: true, value: ins.sealed ? 'sealed' : y.enamel ? 'enamelled' : 'parallel lines', concept: 'sweat-bridge', link: 'smart-textiles-study.html#sense',
    why: ins.sealed ? 'Sealed in TPU, sweat can’t reach the yarn.' : y.enamel ? 'The enamel insulates every turn.' : 'Parallel lines lie side by side at the same voltage, so a film of sweat between them carries almost nothing.' });
  // 7 budget
  out.push(r.cost <= BRIEF.budget + 1e-9
    ? { id: 'budget', pass: true, value: `${sig(r.cost, 1)} of ${BRIEF.budget}`, concept: 'budget', link: null, why: 'Inside the budget.' }
    : { id: 'budget', pass: false, value: `${sig(r.cost, 1)} of ${BRIEF.budget}`, concept: 'budget', link: null, why: `Over budget by ${sig(r.cost - BRIEF.budget, 1)}. Yarn is charged by the metre.` });
  return { run: r, checks: out, pass: out.every(c => c.pass) };
}

// The heater mission's bench circuit, for the meter: bank (+ cable) — snap gap — panel+ … panel− — back.
// `on`: the bank switched on; `snapped`: the snap closed. The panel pads' joints carry the joint resistance.
export function heaterCircuit(d, { on, snapped }) {
  const r = heaterRun(d);
  const parts = [
    { kind: 'V', p: 'B+', n: 'B-', volts: on ? BANK.vOpen : 0, ohm: BANK.rOhm },
    { kind: 'R', a: 'B+', b: 'S1', ohm: BANK.cableOhm / 2 },
    { kind: 'R', a: 'S2', b: 'P+', ohm: Number.isFinite(r.rJoint) ? r.rJoint / 2 : 1e13 },
    { kind: 'R', a: 'P+', b: 'P-', ohm: r.rHeater },
    { kind: 'R', a: 'P-', b: 'B-', ohm: BANK.cableOhm / 2 + (Number.isFinite(r.rJoint) ? r.rJoint / 2 : 1e13) },
  ];
  if (snapped) parts.push({ kind: 'R', a: 'S1', b: 'S2', ohm: 0.005 });
  return { nodes: ['B+', 'B-', 'S1', 'S2', 'P+', 'P-'], parts };
}

// ---------------------------------------------------------------------------------------------
// 4. COMING BACK — concepts missed return later inside NEW missions (never as the same question)
// ---------------------------------------------------------------------------------------------
// A Leitner box per concept, counted in MISSIONS played rather than days: box 0 comes back in the very next
// mission, box 1 after 1 more, then 3, 7, 15. A miss drops a concept to box 0; a pass moves it up one.
export const BOX_GAP = [0, 1, 3, 7, 15];
export function scheduleConcept(rec, correct, missionNo) {
  const box = correct ? Math.min((rec?.box ?? 0) + (rec ? 1 : 2), BOX_GAP.length - 1) : 0;
  return { box, wrong: (rec?.wrong || 0) + (correct ? 0 : 1), right: (rec?.right || 0) + (correct ? 1 : 0), due: missionNo + 1 + BOX_GAP[box] };
}
// the concepts due at mission number m, most-missed first; a future mission draws its twist from these
export function dueConcepts(concepts, m, k = 3) {
  return Object.entries(concepts || {}).filter(([, r]) => r.due <= m && r.wrong > 0).sort((a, b) => (b[1].wrong - a[1].wrong) || (a[1].due - b[1].due)).slice(0, k).map(([id]) => id);
}
