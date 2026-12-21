// smart-textiles-bench-scenes.js — what the probes touch in missions 02–06 of The Bench. Same shape as the targets in
// smart-textiles-bench-targets.js (a drawing in a 600 × 420 box, pads and surfaces a probe can land on, and the circuit
// they belong to), with the physics in smart-textiles-bench-missions.js. PURE apart from building SVG strings.
//
// A scene may also carry explain(x) -> { id, text } | null: what to say about a reading that only makes sense on this
// bench (the rig asks it after its own checks for powered circuits and current).

import { C, path, rect, circ, line, txt, mix, clamp, poly } from './smart-textiles-core.js';
import * as P from './smart-textiles-bench-physics.js';
import * as M from './smart-textiles-bench-missions.js';
import { nearestOnPoly, pointAt } from './smart-textiles-bench-targets.js';

const T = (x, y, s, o = {}) => txt(x, y, s, { size: 15, fill: C.ink2, ...o });
const Tdim = (x, y, s, o = {}) => txt(x, y, s, { size: 15, fill: C.dim, ...o });
const pad = (x, y, o = {}) => circ(x, y, o.r || 9, { fill: o.fill || C.silver, stroke: C.bg, 'stroke-width': 2 }) + circ(x, y, (o.r || 9) - 4, { fill: 'none', stroke: C.line, 'stroke-width': 1 });
const cumOf = pts => { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)); return c; };
const polySurface = (id, label, surface, pts) => { const cum = cumOf(pts); return { kind: 'poly', id, label, surface, locate: (x, y) => { const n = nearestOnPoly(pts, cum, x, y); return { d: n.d, x: n.x, y: n.y, s: n.s }; }, at: u => pointAt(pts, cum, u) }; };

