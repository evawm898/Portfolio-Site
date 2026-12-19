// smart-textiles-bench-targets.js — what the probes can touch on The Bench. Each target is a drawing in its own
// 600 × 420 box, the places a probe tip can land (pads, a stitched trace, a fabric patch, skin), and the circuit
// those places belong to. PURE apart from building SVG strings, so the gate can build every circuit in Node.
//
// A target: { id, name, init(), pads(st), surfaces(st), circuit(st, probes) -> { circ, map }, draw(st, live),
//   react(st, live, dt) -> [events], controls: [{ id, label(st), press(st) }] }
// probes: { red: hit | null, black: hit | null }, a hit = { node, surface, x, y, s?, pad? }.
// live: { sol (the circuit WITH the meter in it, solved), circ2, reading, t (seconds), run? }

import { C, el, path, rect, circ, line, txt, mix, clamp, poly, f1 } from './smart-textiles-core.js';
import * as P from './smart-textiles-bench-physics.js';

export const BOX = { w: 600, h: 420 };
const T = (x, y, s, o = {}) => txt(x, y, s, { size: 15, fill: C.ink2, ...o });
const Tdim = (x, y, s, o = {}) => txt(x, y, s, { size: 15, fill: C.dim, ...o });
const pad = (x, y, o = {}) => circ(x, y, o.r || 9, { fill: o.fill || C.silver, stroke: C.bg, 'stroke-width': 2 }) + circ(x, y, (o.r || 9) - 4, { fill: 'none', stroke: C.line, 'stroke-width': 1 });

// ---------------------------------------------------------------------------------------------
// the power bank (and its USB breakout pads)
// ---------------------------------------------------------------------------------------------
const bankTarget = {
  id: 'bank', name: 'Power bank',
  init: () => ({ on: true, idle: 0, tripped: false }),
  pads: () => [
    { id: 'B+', label: 'bank +', node: 'B+', x: 400, y: 150, surface: 'metal' },
    { id: 'B-', label: 'bank −', node: 'B-', x: 400, y: 250, surface: 'metal' },
  ],
  surfaces: () => [],
  circuit(st) {
    return { circ: { nodes: ['B+', 'B-'], parts: [{ kind: 'V', p: 'B+', n: 'B-', volts: st.on && !st.tripped ? P.BANK.vOpen : 0, ohm: P.BANK.rOhm }] }, map: {} };
  },
  draw(st, live) {
    let s = rect(80, 90, 210, 240, { rx: 22, fill: C.raised, stroke: C.line, 'stroke-width': 2 });
    s += T(185, 130, 'USB power bank', { anchor: 'middle' }) + Tdim(185, 152, '5 V · 5000 mAh · 2 A', { anchor: 'middle' });
    // charge LEDs
    for (let i = 0; i < 4; i++) s += circ(150 + i * 22, 190, 5, { fill: st.on && !st.tripped ? C.mint : C.line });
    s += Tdim(185, 222, st.tripped ? '! protection cut the output' : st.on ? 'on' : 'off: press the button', { anchor: 'middle' });
    // button
    s += circ(185, 290, 16, { fill: C.bg, stroke: C.line, 'stroke-width': 2 }) + Tdim(185, 295, 'btn', { anchor: 'middle', size: 15 });
    // USB cable to a breakout board
    s += path('M290,200 C330,200 330,200 360,200', { stroke: C.faint, 'stroke-width': 6, 'stroke-linecap': 'round' });
    s += rect(360, 110, 120, 180, { rx: 8, fill: C.bg, stroke: C.line, 'stroke-width': 1.5 });
    s += Tdim(420, 132, 'USB breakout', { anchor: 'middle', size: 15 });
    s += pad(400, 150) + T(420, 156, '+ (VBUS)') + pad(400, 250) + T(420, 256, '− (GND)');
    const I = live?.sol ? Math.abs(P.partCurrent(live.circ2, live.sol, 0)) : 0;
    if (I > 0.005) s += Tdim(420, 312, `${I < 1 ? Math.round(I * 1000) + ' mA' : I.toFixed(2) + ' A'} flowing`, { anchor: 'middle' });
    return s;
  },
  react(st, live, dt) {
    const ev = [];
    const I = live?.sol ? Math.abs(P.partCurrent(live.circ2, live.sol, 0)) : 0;
    if (st.on && !st.tripped && I > P.BANK.iTrip) { st.tripped = true; ev.push('bank-trip'); }
    if (st.on && !st.tripped) { st.idle = I < P.BANK.iAutoOff ? st.idle + dt : 0; if (st.idle > 25) { st.on = false; st.idle = 0; ev.push('bank-off'); } }
    return ev;
  },
  controls: [{ id: 'bank-btn', label: st => st.tripped || !st.on ? 'Press the bank’s button (on)' : 'Press the bank’s button (off)', press: st => { if (st.tripped) { st.tripped = false; st.on = true; } else st.on = !st.on; st.idle = 0; } }],
};