// ---------------------------------------------------------------------------------------------
// 02 the sensor sleeve
// ---------------------------------------------------------------------------------------------
export const SLEEVE = {
  pads: {
    KA: { x: 52, y: 170, label: 'controller pin A' }, KB: { x: 52, y: 270, label: 'controller pin B' },
    CA: { x: 104, y: 170, label: 'cuff snap A' }, CB: { x: 104, y: 270, label: 'cuff snap B' },
    A1: { x: 250, y: 170, label: 'snap A1' }, A2: { x: 396, y: 170, label: 'snap A2' },
    B1: { x: 250, y: 270, label: 'snap B1' }, B2: { x: 396, y: 270, label: 'snap B2' },
    SA: { x: 520, y: 188, label: 'sensor pad A' }, SB: { x: 520, y: 252, label: 'sensor pad B' },
  },
  segs: {
    a1: [{ x: 118, y: 170 }, { x: 160, y: 162 }, { x: 200, y: 178 }, { x: 236, y: 170 }],
    a2: [{ x: 264, y: 170 }, { x: 306, y: 178 }, { x: 346, y: 162 }, { x: 382, y: 170 }],
    a3: [{ x: 410, y: 170 }, { x: 458, y: 174 }, { x: 506, y: 186 }],
    b1: [{ x: 118, y: 270 }, { x: 236, y: 270 }],
    b2: [{ x: 264, y: 270 }, { x: 382, y: 270 }],
    b3: [{ x: 410, y: 270 }, { x: 460, y: 266 }, { x: 506, y: 254 }],
  },
};
const sleeveScene = {
  id: 'break', name: 'Sensor sleeve',
  init: () => ({ fault: M.newFault(1), ctrlOn: false, reveal: false }),
  pads: () => Object.entries(SLEEVE.pads).map(([id, p]) => ({ id, label: p.label, node: M.SNAP_HALVES[id] ? M.SNAP_HALVES[id][1] : id, x: p.x, y: p.y, surface: 'metal' })),
  surfaces: () => Object.entries(SLEEVE.segs).map(([id, pts]) => polySurface(id, `trace ${id[0].toUpperCase()}, stretch ${id[1]}`, id[0] === 'a' ? 'thread' : 'print', pts)),
  circuit(st, hits) {
    const pr = {};
    for (const k of ['red', 'black']) { const h = hits[k]; if (!h) continue; if (h.pad) pr[k] = { pad: h.pad, press: h.press }; else if (h.surf) pr[k] = { seg: h.surf, u: h.s, press: h.press }; }
    return M.breakCircuit(st.fault, pr, { plugged: true, on: st.ctrlOn });
  },
  draw(st) {
    let s = path('M30,120 L570,140 L570,300 L30,320 Z', { fill: C.raised, stroke: C.hair, 'stroke-width': 1.5 });
    s += Tdim(300, 344, 'sensor sleeve, inside out', { anchor: 'middle' }); // under the drawing: the probes come down from above
    s += line(176, 126, 176, 316, { stroke: C.hair, 'stroke-dasharray': '3 4' }) + line(323, 131, 323, 311, { stroke: C.hair, 'stroke-dasharray': '3 4' });
    // the controller on the cuff
    s += rect(16, 146, 62, 148, { rx: 8, fill: C.bg, stroke: st.ctrlOn ? C.petrol : C.line, 'stroke-width': 1.5 }) + Tdim(16, 138, st.ctrlOn ? 'controller on' : 'controller off');
    // the sensor
    s += rect(504, 176, 60, 88, { rx: 6, fill: mix(C.raised, C.carbon, 0.5), stroke: C.line }) + Tdim(534, 290, 'sensor', { anchor: 'middle' });
    for (const [id, pts] of Object.entries(SLEEVE.segs)) s += id[0] === 'a'
      ? path(poly(pts), { stroke: C.steel, 'stroke-width': 3, 'stroke-dasharray': '8 4', 'stroke-linecap': 'round' })
      : path(poly(pts), { stroke: C.silver, 'stroke-width': 4, 'stroke-linecap': 'round' });
    s += Tdim(140, 206, 'trace A · stainless thread') + Tdim(140, 300, 'trace B · printed silver ink');
    for (const [id, p] of Object.entries(SLEEVE.pads)) s += pad(p.x, p.y, { r: id[0] === 'K' || id[0] === 'P' ? 7 : 11 }) + (id[0] === 'K' || id[0] === 'S' ? '' : Tdim(p.x, p.y - 18, id, { anchor: 'middle' }));
    if (st.reveal) {
      const f = st.fault, q = M.SNAP_HALVES[f.site] ? SLEEVE.pads[f.site] : pointAt(SLEEVE.segs[f.site], cumOf(SLEEVE.segs[f.site]), f.s);
      s += path(`M${q.x - 10},${q.y - 10} L${q.x + 10},${q.y + 10} M${q.x + 10},${q.y - 10} L${q.x - 10},${q.y + 10}`, { stroke: C.ink, 'stroke-width': 3, 'stroke-linecap': 'round' }) + T(q.x, q.y + 32, 'the fault', { anchor: 'middle' });
    }
    return s;
  },
  react: () => [],
  controls: [{ id: 'ctrl', label: st => st.ctrlOn ? 'Switch the controller off' : 'Switch the controller on', press: st => { st.ctrlOn = !st.ctrlOn; } }],
  explain(x) {
    const { reading: rd, meter, hits, ts } = x;
    if (meter.mode !== 'ohm' && meter.mode !== 'beep') return null;
    const f = ts.fault, onSnap = ['red', 'black'].find(k => hits[k]?.pad === f.site);
    if (f.kind === 'loose' && onSnap && rd.range != null && (hits[onSnap].press ?? 0) >= M.BREAK.looseCloseAt) return { id: 'loose-contact', text: 'It connects only while you press: the pressure is closing a gap. Let go and it opens again.' };
    if (rd.ohms != null && rd.ohms > 1e5 && rd.ohms < 1e7 && !(new Set([hits.red?.node, hits.black?.node]).has('SA') || new Set([hits.red?.node, hits.black?.node]).has('SB'))) return { id: 'crack-reading', text: `${M.fmtOhm(rd.ohms)} across a short stretch of trace: not OL, but nothing like the few ohms a whole trace should read. Something is nearly broken.` };
    return null;
  },
};

// ---------------------------------------------------------------------------------------------
// 03 the stretch rig
// ---------------------------------------------------------------------------------------------
const stretchScene = {
  id: 'stretch', name: 'Stretch rig',
  init: () => ({ design: { yarn: 'carbon', knit: 'jersey', len: 10, divider: 1e3 }, eps: 0, on: false, jumper: true }),
  pads() {
    return [
      { id: 'VP', label: 'supply +3.3 V', node: 'VP', x: 90, y: 300, surface: 'metal' },
      { id: 'S1', label: 'sensor, fixed end', node: 'S1', x: 150, y: 196, surface: 'metal' },
      { id: 'OUT', label: 'divider output (OUT)', node: 'OUT', x: 470, y: 260, surface: 'metal' },
      { id: 'GND', label: 'ground', node: 'GND', x: 470, y: 360, surface: 'metal' },
    ];
  },
  surfaces: () => [],
  circuit: st => ({ circ: M.stretchCircuit(st.design, { eps: st.eps, on: st.on, jumper: st.jumper }), map: {} }),
  draw(st) {
    const d = st.design, y = M.STRETCH_YARNS[d.yarn];
    const x1 = 150, x2 = Math.min(150 + 300 * (1 + st.eps) * 0.8, 560);
    let s = rect(40, 60, 520, 330, { rx: 10, fill: C.raised, stroke: C.hair });
    s += Tdim(56, 86, 'stretch rig');
    // clamps
    s += rect(x1 - 30, 150, 30, 92, { rx: 4, fill: C.bg, stroke: C.line }) + rect(x2, 150, 30, 92, { rx: 4, fill: C.bg, stroke: C.line });
    // the knitted strip: loops along its length, spaced by the stretch
    const col = d.yarn === 'carbon' ? C.carbon : d.yarn === 'steel' ? C.steel : C.silver;
    s += rect(x1, 172, x2 - x1, 48, { fill: mix(C.raised, col, 0.25), stroke: col, 'stroke-width': 1 });
    const n = Math.round(14 + d.len), dx = (x2 - x1) / n;
    for (let i = 0; i < n; i++) for (const yy of [184, 208]) s += path(`M${x1 + i * dx + 2},${yy + 6} C${x1 + i * dx + 2},${yy - 8} ${x1 + (i + 1) * dx - 2},${yy - 8} ${x1 + (i + 1) * dx - 2},${yy + 6}`, { stroke: col, 'stroke-width': 1.6 });
    s += T((x1 + x2) / 2, 140, `${y.name.toLowerCase()} · ${M.KNITS[d.knit].name.toLowerCase()} · ${d.len} cm`, { anchor: 'middle' });
    s += Tdim((x1 + x2) / 2, 252, `stretched ${Math.round(st.eps * 100)} %`, { anchor: 'middle' });
    // the board: supply, jumper, the fixed resistor
    s += rect(60, 280, 460, 96, { rx: 8, fill: C.bg, stroke: C.line });
    s += Tdim(70, 274, st.on ? 'supply on' : 'supply off');
    s += path(`M90,300 L90,260 L${x1},260 L${x1},196`, { stroke: C.faint, 'stroke-width': 3 });
    if (st.jumper) s += rect(80, 292, 20, 16, { fill: C.ink2 }); else s += Tdim(108, 330, 'jumper out');
    s += path(`M${x2 + 15},196 L${x2 + 15},250 L470,250 L470,302`, { stroke: C.faint, 'stroke-width': 3 });
    s += rect(458, 302, 24, 42, { rx: 5, fill: C.ceramic, stroke: C.bg }) + T(492, 328, M.fmtOhm(+d.divider));
    s += path('M470,344 L470,360', { stroke: C.faint, 'stroke-width': 3 }) + Tdim(250, 354, 'measure the strip: S1 to OUT', { anchor: 'middle' });
    for (const p of this.pads(st)) s += pad(p.x, p.y, { r: 8 });
    return s;
  },
  react: () => [],
  controls: [
    { id: 'stretch', label: st => `Stretch to ${st.eps >= 0.299 ? 0 : Math.round((st.eps + 0.1) * 100)} %`, press: st => { st.eps = st.eps >= 0.299 ? 0 : Math.round((st.eps + 0.1) * 10) / 10; } },
    { id: 'power', label: st => st.on ? 'Supply off' : 'Supply on', press: st => { st.on = !st.on; } },
    { id: 'jumper', label: st => st.jumper ? 'Pull the jumper (open the loop)' : 'Put the jumper back', press: st => { st.jumper = !st.jumper; } },
  ],
  explain(x) {
    const { reading: rd, meter, hits } = x, set = new Set([hits.red?.node, hits.black?.node]);
    if (meter.mode === 'ohm' && set.has('S1') && set.has('OUT') && rd.ohms != null) return x.ts.jumper
      ? { id: 'in-circuit', text: `${M.fmtOhm(rd.ohms)}: that is the strip AND the rest of the circuit in parallel (round through the supply and the fixed resistor). Pull the jumper to measure the strip alone.` }
      : { id: 'ohm-sensor', text: `${M.fmtOhm(rd.ohms)} across the strip alone, at ${Math.round(x.ts.eps * 100)} % stretch. Stretch it and measure again: the sensor IS that change.` };
    if (meter.mode === 'V' && set.has('OUT') && set.has('GND') && Math.abs(rd.value) > 0.01) return { id: 'divider-out', text: `${rd.value.toFixed(3)} V across the fixed resistor: the divider's output, V = 3.3 × R_fixed ÷ (R_sensor + R_fixed). This is what the microcontroller reads.` };
    return null;
  },
};