// ---------------------------------------------------------------------------------------------
// a garment swatch: a silver-plated electrode patch, its stitched stainless trace, and the snap it runs to
// ---------------------------------------------------------------------------------------------
const TRACE = [{ x: 470, y: 330 }, { x: 470, y: 280 }, { x: 330, y: 280 }, { x: 330, y: 230 }, { x: 470, y: 230 }, { x: 470, y: 180 }, { x: 330, y: 180 }, { x: 330, y: 150 }];
const PATCH = { x: 90, y: 90, w: 180, h: 180 };
export const GARMENT = { traceM: 0.3, traceOhmPerM: 30, patchOhmSq: 0.1, tipRadiusM: 0.0005, pxPerM: 1000 };
const cumOf = pts => { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)); return c; };
const TCUM = cumOf(TRACE), TLEN = TCUM[TCUM.length - 1];
export function pointAt(pts, cum, u) {
  const d = clamp(u) * cum[cum.length - 1]; let i = 1; while (i < cum.length - 1 && cum[i] < d) i++;
  const k = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1); return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * k };
}
export function nearestOnPoly(pts, cum, x, y) {
  let best = { d: Infinity };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
    const k = clamp(((x - a.x) * dx + (y - a.y) * dy) / L2), px = a.x + dx * k, py = a.y + dy * k, d = Math.hypot(x - px, y - py);
    if (d < best.d) best = { d, x: px, y: py, s: (cum[i - 1] + k * Math.sqrt(L2)) / cum[cum.length - 1] };
  }
  return best;
}
const garmentTarget = {
  id: 'garment', name: 'Garment swatch',
  init: () => ({}),
  pads: () => [{ id: 'snap', label: 'snap', node: 'SN', x: 470, y: 352, surface: 'metal' }],
  surfaces: () => [
    { kind: 'poly', id: 'trace', label: 'trace', surface: 'thread', locate: (x, y) => { const n = nearestOnPoly(TRACE, TCUM, x, y); return { d: n.d, x: n.x, y: n.y, s: n.s }; }, at: u => pointAt(TRACE, TCUM, u) },
    { kind: 'rect', id: 'patch', label: 'electrode patch', surface: 'fabric', locate: (x, y) => { const cx = clamp(x, PATCH.x + 6, PATCH.x + PATCH.w - 6), cy = clamp(y, PATCH.y + 6, PATCH.y + PATCH.h - 6); return { d: Math.hypot(x - cx, y - cy), x: cx, y: cy }; }, at: u => ({ x: PATCH.x + PATCH.w * u, y: PATCH.y + PATCH.h * u }) },
  ],
  // snap (s = 0 end of the trace) → trace → J where the trace meets the patch → the patch, as a star from J
  circuit(st, probes) {
    const parts = [], nodes = ['SN', 'J'], map = {};
    const onTrace = [], onPatch = [];
    for (const k of ['red', 'black']) { const h = probes[k]; if (!h) continue; if (h.pad === 'snap') map[k] = 'SN'; else if (h.surf === 'trace') onTrace.push([k, h.s]); else if (h.surf === 'patch') onPatch.push([k, h]); }
    // the trace runs from the snap (s = 0 at the snap end, the polyline's first point) to J (s = 1)
    onTrace.sort((a, b) => a[1] - b[1]);
    let prev = 'SN', prevS = 0;
    for (const [k, s] of onTrace) { const id = 'T@' + k; nodes.push(id); parts.push({ kind: 'R', a: prev, b: id, ohm: Math.max(GARMENT.traceOhmPerM * GARMENT.traceM * (s - prevS), 1e-6) }); prev = id; prevS = s; map[k] = id; }
    parts.push({ kind: 'R', a: prev, b: 'J', ohm: Math.max(GARMENT.traceOhmPerM * GARMENT.traceM * (1 - prevS), 1e-6) });
    const J = { x: PATCH.x + PATCH.w, y: TRACE[TRACE.length - 1].y };
    for (const [k, h] of onPatch) {
      const id = 'F@' + k, d = Math.max(Math.hypot(h.x - J.x, h.y - J.y) / GARMENT.pxPerM * 0.6, GARMENT.tipRadiusM * 2);
      nodes.push(id); parts.push({ kind: 'R', a: id, b: 'J', ohm: GARMENT.patchOhmSq / (2 * Math.PI) * Math.log(d / GARMENT.tipRadiusM) }); map[k] = id;
    }
    return { circ: { nodes, parts }, map };
  },
  draw() {
    let s = rect(40, 40, 520, 340, { rx: 10, fill: C.raised, stroke: C.hair });
    s += Tdim(56, 66, 'sleeve swatch, polyester knit', { size: 15 });
    // patch: a silver-plated ripstop, drawn with its weave
    s += rect(PATCH.x, PATCH.y, PATCH.w, PATCH.h, { rx: 4, fill: mix(C.raised, C.silver, 0.35), stroke: C.silver, 'stroke-width': 1.5 });
    for (let i = 1; i < 12; i++) s += line(PATCH.x + i * 15, PATCH.y + 3, PATCH.x + i * 15, PATCH.y + PATCH.h - 3, { stroke: C.silver, 'stroke-opacity': 0.35, 'stroke-width': 0.8 }) + line(PATCH.x + 3, PATCH.y + i * 15, PATCH.x + PATCH.w - 3, PATCH.y + i * 15, { stroke: C.silver, 'stroke-opacity': 0.35, 'stroke-width': 0.8 });
    s += T(PATCH.x, PATCH.y + PATCH.h + 24, 'electrode patch') + Tdim(PATCH.x, PATCH.y + PATCH.h + 42, 'silver-plated ripstop', { size: 15 });
    // the trace: a running stitch of stainless thread
    s += path(poly(TRACE) + `L${PATCH.x + PATCH.w},${TRACE[TRACE.length - 1].y}`, { stroke: C.steel, 'stroke-width': 3.2, 'stroke-dasharray': '9 4', 'stroke-linecap': 'round' });
    s += T(345, 122, 'stitched trace') + Tdim(345, 140, 'stainless, 30 cm', { size: 15 });
    s += pad(470, 352, { r: 11 }) + T(492, 357, 'snap');
    return s;
  },
  react: () => [],
  controls: [],
};