// ---------------------------------------------------------------------------------------------
// 04 the arm and its electrodes
// ---------------------------------------------------------------------------------------------
const armScene = {
  id: 'ecg', name: 'Forearm',
  init: () => ({ design: { electrode: 'steel', size: 2, fit: 'snug', lead: 'bare', ref: 'none' }, sweaty: false, moving: false }),
  pads(st) {
    const out = [{ id: 'E1', label: 'electrode 1', node: 'E1', x: 210, y: 300, surface: 'metal' }, { id: 'E2', label: 'electrode 2', node: 'E2', x: 400, y: 300, surface: 'metal' }];
    if (st.design.ref !== 'none') out.push({ id: 'E3', label: 'reference electrode', node: 'E3', x: 305, y: 352, surface: 'metal' });
    return out;
  },
  surfaces: () => [],
  circuit(st) {
    const Z = M.electrodeZ(st.design, { sweaty: st.sweaty });
    const parts = [{ kind: 'R', a: 'E1', b: 'BODY', ohm: Z }, { kind: 'R', a: 'BODY', b: 'E2', ohm: Z + M.ECG.bodyOhm }];
    if (st.design.ref !== 'none') parts.push({ kind: 'R', a: 'E3', b: 'BODY', ohm: Z + M.ECG.bodyOhm / 2 });
    return { circ: { nodes: ['E1', 'E2', 'E3', 'BODY'], parts }, map: {} };
  },
  animating: () => true,
  draw(st, live) {
    const d = st.design, e = M.ELECTRODES[d.electrode], m = M.ecgModel(d, { sweaty: st.sweaty, moving: st.moving });
    const t = live?.t || 0, wob = st.moving ? 6 * Math.sin(t * 2 * Math.PI * 0.7) : 0;
    let s = rect(40, 30, 520, 132, { rx: 6, fill: C.bg, stroke: C.line });
    s += Tdim(52, 50, 'what the amplifier sees, last 1.5 s');
    // the trace: scaled to ±2 mV
    const pts = [], W = 500, x0 = 50;
    const scale = 1 / 2e-3 * 50;
    if (m.floating) s += line(x0, 42, x0 + W, 42, { stroke: C.petrol, 'stroke-width': 2 }) + Tdim(300, 104, 'stuck at the rail: nothing ties the body to ground', { anchor: 'middle' });
    else { for (let i = 0; i <= 900; i++) { const tt = t - 1.5 + 1.5 * i / 900; pts.push({ x: x0 + W * i / 900, y: 100 - clamp(M.ecgSample(tt, m, st.moving) * scale, -58, 58) }); } s += path(poly(pts), { stroke: C.petrol, 'stroke-width': 1.3 }); }
    s += Tdim(548, 156, m.floating ? 'saturated' : `SNR ${Number.isFinite(m.snr) ? m.snr.toFixed(1) : '—'} dB`, { anchor: 'end' });
    // the forearm
    s += path(`M40,${250 + wob} C200,${232 + wob} 420,${236 + wob} 560,${256 + wob} L560,${366 + wob} C420,${384 + wob} 200,${384 + wob} 40,${372 + wob} Z`, { fill: C.skin, stroke: C.faint, 'stroke-width': 1.5 });
    s += path(`M90,${246 + wob} L520,${250 + wob} L520,${372 + wob} L90,${376 + wob} Z`, { fill: C.bg, 'fill-opacity': d.fit === 'compression' ? 0.28 : d.fit === 'snug' ? 0.18 : 0.08, stroke: C.line, 'stroke-dasharray': d.fit === 'loose' ? '6 4' : null });
    const er = 6 + 5 * +d.size, ecol = d.electrode === 'gel' ? C.seafoam : d.electrode === 'silver' ? C.silver : C.steel;
    for (const p of this.pads(st)) s += circ(p.x, p.y + wob, er, { fill: ecol, 'fill-opacity': 0.6, stroke: ecol }) + pad(p.x, p.y + wob, { r: 7 });
    if (st.sweaty) for (const [x, y] of [[150, 290], [270, 330], [350, 280], [470, 320], [240, 270]]) s += path(`M${x},${y - 6 + wob} C${x + 4},${y + wob} ${x + 4},${y + 4 + wob} ${x},${y + 4 + wob} C${x - 4},${y + 4 + wob} ${x - 4},${y + wob} ${x},${y - 6 + wob}`, { fill: C.seafoam, 'fill-opacity': 0.7 });
    s += Tdim(300, 410, `${e.name.toLowerCase()}, ${d.size} cm · ${M.FITS[d.fit].name.toLowerCase()} · ${st.sweaty ? 'sweaty' : 'dry'} · ${st.moving ? 'moving' : 'still'}`, { anchor: 'middle' });
    return s;
  },
  react: () => [],
  controls: [
    { id: 'move', label: st => st.moving ? 'Hold the arm still' : 'Move the arm', press: st => { st.moving = !st.moving; } },
    { id: 'sweat', label: st => st.sweaty ? 'Back to dry skin' : 'Work up a sweat', press: st => { st.sweaty = !st.sweaty; } },
  ],
  explain(x) {
    const { reading: rd, meter, hits } = x, set = new Set([hits.red?.node, hits.black?.node]);
    if (meter.mode === 'ohm' && set.has('E1') && set.has('E2') && rd.ohms != null) return { id: 'electrode-ohm', text: `${M.fmtOhm(rd.ohms)} from one electrode, through the arm, to the other: almost all of it is the two skin contacts, not the arm. ${x.ts.sweaty ? 'Sweat has wetted them.' : 'Dry skin: work up a sweat and measure again.'}` };
    return null;
  },
};