// ---------------------------------------------------------------------------------------------
// your hands
// ---------------------------------------------------------------------------------------------
const handPath = (x, flip) => {
  const k = flip ? -1 : 1, X = v => x + k * v;
  return `M${X(0)},400 L${X(0)},260 C${X(0)},230 ${X(-6)},220 ${X(-6)},200 L${X(-6)},120 C${X(-6)},104 ${X(14)},104 ${X(14)},120 L${X(14)},190 L${X(20)},190 L${X(20)},92 C${X(20)},76 ${X(42)},76 ${X(42)},92 L${X(42)},190 L${X(48)},190 L${X(48)},104 C${X(48)},88 ${X(70)},88 ${X(70)},104 L${X(70)},200 L${X(76)},200 L${X(76)},132 C${X(76)},118 ${X(96)},118 ${X(96)},132 L${X(96)},270 C${X(96)},300 ${X(84)},320 ${X(84)},340 L${X(84)},400 Z`;
};
const handsTarget = {
  id: 'hands', name: 'Your hands',
  init: () => ({ moist: 'dry' }),
  pads: () => [
    { id: 'HL', label: 'left fingertip', node: 'HL', x: 171, y: 96, surface: 'skin' },
    { id: 'HR', label: 'right fingertip', node: 'HR', x: 429, y: 96, surface: 'skin' },
  ],
  surfaces: () => [],
  circuit: () => ({ circ: { nodes: ['HL', 'HR'], parts: [{ kind: 'R', a: 'HL', b: 'HR', ohm: P.BODY_INTERNAL_OHM }] }, map: {} }),
  draw(st) {
    let s = path(handPath(140, false), { fill: C.skin, stroke: C.faint, 'stroke-width': 1.5 }) + path(handPath(460, true), { fill: C.skin, stroke: C.faint, 'stroke-width': 1.5 });
    s += T(300, 370, st.moist === 'dry' ? 'dry hands' : 'sweaty hands, after a run', { anchor: 'middle' });
    if (st.moist === 'sweaty') for (const [x, y] of [[166, 120], [178, 150], [436, 128], [420, 160], [200, 180], [400, 190]]) s += path(`M${x},${y - 6} C${x + 4},${y} ${x + 4},${y + 4} ${x},${y + 4} C${x - 4},${y + 4} ${x - 4},${y} ${x},${y - 6}`, { fill: C.seafoam, 'fill-opacity': 0.7 });
    s += Tdim(300, 392, 'one probe on each fingertip', { anchor: 'middle', size: 15 });
    return s;
  },
  react: () => [],
  controls: [{ id: 'moist', label: st => st.moist === 'dry' ? 'Go for a run (sweaty hands)' : 'Dry your hands', press: st => { st.moist = st.moist === 'dry' ? 'sweaty' : 'dry'; } }],
};

// ---------------------------------------------------------------------------------------------
// a sewn LED circuit: coin cell, slide switch, resistor, LED
// ---------------------------------------------------------------------------------------------
export const LEDCIRC = { cellV: 3.0, cellOhm: 12, rOhm: 68, vf: 1.9, ledOhm: 10 };
const ledTarget = {
  id: 'led', name: 'LED circuit',
  init: () => ({ sw: true }),
  pads: () => [
    { id: 'c+', label: 'cell +', node: 'n1', x: 120, y: 120, surface: 'metal' },
    { id: 's1', label: 'switch, left', node: 'n1', x: 255, y: 92, surface: 'metal' },
    { id: 's2', label: 'switch, right', node: 'n2', x: 345, y: 92, surface: 'metal' },
    { id: 'r1', label: 'resistor, top', node: 'n2', x: 480, y: 140, surface: 'metal' },
    { id: 'r2', label: 'resistor, bottom', node: 'n3', x: 480, y: 250, surface: 'metal' },
    { id: 'la', label: 'LED +', node: 'n3', x: 380, y: 330, surface: 'metal' },
    { id: 'lk', label: 'LED −', node: 'n4', x: 260, y: 330, surface: 'metal' },
    { id: 'c-', label: 'cell −', node: 'n4', x: 120, y: 260, surface: 'metal' },
  ],
  surfaces: () => [],
  circuit(st) {
    const parts = [
      { kind: 'V', p: 'n1', n: 'n4', volts: LEDCIRC.cellV, ohm: LEDCIRC.cellOhm },
      { kind: 'R', a: 'n2', b: 'n3', ohm: LEDCIRC.rOhm },
      { kind: 'LED', a: 'n3', b: 'n4', vf: LEDCIRC.vf, ohm: LEDCIRC.ledOhm },
    ];
    if (st.sw) parts.push({ kind: 'R', a: 'n1', b: 'n2', ohm: 0.05 });
    return { circ: { nodes: ['n1', 'n2', 'n3', 'n4'], parts }, map: {} };
  },
  draw(st, live) {
    const lit = live?.sol ? live.sol.ledOn.has(2) : false;
    const I = lit ? P.partCurrent(live.circ2, live.sol, 2) : 0;
    let s = rect(40, 40, 520, 340, { rx: 10, fill: C.raised, stroke: C.hair });
    const th = { stroke: C.steel, 'stroke-width': 3, 'stroke-dasharray': '8 4', 'stroke-linecap': 'round' };
    s += path('M120,120 L120,92 L255,92', th) + path('M345,92 L480,92 L480,140', th) + path('M480,250 L480,330 L380,330', th) + path('M260,330 L120,330 L120,260', th);
    // coin cell
    s += circ(120, 190, 52, { fill: C.silver, 'fill-opacity': 0.25, stroke: C.silver, 'stroke-width': 2 }) + T(120, 186, 'coin', { anchor: 'middle' }) + T(120, 204, 'cell 3 V', { anchor: 'middle' });
    // switch
    s += rect(262, 76, 76, 32, { rx: 6, fill: C.bg, stroke: C.line, 'stroke-width': 1.5 }) + rect(st.sw ? 300 : 270, 82, 30, 20, { rx: 4, fill: C.ink2 });
    s += Tdim(300, 130, st.sw ? 'switch on' : 'switch off', { anchor: 'middle' });
    // resistor
    s += rect(468, 162, 24, 66, { rx: 6, fill: C.ceramic, stroke: C.bg, 'stroke-width': 1.5 }) + T(504, 200, '68 Ω');
    // LED
    s += path('M300,318 L340,330 L300,342 Z', { fill: lit ? C.mint : 'none', stroke: lit ? C.mint : C.dim, 'stroke-width': 1.5 }) + line(340, 316, 340, 344, { stroke: lit ? C.mint : C.dim, 'stroke-width': 2 });
    if (lit) for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i - 2.5) * 0.35; s += line(320 + 26 * Math.cos(a), 330 + 26 * Math.sin(a), 320 + 40 * Math.cos(a), 330 + 40 * Math.sin(a), { stroke: C.mint, 'stroke-width': 2, 'stroke-linecap': 'round' }); }
    s += T(320, 370, lit ? `LED lit · ${(I * 1000).toFixed(1)} mA` : 'LED dark', { anchor: 'middle' });
    for (const p of this.pads(st)) s += pad(p.x, p.y, { r: 8 });
    return s;
  },
  react: () => [],
  controls: [{ id: 'sw', label: st => st.sw ? 'Slide the switch off' : 'Slide the switch on', press: st => { st.sw = !st.sw; } }],
};