// ---------------------------------------------------------------------------------------------
// 05 the wash test
// ---------------------------------------------------------------------------------------------
const washScene = {
  id: 'wash', name: 'Wash test',
  init: () => ({ design: { trace: 'silver', encap: 'none', stitch: 'straight', connector: 'solder' }, n: 0, spin: 0 }),
  pads: () => [
    { id: 'W1', label: 'connector end', node: 'W1', x: 76, y: 210, surface: 'metal' },
    { id: 'W2', label: 'sensor-pad end', node: 'W2', x: 352, y: 210, surface: 'metal' },
  ],
  surfaces: () => [],
  circuit(st) {
    const m = M.washModel(st.design), R = m.R(st.n);
    return { circ: { nodes: ['W1', 'W2'], parts: Number.isFinite(R) ? [{ kind: 'R', a: 'W1', b: 'W2', ohm: R }] : [] }, map: {} };
  },
  animating: st => st.spin > 0,
  draw(st) {
    const d = st.design, t = M.WASH_TRACES[d.trace], e = M.ENCAPS[d.encap], m = M.washModel(d);
    let s = rect(40, 120, 340, 180, { rx: 8, fill: C.raised, stroke: C.hair }) + Tdim(52, 324, 'test swatch, a 30 cm trace'); // under the swatch: the probes come down from above
    const col = d.trace === 'steel' ? C.steel : d.trace === 'agcu' ? C.copper : C.silver;
    if (!t.stitched) s += rect(88, 205, 252, 10, { rx: 2, fill: col });
    else if (d.stitch === 'meander') { const pts = []; for (let i = 0; i <= 24; i++) pts.push({ x: 88 + i * 10.5, y: 210 + (i % 2 ? -10 : 10) }); s += path(poly(pts), { stroke: col, 'stroke-width': 2.4 }); }
    else { s += path('M88,210 L340,210', { stroke: col, 'stroke-width': 2.6, 'stroke-dasharray': d.stitch === 'straight' ? '9 4' : null }); if (d.stitch === 'couched') for (let x = 96; x < 340; x += 16) s += line(x, 202, x, 218, { stroke: C.dim, 'stroke-width': 1.2 }); }
    if (e.sealed) s += rect(70, 186, 300, 48, { rx: 10, fill: C.seafoam, 'fill-opacity': 0.12, stroke: C.seafoam, 'stroke-width': 1, 'stroke-dasharray': d.encap === 'silicone' ? '2 3' : null });
    s += Tdim(52, 270, t.name.toLowerCase()) + Tdim(52, 290, e.name.toLowerCase());
    s += pad(76, 210, { r: 10 }) + Tdim(76, 246, M.CONNECTORS[d.connector].name.split(' ').slice(-1)[0], { anchor: 'middle' }) + pad(352, 210, { r: 8 });
    if (st.n >= m.openAt) { const trace = m.openAt === m.traceOpenAt, bx = trace ? 214 : 96; s += path(`M${bx - 9},199 L${bx + 9},221 M${bx + 9},199 L${bx - 9},221`, { stroke: C.ink, 'stroke-width': 3, 'stroke-linecap': 'round' }) + T(bx, 186, trace ? 'open' : 'joint open', { anchor: 'middle' }); }
    // the machine
    s += rect(420, 90, 140, 240, { rx: 12, fill: C.bg, stroke: C.line, 'stroke-width': 1.5 }) + circ(490, 220, 50, { fill: C.raised, stroke: C.line, 'stroke-width': 3 });
    const a = st.spin * 9;
    for (let i = 0; i < 3; i++) { const q = a + i * 2.094; s += line(490, 220, 490 + 40 * Math.cos(q), 220 + 40 * Math.sin(q), { stroke: C.faint, 'stroke-width': 2 }); }
    s += T(490, 122, `${st.n} washes`, { anchor: 'middle' }) + Tdim(490, 310, '40 °C, detergent', { anchor: 'middle' });
    return s;
  },
  react(st, live, dt) { if (st.spin > 0) st.spin = Math.max(0, st.spin - dt); return []; },
  controls: [
    { id: 'wash5', label: st => st.n >= M.WASH.washes ? 'Washed 30 times' : 'Wash it 5 times', press: st => { if (st.n < M.WASH.washes) { st.n += 5; st.spin = 1.2; } } },
    { id: 'fresh', label: () => 'Start with a new swatch', press: st => { st.n = 0; st.spin = 0; } },
  ],
  explain(x) {
    const { reading: rd, meter, hits, ts } = x, set = new Set([hits.red?.node, hits.black?.node]);
    if (meter.mode === 'ohm' && set.has('W1') && set.has('W2')) return rd.range == null
      ? { id: 'wash-open', text: `OL after ${ts.n} washes: the trace or its joint has opened.` }
      : { id: 'wash-ohm', text: `${M.fmtOhm(rd.ohms)} end to end after ${ts.n} washes. Write it down, wash it again, and compare: the change is the test.` };
    return null;
  },
};