// ---------------------------------------------------------------------------------------------
// the heated glove panel (mission 1): bank — cable — snap — panel — back
// ---------------------------------------------------------------------------------------------
export const PANEL = { x: 300, y: 70, s: 230 };
export function heaterLayout(d) {
  // the yarn paths across the panel: N lines between two bus bars (or one zig-zag between the two pads)
  const N = +d.lines, L = +d.len, per = L / N, passes = Math.max(1, Math.round(per / P.BRIEF.panelM));
  const { x, y, s } = PANEL, x0 = x + 14, x1 = x + s - 14, band = (s - 20) / N, lines = [];
  for (let i = 0; i < N; i++) {
    const top = y + 10 + i * band, h = band, pts = [];
    if (passes === 1) { pts.push({ x: x0, y: top + h / 2 }, { x: x1, y: top + h / 2 }); }
    else for (let k = 0; k < passes; k++) { const yy = top + h * (k + 0.5) / passes; const a = k % 2 ? x1 : x0, b = k % 2 ? x0 : x1; if (k) pts.push({ x: a, y: yy }); else pts.push({ x: a, y: yy }); pts.push({ x: b, y: yy }); }
    lines.push(pts);
  }
  return { lines, passes };
}
const heaterTarget = {
  id: 'heater', name: 'Glove panel',
  init: () => ({ design: { yarn: 'steel', lines: 1, len: 1.5, insulation: 'tpu', joint: 'snap' }, on: false, snapped: false, temp: null, tripped: false }),
  pads: () => [
    { id: 'B+', label: 'bank +', node: 'B+', x: 70, y: 300, surface: 'metal' },
    { id: 'B-', label: 'bank −', node: 'B-', x: 70, y: 360, surface: 'metal' },
    { id: 'S1', label: 'snap, cable side', node: 'S1', x: 200, y: 172, surface: 'metal' },
    { id: 'S2', label: 'snap, glove side', node: 'S2', x: 236, y: 172, surface: 'metal' },
    { id: 'P+', label: 'panel +', node: 'P+', x: 290, y: 330, surface: 'metal' },
    { id: 'P-', label: 'panel −', node: 'P-', x: 545, y: 330, surface: 'metal' },
  ],
  surfaces: () => [],
  circuit: st => ({ circ: P.heaterCircuit(st.design, { on: st.on && !st.tripped, snapped: st.snapped }), map: {} }),
  draw(st, live) {
    const d = st.design, y = P.YARNS[d.yarn], ins = P.INSULATION[d.insulation];
    const { x, y: py, s } = PANEL;
    const T0 = st.temp ?? P.heaterRun(d).t0, k = clamp((T0 - 25) / 20);
    let out = '';
    // the bank
    out += rect(20, 250, 100, 150, { rx: 14, fill: C.raised, stroke: C.line, 'stroke-width': 2 }) + Tdim(70, 274, 'bank', { anchor: 'middle' });
    out += circ(70, 330, 0, {}) + circ(100, 386, 5, { fill: st.on && !st.tripped ? C.mint : C.line });
    out += pad(70, 300) + Tdim(94, 305, '+', { size: 15 }) + pad(70, 360) + Tdim(94, 365, '−', { size: 15 });
    // cable: bank + → snap S1; return from panel − → bank −
    out += path('M70,300 C70,200 120,172 200,172', { stroke: C.faint, 'stroke-width': 5, 'stroke-linecap': 'round' });
    out += path(`M545,330 C545,400 300,405 120,385`, { stroke: C.faint, 'stroke-width': 5, 'stroke-linecap': 'round' });
    // snap: two halves, together or apart
    const gap = st.snapped ? 0 : 1;
    out += circ(200 + 8 * (1 - gap), 172, 13, { fill: C.silver, stroke: C.bg, 'stroke-width': 2 }) + circ(236 - 8 * (1 - gap), 172, 13, { fill: C.silver, 'fill-opacity': 0.8, stroke: C.bg, 'stroke-width': 2 });
    out += Tdim(218, 150, st.snapped ? 'snap closed' : 'snap open', { anchor: 'middle', size: 15 });
    out += path(`M236,172 C270,172 290,220 290,330`, { stroke: y.enamel ? C.copper : C.steel, 'stroke-width': 2.4, 'stroke-dasharray': '7 4' });
    // the glove panel, tinted by temperature: indigo cool → plum hot
    if (d.insulation === 'fleece') out += rect(x - 8, py - 8, s + 16, s + 16, { rx: 14, fill: 'none', stroke: C.dim, 'stroke-width': 1, 'stroke-dasharray': '2 3' });
    out += rect(x, py, s, s, { rx: 10, fill: mix(C.indigo, C.plum, k), 'fill-opacity': 0.22 + 0.4 * k, stroke: ins.sealed ? C.seafoam : C.line, 'stroke-width': ins.sealed ? 2 : 1 });
    const N = +d.lines, col = d.yarn === 'carbon' ? C.carbon : d.yarn === 'silver' ? C.silver : d.yarn === 'steel' ? C.steel : C.copper;
    const lay = heaterLayout(d);
    if (N > 1) out += line(x + 8, py + 8, x + 8, py + s - 8, { stroke: C.silver, 'stroke-width': 5 }) + line(x + s - 8, py + 8, x + s - 8, py + s - 8, { stroke: C.silver, 'stroke-width': 5 });
    for (const pts of lay.lines) out += path(poly(pts), { stroke: col, 'stroke-width': d.yarn === 'carbon' ? 3.4 : 2.2, 'stroke-linejoin': 'round', ...(d.yarn === 'carbon' ? { 'stroke-opacity': 1 } : {}) }) + (d.yarn === 'carbon' ? path(poly(pts), { stroke: C.dim, 'stroke-width': 0.6 }) : '');
    // current dots while it runs
    const I = st.on && live?.sol ? Math.abs(P.partCurrent(live.circ2, live.sol, 3)) : 0;
    if (I > 0.01) for (const pts of lay.lines) { const cum = cumOf(pts), Ltot = cum[cum.length - 1], n = Math.max(3, Math.round(Ltot / 40)); for (let i = 0; i < n; i++) { const u = ((i / n) + (live.t || 0) * 0.25 * Math.min(I, 2)) % 1, d0 = u * Ltot; let j = 1; while (j < cum.length - 1 && cum[j] < d0) j++; const a = pts[j - 1], b = pts[j], kk = (d0 - cum[j - 1]) / ((cum[j] - cum[j - 1]) || 1); out += circ(a.x + (b.x - a.x) * kk, a.y + (b.y - a.y) * kk, 2.6, { fill: C.petrol }); } }
    out += line(290, 330, x + 8, py + s - 8, { stroke: C.silver, 'stroke-width': 2 }) + line(545, 330, x + s - 8, py + s - 8, { stroke: C.silver, 'stroke-width': 2 });
    out += pad(290, 330) + pad(545, 330);
    out += T(x + s / 2, py - 14, `glove panel ${Math.round(P.BRIEF.panelM * 100)} × ${Math.round(P.BRIEF.panelM * 100)} cm`, { anchor: 'middle', size: 15 });
    out += T(x + s / 2, 400, `${st.temp != null ? st.temp.toFixed(1) + ' °C' : 'not powered'} · ${y.name.split(',')[0].toLowerCase()}`, { anchor: 'middle', size: 15 });
    out += Tdim(290, 356, '+', { anchor: 'middle' }) + Tdim(545, 356, '−', { anchor: 'middle' });
    return out;
  },
  react(st, live) {
    const ev = [];
    const I = live?.sol ? Math.abs(P.partCurrent(live.circ2, live.sol, 0)) : 0;
    if (st.on && !st.tripped && I > P.BANK.iTrip) { st.tripped = true; ev.push('bank-trip'); }
    return ev;
  },
  controls: [
    { id: 'snap', label: st => st.snapped ? 'Open the snap' : 'Close the snap', press: st => { st.snapped = !st.snapped; } },
    { id: 'bankpow', label: st => st.tripped ? 'Reset the bank' : st.on ? 'Bank off' : 'Bank on', press: st => { if (st.tripped) { st.tripped = false; st.on = false; } else st.on = !st.on; } },
  ],
};

export const TARGETS = { bank: bankTarget, garment: garmentTarget, hands: handsTarget, led: ledTarget, heater: heaterTarget };
export const PRACTICE = ['bank', 'garment', 'hands', 'led'];