// ---------------------------------------------------------------------------------------------
// 06 the sewn LED
// ---------------------------------------------------------------------------------------------
const ledmScene = {
  id: 'ledm', name: 'Sewn LED',
  init: () => ({ design: { cell: 'coin', colour: 'blue', thread: 'silver', len: 1.0, resistor: 100 }, sw: true }),
  pads: () => [
    { id: 'c+', label: 'cell +', node: 'n1', x: 120, y: 120, surface: 'metal' },
    { id: 's1', label: 'switch, left', node: 'n1b', x: 255, y: 92, surface: 'metal' },
    { id: 's2', label: 'switch, right', node: 'n2', x: 345, y: 92, surface: 'metal' },
    { id: 'r1', label: 'resistor, top', node: 'n2', x: 480, y: 140, surface: 'metal' },
    { id: 'r2', label: 'resistor, bottom', node: 'n3', x: 480, y: 250, surface: 'metal' },
    { id: 'la', label: 'LED +', node: 'n3', x: 380, y: 330, surface: 'metal' },
    { id: 'lk', label: 'LED −', node: 'n4', x: 260, y: 330, surface: 'metal' },
    { id: 'c-', label: 'cell −', node: 'n5', x: 120, y: 260, surface: 'metal' },
  ],
  surfaces: () => [],
  circuit: st => ({ circ: M.ledCircuit(st.design, { sw: st.sw }), map: {} }),
  draw(st, live) {
    const d = st.design, c = M.CELLS[d.cell], led = M.LED_COLOURS[d.colour];
    const lit = live?.sol ? live.sol.ledOn.has(3) : false, I = lit ? P.partCurrent(live.circ2, live.sol, 3) : 0;
    let s = rect(40, 40, 520, 340, { rx: 10, fill: C.raised, stroke: C.hair });
    const th = { stroke: d.thread === 'steel' ? C.steel : C.silver, 'stroke-width': 3, 'stroke-dasharray': '8 4', 'stroke-linecap': 'round' };
    s += path('M120,120 L120,92 L255,92', th) + path('M345,92 L480,92 L480,140', { ...th, 'stroke-dasharray': null, stroke: C.faint }) + path('M480,250 L480,330 L380,330', { ...th, 'stroke-dasharray': null, stroke: C.faint }) + path('M260,330 L120,330 L120,260', th);
    s += Tdim(188, 82, `thread ${Math.round(d.len * 50)} cm`, { anchor: 'middle' }) + Tdim(190, 350, `thread ${Math.round(d.len * 50)} cm`, { anchor: 'middle' });
    s += rect(70, 150, 100, 80, { rx: d.cell === 'coin' ? 40 : 8, fill: C.silver, 'fill-opacity': 0.25, stroke: C.silver, 'stroke-width': 2 }) + T(120, 186, c.name.split(' ')[0], { anchor: 'middle' }) + T(120, 204, `${c.v} V`, { anchor: 'middle' });
    s += rect(262, 76, 76, 32, { rx: 6, fill: C.bg, stroke: C.line, 'stroke-width': 1.5 }) + rect(st.sw ? 300 : 270, 82, 30, 20, { rx: 4, fill: C.ink2 }) + Tdim(300, 130, st.sw ? 'switch on' : 'switch off', { anchor: 'middle' });
    if (+d.resistor) s += rect(468, 162, 24, 66, { rx: 6, fill: C.ceramic, stroke: C.bg, 'stroke-width': 1.5 }) + T(504, 200, `${d.resistor} Ω`);
    else s += line(480, 140, 480, 250, { stroke: C.faint, 'stroke-width': 3 }) + Tdim(504, 200, 'no resistor');
    const glow = lit ? clamp(I / 0.015, 0.25, 1) : 0;
    s += path('M300,318 L340,330 L300,342 Z', { fill: lit ? C.mint : 'none', 'fill-opacity': glow, stroke: lit ? C.mint : C.dim, 'stroke-width': 1.5 }) + line(340, 316, 340, 344, { stroke: lit ? C.mint : C.dim, 'stroke-width': 2 });
    if (lit) for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i - 2.5) * 0.35; s += line(320 + 26 * Math.cos(a), 330 + 26 * Math.sin(a), 320 + (26 + 16 * glow) * Math.cos(a), 330 + (26 + 16 * glow) * Math.sin(a), { stroke: C.mint, 'stroke-width': 2, 'stroke-linecap': 'round' }); }
    s += T(320, 372, `${led.name.toLowerCase()} LED · ${lit ? (I * 1000).toFixed(1) + ' mA' : 'dark'}`, { anchor: 'middle' });
    for (const p of this.pads(st)) s += pad(p.x, p.y, { r: 8 });
    return s;
  },
  react: () => [],
  controls: [{ id: 'sw', label: st => st.sw ? 'Slide the switch off' : 'Slide the switch on', press: st => { st.sw = !st.sw; } }],
  explain(x) {
    const { reading: rd, meter, hits } = x, set = new Set([hits.red?.node, hits.black?.node]);
    if (meter.mode === 'ohm' && ((set.has('n1') && set.has('n1b')) || (set.has('n4') && set.has('n5'))) && rd.ohms != null) return { id: 'ohm-thread', text: `${M.fmtOhm(rd.ohms)} along one thread trace: Ω/m × length. In this circuit it adds to the resistor, so it limits the LED's current too.` };
    return null;
  },
};

export const SCENES = { break: sleeveScene, stretch: stretchScene, ecg: armScene, wash: washScene, ledm: ledmScene };
